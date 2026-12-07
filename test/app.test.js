'use strict';
// Testes ponta a ponta da API: site público, avaliação com IA, WhatsApp, webhook, painel, LGPD.
// Uso: TEST_DATABASE_URL=postgres://... npm test   (o banco de teste é APAGADO e recriado)
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const sharp = require('sharp');
const { Client } = require('pg');
const { startMock } = require('./mock-services');

const MOCK = 4555;
const PORT = 3111;
const BASE = `http://localhost:${PORT}`;
const DB_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:5432/jullyana_test?host=/tmp';

Object.assign(process.env, {
  NODE_ENV: 'test', PORT: String(PORT), DATABASE_URL: DB_URL, PUBLIC_URL: BASE,
  DATA_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'),
  ADMIN_EMAIL: 'dra@teste.com', ADMIN_PASSWORD: 'SenhaForte123!', MAX_SIMULATIONS: '2', RETENTION_DAYS: '30',
  AI_PROVIDER: 'openai', OPENAI_API_KEY: 'test-openai', OPENAI_BASE_URL: `http://localhost:${MOCK}`, AI_RETRY_BASE_MS: '30',
  GEMINI_API_KEY: 'test-gemini', GEMINI_BASE_URL: `http://localhost:${MOCK}`,
  WHATSAPP_TOKEN: 'test-wa', WHATSAPP_PHONE_NUMBER_ID: 'PNID', WHATSAPP_API_VERSION: 'v21.0', WHATSAPP_GRAPH_BASE: `http://localhost:${MOCK}`,
  WHATSAPP_APP_SECRET: 'app-secret', WHATSAPP_VERIFY_TOKEN: 'verify-me', CLINIC_NOTIFY_PHONE: '31988887777',
  WHATSAPP_PUBLIC_NUMBER: '31977776666', RATE_LIMIT_ASSESSMENTS: '100',
  SISTEMA_SUPABASE_URL: `http://localhost:${MOCK}`, SISTEMA_SUPABASE_KEY: 'sb_publishable_teste', SISTEMA_TOKEN: 'segredo-do-sistema',
});

let mock, server, cookie = '';

async function resetDb() {
  const c = new Client({ connectionString: DB_URL });
  await c.connect();
  await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await c.end();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function req(method, path, { json, form, headers = {}, admin = false } = {}) {
  const h = { ...headers };
  let body;
  if (json !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  if (admin) { h.Cookie = cookie; h['X-Requested-With'] = 'fetch'; }
  const r = await fetch(BASE + path, { method, headers: h, body, redirect: 'manual' });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
  return { status: r.status, data, headers: r.headers };
}
async function photo(w = 900, h = 1200, color = '#e8cfb5') {
  return sharp({ create: { width: w, height: h, channels: 3, background: color } }).jpeg().toBuffer();
}
async function assessmentForm(overrides = {}, files = {}) {
  const fd = new FormData();
  const base = { name: 'Maria Souza', age: '29', phone: '(31) 98765-4321', region: 'labios', procedure_id: '', consent_processing: 'true', consent_share_clinic: 'true', consent_whatsapp: 'false', ...overrides };
  for (const [k, v] of Object.entries(base)) fd.append(k, v);
  for (const [k, buf] of Object.entries(files)) fd.append(k, new Blob([buf], { type: 'image/jpeg' }), `${k}.jpg`);
  return fd;
}
async function waitSim(id, token, timeout = 15000) {
  const t = Date.now();
  for (;;) {
    const r = await req('GET', `/api/assessments/${id}`, { headers: { 'X-Access-Token': token } });
    if (r.data.sim_status !== 'processando') return r.data;
    if (Date.now() - t > timeout) throw new Error('timeout esperando simulação');
    await sleep(150);
  }
}

let procs = {};

test.before(async () => {
  await resetDb();
  mock = await startMock(MOCK);
  server = await require('../server').start();
  const cfg = await req('GET', '/api/public/config');
  for (const p of cfg.data.procedures) procs[p.slug] = p;
});
test.after(async () => {
  await new Promise((r) => server.close(r));
  mock.server.close();
  await require('../src/db').pool.end();
});

test('página inicial: conteúdo, preços, SEO e segurança', async () => {
  const r = await req('GET', '/');
  assert.equal(r.status, 200);
  const html = r.data.toString();
  assert.match(html, /<title>Dra\. Jullyana Santana \| Estética Avançada/);
  assert.match(html, /Sua beleza, sua identidade\./);
  assert.match(html, /Iniciar minha avaliação/);
  assert.match(html, /Agendar pelo WhatsApp/);
  assert.match(html, /Conheça nossos procedimentos/);
  for (const n of ['Rinomodelação', 'Perfiloplastia', 'Lábios', 'Mandíbula', 'Botox']) assert.ok(html.includes(n), n);
  assert.match(html, /R\$\s850,00/);
  assert.ok(html.includes('2.550,00'));
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /og:image/);
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('páginas de procedimento, privacidade, sitemap, robots e 404', async () => {
  assert.equal((await req('GET', '/procedimentos/botox')).status, 200);
  assert.equal((await req('GET', '/procedimentos/nao-existe')).status, 404);
  const priv = (await req('GET', '/privacidade')).data.toString();
  assert.match(priv, /excluídas automaticamente em até 30 dias/);
  assert.match(priv, /OpenAI/);
  const sm = (await req('GET', '/sitemap.xml')).data.toString();
  assert.match(sm, /procedimentos\/perfiloplastia/);
  assert.match((await req('GET', '/robots.txt')).data.toString(), /Disallow: \/admin/);
  assert.equal((await req('GET', '/api/inexistente')).status, 404);
  assert.equal((await req('GET', '/avaliacao')).status, 200);
});

test('imagens públicas são servidas com cache longo', async () => {
  const cfg = await req('GET', '/api/public/config');
  const id = cfg.data.procedures[0].image_id;
  assert.ok(id, 'procedimento tem ilustração');
  const r = await req('GET', `/media/${id}.webp?s=thumb`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/webp');
  assert.match(r.headers.get('cache-control'), /immutable/);
  assert.equal((await req('GET', '/media/abc')).status, 404);
});

test('solicitação pelo site gera mensagem personalizada do WhatsApp', async () => {
  assert.equal((await req('POST', '/api/leads', { json: { name: '' } })).status, 400);
  assert.equal((await req('POST', '/api/leads', { json: { name: 'Ana', phone: '123' } })).status, 400);
  const r = await req('POST', '/api/leads', { json: { name: 'Ana Lima', procedure_id: procs.labios.id, preferred: 'Tarde' } });
  assert.equal(r.status, 200);
  assert.match(r.data.wa_link, /^https:\/\/wa\.me\/5531977776666\?text=/);
  const text = decodeURIComponent(r.data.wa_link.split('text=')[1]);
  assert.match(text, /interesse em Lábios/);
  assert.match(text, /Nome: Ana Lima/);
  assert.match(text, /Melhor período: Tarde/);
  const hp = await req('POST', '/api/leads', { json: { name: 'Robô', website: 'spam' } });
  assert.equal(hp.data.wa_link, '');
  await sleep(300);
  const env = mock.state.calls.filter((c) => c.url === '/rest/v1/rpc/clin_site_solicitacao').map((c) => c.json.p_dados);
  const ana = env.find((d) => d.nome === 'Ana Lima');
  assert.ok(ana, 'agendamento enviado ao Sistema da Clínica');
  assert.equal(ana.procedimento, 'Lábios'); assert.equal(ana.preco, 850); assert.equal(ana.tipo, 'pedido'); assert.equal(ana.origem, 'site');
  assert.match(ana.obs, /melhor período: Tarde/);
  assert.ok(!env.some((d) => d.nome === 'Robô'), 'honeypot não vai para o sistema');
});

test('avaliação: validações de consentimento, idade, fotos e arquivos maliciosos', async () => {
  const front = await photo();
  let r = await req('POST', '/api/assessments', { form: await assessmentForm({ procedure_id: procs.labios.id, consent_processing: 'false' }, { frontal: front }) });
  assert.equal(r.status, 400); assert.match(r.data.error, /autorizar/);
  r = await req('POST', '/api/assessments', { form: await assessmentForm({ procedure_id: procs.labios.id, age: '17' }, { frontal: front }) });
  assert.equal(r.status, 400); assert.match(r.data.error, /18 anos/);
  r = await req('POST', '/api/assessments', { form: await assessmentForm({ procedure_id: procs.labios.id }) });
  assert.equal(r.status, 400); assert.match(r.data.error, /frontal/);
  r = await req('POST', '/api/assessments', { form: await assessmentForm({ procedure_id: procs.perfiloplastia.id }, { frontal: front }) });
  assert.equal(r.status, 400); assert.match(r.data.error, /lateral/);
  // arquivo que não é imagem, disfarçado de JPEG
  const fd = await assessmentForm({ procedure_id: procs.labios.id });
  fd.append('frontal', new Blob([Buffer.from('<?php system($_GET[1]); ?>')], { type: 'image/jpeg' }), 'x.jpg');
  r = await req('POST', '/api/assessments', { form: fd });
  assert.equal(r.status, 400); assert.match(r.data.error, /inválido|corrompido/);
});

let A; // avaliação principal
test('avaliação completa: IA gera simulação alinhada à foto, criptografada, e a clínica é notificada', async () => {
  mock.state.calls.length = 0;
  const front = await photo(900, 1200);
  const right = await photo(800, 1000, '#d9bfa5');
  const r = await req('POST', '/api/assessments', { form: await assessmentForm({ procedure_id: procs.labios.id }, { frontal: front, direita: right }) });
  assert.equal(r.status, 201);
  A = r.data;
  const st = await waitSim(A.id, A.token);
  assert.equal(st.sim_status, 'pronto', st.sim_error);
  assert.equal(st.simulation.source_kind, 'frontal');
  assert.deepEqual(st.photos.sort(), ['direita', 'frontal']);
  const sim = await req('GET', `/api/assessments/${A.id}/file/simulacao`, { headers: { 'X-Access-Token': A.token } });
  assert.equal(sim.status, 200);
  assert.match(sim.headers.get('cache-control'), /no-store/);
  const meta = await sharp(sim.data).metadata();
  assert.equal(meta.width, 900); assert.equal(meta.height, 1200); // mesma dimensão da original → comparador alinhado
  // o banco guarda as fotos criptografadas (não começam com a assinatura JPEG)
  const raw = await require('../src/db').one("SELECT data FROM assessment_files WHERE assessment_id=$1 AND kind='frontal'", [A.id]);
  assert.notEqual(raw.data.subarray(0, 2).toString('hex'), 'ffd8');
  // chamada à IA contém a regra de preservar identidade
  const aiCall = mock.state.calls.find((c) => c.url === '/v1/images/edits');
  assert.match(aiCall.body.toString('latin1'), /STRICT IDENTITY RULES/);
  // notificação da clínica via modelo aprovado
  await sleep(200);
  const notif = mock.state.calls.find((c) => c.json?.template?.name === 'nova_solicitacao');
  assert.ok(notif, 'clínica notificada');
  assert.equal(notif.json.to, '5531988887777');
  const params = notif.json.template.components[0].parameters.map((p) => p.text);
  assert.ok(params.includes('Maria Souza'));
  assert.ok(params.includes('Lábios'));
  assert.ok(params.some((p) => p.includes(`/admin/#/avaliacoes/${A.id}`)));
  // avaliação também entrou no Sistema da Clínica
  const sisCall = mock.state.calls.find((c) => c.url === '/rest/v1/rpc/clin_site_solicitacao' && c.json.p_dados.ref === `ia-${A.id}`);
  assert.ok(sisCall, 'avaliação enviada ao sistema');
  assert.equal(sisCall.json.p_dados.origem, 'avaliacao_ia');
  assert.equal(sisCall.json.p_dados.procedimento, 'Lábios');
  assert.match(sisCall.json.p_dados.obs, /29 anos/);
  assert.match(sisCall.json.p_dados.link, new RegExp(`/admin/#/avaliacoes/${A.id}$`));
});

test('acesso às fotos exige o token da própria cliente', async () => {
  assert.equal((await req('GET', `/api/assessments/${A.id}`, { headers: { 'X-Access-Token': 'errado' } })).status, 404);
  assert.equal((await req('GET', `/api/assessments/${A.id}/file/frontal`)).status, 404);
  assert.equal((await req('GET', `/api/assessments/00000000-0000-0000-0000-000000000000`, { headers: { 'X-Access-Token': A.token } })).status, 404);
});

test('gerar outra simulação com outra foto e limite por avaliação', async () => {
  const h = { 'X-Access-Token': A.token };
  let r = await req('POST', `/api/assessments/${A.id}/regenerate`, { json: { angle: 'direita', intensity: 'moderada' }, headers: h });
  assert.equal(r.status, 202);
  const st = await waitSim(A.id, A.token);
  assert.equal(st.sim_status, 'pronto');
  assert.equal(st.simulation.source_kind, 'direita');
  assert.equal(st.simulation.intensity, 'moderada');
  assert.equal(st.sim_count, 2);
  r = await req('POST', `/api/assessments/${A.id}/regenerate`, { json: {}, headers: h });
  assert.equal(r.status, 429);
});

test('enviar simulação pelo WhatsApp: exige opt-in, envia mídia e modelo aprovado', async () => {
  const h = { 'X-Access-Token': A.token };
  let r = await req('POST', `/api/assessments/${A.id}/whatsapp`, { json: {}, headers: h });
  assert.equal(r.status, 400); assert.match(r.data.error, /Autorize/);
  mock.state.calls.length = 0;
  r = await req('POST', `/api/assessments/${A.id}/whatsapp`, { json: { consent: true }, headers: h });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(mock.state.calls.find((c) => c.url === '/v21.0/PNID/media'));
  const msg = mock.state.calls.find((c) => c.json?.template?.name === 'simulacao_pronta');
  assert.equal(msg.json.to, '5531987654321');
  assert.equal(msg.json.template.components[0].parameters[0].image.id, 'media-123');
  assert.deepEqual(msg.json.template.components[1].parameters.map((p) => p.text), ['Maria', 'Lábios']);
  r = await req('POST', `/api/assessments/${A.id}/whatsapp`, { json: {}, headers: h });
  assert.equal(r.status, 429); // proteção contra envio duplicado
});

test('solicitar avaliação personalizada', async () => {
  const r = await req('POST', `/api/assessments/${A.id}/request-evaluation`, { json: {}, headers: { 'X-Access-Token': A.token } });
  assert.equal(r.status, 200);
  assert.match(decodeURIComponent(r.data.wa_link), /Sou Maria Souza.*Lábios/);
  await sleep(300);
  const c = mock.state.calls.find((x) => x.url === '/rest/v1/rpc/clin_site_solicitacao' && x.json.p_dados.ref === `ia-${A.id}-avaliacao`);
  assert.ok(c, 'pedido de avaliação personalizada enviado ao sistema'); assert.equal(c.json.p_dados.tipo, 'pedido');
});

test('IA: falha temporária é repetida automaticamente; recusa vira mensagem amigável', async () => {
  mock.state.failOnce = true;
  let r = await req('POST', '/api/assessments', { form: await assessmentForm({ name: 'Bia', phone: '31911112222', procedure_id: procs.botox.id }, { frontal: await photo() }) });
  let st = await waitSim(r.data.id, r.data.token);
  assert.equal(st.sim_status, 'pronto');
  mock.state.aiMode = 'refuse';
  r = await req('POST', '/api/assessments', { form: await assessmentForm({ name: 'Carla', phone: '31933334444', procedure_id: procs.botox.id }, { frontal: await photo() }) });
  st = await waitSim(r.data.id, r.data.token);
  assert.equal(st.sim_status, 'erro');
  assert.match(st.sim_error, /Tente outra fotografia/);
  mock.state.aiMode = 'ok';
});

test('IA: provedor Gemini também funciona', async () => {
  const config = require('../src/config');
  const ai = require('../src/ai');
  config.ai.provider = 'gemini';
  try {
    const out = await ai.simulate({ data: await photo(), mime: 'image/jpeg' }, 'lip filler', 'sutil');
    const m = await sharp(out).metadata();
    assert.equal(m.width, 800);
    const call = mock.state.calls.filter((c) => c.url.includes('generateContent')).pop();
    assert.match(call.url, /gemini-3\.1-flash-image/);
  } finally {
    config.ai.provider = 'openai';
  }
});

test('webhook do WhatsApp: verificação, assinatura e status', async () => {
  let r = await req('GET', '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42');
  assert.equal(r.status, 200); assert.equal(r.data.toString(), '42');
  assert.equal((await req('GET', '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=x&hub.challenge=42')).status, 403);
  const db = require('../src/db');
  const sent = await db.one("SELECT wa_message_id FROM wa_messages WHERE wa_message_id IS NOT NULL ORDER BY id DESC LIMIT 1");
  const payload = JSON.stringify({ entry: [{ changes: [{ value: {
    statuses: [{ id: sent.wa_message_id, status: 'delivered' }],
    messages: [{ from: '5531987654321', id: 'wamid.in1', type: 'text', text: { body: 'Quero agendar!' } }],
  } }] }] });
  r = await req('POST', '/webhooks/whatsapp', { form: payload, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=00' } });
  assert.equal(r.status, 401);
  const sig = 'sha256=' + crypto.createHmac('sha256', 'app-secret').update(payload).digest('hex');
  r = await req('POST', '/webhooks/whatsapp', { form: payload, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': sig } });
  assert.equal(r.status, 200);
  await sleep(150);
  assert.equal((await db.one('SELECT status FROM wa_messages WHERE wa_message_id=$1', [sent.wa_message_id])).status, 'entregue');
  assert.ok(await db.one("SELECT 1 FROM wa_messages WHERE direction='in' AND body='Quero agendar!'"));
});

test('painel: login seguro', async () => {
  let r = await req('GET', '/api/admin/me');
  assert.equal(r.status, 401);
  r = await req('POST', '/api/admin/login', { json: { email: 'dra@teste.com', password: 'SenhaForte123!' } });
  assert.equal(r.status, 403); // sem cabeçalho anti-CSRF
  r = await req('POST', '/api/admin/login', { json: { email: 'dra@teste.com', password: 'errada' }, headers: { 'X-Requested-With': 'fetch' } });
  assert.equal(r.status, 401);
  r = await req('POST', '/api/admin/login', { json: { email: 'DRA@teste.com', password: 'SenhaForte123!' }, headers: { 'X-Requested-With': 'fetch' } });
  assert.equal(r.status, 200);
  const sc = r.headers.get('set-cookie');
  assert.match(sc, /HttpOnly/); assert.match(sc, /SameSite=Strict/);
  cookie = sc.split(';')[0];
  r = await req('GET', '/api/admin/me', { admin: true });
  assert.equal(r.data.user.role, 'proprietaria');
  // métodos de escrita sem o cabeçalho são bloqueados mesmo com sessão
  r = await fetch(BASE + '/api/admin/clients', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{"name":"X"}' });
  assert.equal(r.status, 403);
});

test('painel: procedimentos, preços, foto e reflexo no site', async () => {
  const p = procs.botox;
  const full = (await req('GET', '/api/admin/procedures', { admin: true })).data.find((x) => x.id === p.id);
  let r = await req('PUT', `/api/admin/procedures/${p.id}`, { admin: true, json: { ...full, price: '990,00', details: 'Linha 1\nLinha 2' } });
  assert.equal(r.status, 200); assert.equal(r.data.price_cents, 99000);
  assert.match((await req('GET', '/')).data.toString(), /990,00/);
  const fd = new FormData();
  fd.append('image', new Blob([await sharp({ create: { width: 600, height: 600, channels: 3, background: '#abc' } }).png().toBuffer()], { type: 'image/png' }), 'a.png');
  r = await req('POST', `/api/admin/procedures/${p.id}/image`, { admin: true, form: fd });
  assert.equal(r.status, 200); assert.notEqual(r.data.image_id, p.image_id);
  r = await req('POST', '/api/admin/procedures', { admin: true, json: { name: 'Bioestimulador', price: '1.200,00', region: 'rosto' } });
  assert.equal(r.status, 201); assert.equal(r.data.slug, 'bioestimulador'); assert.equal(r.data.price_cents, 120000);
  assert.equal((await req('GET', '/procedimentos/bioestimulador')).status, 200);
  assert.equal((await req('DELETE', `/api/admin/procedures/${r.data.id}`, { admin: true })).status, 200);
});

test('painel: galeria e configurações', async () => {
  const fd = new FormData();
  fd.append('image', new Blob([await photo(700, 500)], { type: 'image/jpeg' }), 'g.jpg');
  fd.append('category', 'clinica'); fd.append('caption', 'Recepção');
  let r = await req('POST', '/api/admin/gallery', { admin: true, form: fd });
  assert.equal(r.status, 201);
  assert.match((await req('GET', '/')).data.toString(), /Recepção/);
  assert.equal((await req('DELETE', `/api/admin/gallery/${r.data.id}`, { admin: true })).status, 200);
  r = await req('PUT', '/api/admin/settings', { admin: true, json: { whatsapp_number: '123' } });
  assert.equal(r.status, 400);
  r = await req('PUT', '/api/admin/settings', { admin: true, json: { whatsapp_number: '(31) 97777-6666', hours: 'Seg a Sáb, 9h às 19h', instagram: '@dra.jullyanasantana' } });
  assert.equal(r.status, 200); assert.equal(r.data.whatsapp_number, '5531977776666'); assert.equal(r.data.instagram, 'dra.jullyanasantana');
  assert.match((await req('GET', '/')).data.toString(), /Seg a Sáb, 9h às 19h/);
});

test('painel: clientes e agendamentos com conflito de horário', async () => {
  let r = await req('POST', '/api/admin/clients', { admin: true, json: { name: 'Joana Prado', phone: '31955556666', email: 'joana@x.com' } });
  assert.equal(r.status, 201);
  const cid = r.data.id;
  assert.equal((await req('POST', '/api/admin/clients', { admin: true, json: { name: 'X', email: 'ruim' } })).status, 400);
  r = await req('GET', '/api/admin/clients?q=joana', { admin: true });
  assert.equal(r.data.length, 1);
  const when = new Date(Date.now() + 3 * 864e5); when.setUTCHours(15, 0, 0, 0);
  r = await req('POST', '/api/admin/appointments', { admin: true, json: { client_id: cid, starts_at: when.toISOString(), procedure_id: procs.labios.id, duration_min: 60 } });
  assert.equal(r.status, 201); assert.equal(r.data.client_name, 'Joana Prado'); assert.equal(r.data.procedure_name, 'Lábios');
  const half = new Date(when.getTime() + 30 * 60000).toISOString();
  r = await req('POST', '/api/admin/appointments', { admin: true, json: { client_name: 'Outra', starts_at: half } });
  assert.equal(r.status, 409);
  r = await req('POST', '/api/admin/appointments', { admin: true, json: { client_name: 'Outra', starts_at: half, force: true } });
  assert.equal(r.status, 201);
  r = await req('GET', `/api/admin/clients/${cid}`, { admin: true });
  assert.equal(r.data.appointments.length, 1);
  assert.equal((await req('GET', '/api/admin/dashboard', { admin: true })).status, 200);
});

test('painel: fotos só visíveis com autorização da cliente', async () => {
  let r = await req('GET', `/api/admin/assessments/${A.id}`, { admin: true });
  assert.equal(r.status, 200);
  assert.equal(r.data.token_hash, undefined);
  const f = r.data.files.find((x) => x.kind === 'frontal');
  r = await req('GET', `/api/admin/assessments/${A.id}/files/${f.id}`, { admin: true });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg');
  const nr = await req('POST', '/api/assessments', { form: await assessmentForm({ name: 'Lia', phone: '31922223333', procedure_id: procs.labios.id, consent_share_clinic: 'false' }, { frontal: await photo() }) });
  await waitSim(nr.data.id, nr.data.token);
  const d = await req('GET', `/api/admin/assessments/${nr.data.id}`, { admin: true });
  r = await req('GET', `/api/admin/assessments/${nr.data.id}/files/${d.data.files[0].id}`, { admin: true });
  assert.equal(r.status, 403);
  r = await req('PUT', `/api/admin/assessments/${A.id}`, { admin: true, json: { status: 'em_contato', notes: 'Ligar sexta' } });
  assert.equal(r.data.status, 'em_contato');
});

test('painel: WhatsApp respeita a janela de 24h', async () => {
  let r = await req('POST', '/api/admin/whatsapp/send', { admin: true, json: { phone: '31944445555', text: 'Olá!' } });
  assert.equal(r.status, 409); assert.equal(r.data.needs_template, true); assert.match(r.data.wa_link, /wa\.me\/5531944445555/);
  r = await req('POST', '/api/admin/whatsapp/send', { admin: true, json: { phone: '31987654321', text: 'Olá, Maria!' } }); // cliente respondeu (webhook)
  assert.equal(r.status, 200);
  r = await req('POST', '/api/admin/whatsapp/send', { admin: true, json: { phone: '31944445555', text: 'Retorno', mode: 'template', first_name: 'Paula' } });
  assert.equal(r.status, 200);
  r = await req('POST', '/api/admin/whatsapp/send', { admin: true, json: { phone: '11900000000', text: 'x', mode: 'template' } });
  assert.equal(r.status, 502); assert.match(r.data.error, /não pode receber/);
});

test('painel: níveis de acesso', async () => {
  let r = await req('POST', '/api/admin/users', { admin: true, json: { name: 'Recepção', email: 'rec@teste.com', password: 'curta', role: 'atendente' } });
  assert.equal(r.status, 400);
  r = await req('POST', '/api/admin/users', { admin: true, json: { name: 'Recepção', email: 'rec@teste.com', password: 'Recepcao12345', role: 'atendente' } });
  assert.equal(r.status, 201);
  const login = await req('POST', '/api/admin/login', { json: { email: 'rec@teste.com', password: 'Recepcao12345' }, headers: { 'X-Requested-With': 'fetch' } });
  const staff = login.headers.get('set-cookie').split(';')[0];
  const h = { Cookie: staff, 'X-Requested-With': 'fetch', 'Content-Type': 'application/json' };
  assert.equal((await fetch(BASE + '/api/admin/leads', { headers: h })).status, 200);
  assert.equal((await fetch(BASE + `/api/admin/procedures/${procs.botox.id}`, { method: 'PUT', headers: h, body: '{"name":"Hack","price":"1"}' })).status, 403);
  assert.equal((await fetch(BASE + '/api/admin/users', { headers: h })).status, 403);
  assert.equal((await fetch(BASE + `/api/admin/assessments/${A.id}`, { method: 'DELETE', headers: h })).status, 403);
  // proprietária não pode rebaixar a si mesma
  const me = (await req('GET', '/api/admin/me', { admin: true })).data.user;
  r = await req('PUT', `/api/admin/users/${me.id}`, { admin: true, json: { name: me.name, role: 'atendente', active: true } });
  assert.equal(r.status, 400);
  r = await req('GET', '/api/admin/audit', { admin: true });
  assert.ok(r.data.some((l) => l.action === 'login'));
});

test('LGPD: retenção automática e exclusão pela própria cliente', async () => {
  const db = require('../src/db');
  const retention = require('../src/retention');
  const r = await req('POST', '/api/assessments', { form: await assessmentForm({ name: 'Velha', phone: '31966667777', procedure_id: procs.labios.id }, { frontal: await photo() }) });
  await waitSim(r.data.id, r.data.token);
  await db.query("UPDATE assessments SET created_at = now() - interval '31 days' WHERE id=$1", [r.data.id]);
  await retention.purgeExpired();
  const left = await db.one('SELECT count(*)::int n FROM assessment_files WHERE assessment_id=$1', [r.data.id]);
  assert.equal(left.n, 0);
  const st = (await req('GET', `/api/assessments/${r.data.id}`, { headers: { 'X-Access-Token': r.data.token } })).data;
  assert.equal(st.sim_status, 'expirado');
  // exclusão pela cliente
  const del = await req('DELETE', `/api/assessments/${A.id}`, { headers: { 'X-Access-Token': A.token } });
  assert.equal(del.status, 200);
  assert.equal((await req('GET', `/api/assessments/${A.id}`, { headers: { 'X-Access-Token': A.token } })).status, 404);
  assert.equal((await db.one('SELECT count(*)::int n FROM assessment_files WHERE assessment_id=$1', [A.id])).n, 0);
});

test('painel: logout encerra a sessão', async () => {
  await req('POST', '/api/admin/logout', { admin: true, json: {} });
  assert.equal((await req('GET', '/api/admin/me', { admin: true })).status, 401);
});
