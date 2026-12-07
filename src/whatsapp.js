'use strict';
// Integração oficial com a WhatsApp Business Cloud API (Meta).
// - Mensagens iniciadas pela empresa usam MODELOS APROVADOS (templates).
// - Texto livre só é permitido dentro da janela de 24h após a última mensagem da cliente.
// - Mídias são enviadas por upload direto (sem expor URLs públicas das fotos).
const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const log = require('./logger');

class WaError extends Error {
  constructor(message, { code, userMessage, status = 502 } = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.userMessage = userMessage || 'Não foi possível enviar a mensagem pelo WhatsApp agora.';
  }
}

/** Normaliza telefone para o formato internacional só com dígitos (padrão Brasil: 55 + DDD + número). */
function normalizePhone(input) {
  let d = String(input || '').replace(/\D/g, '');
  d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  if (d.length < 12 || d.length > 15) return '';
  if (d.startsWith('55') && !(d.length === 12 || d.length === 13)) return '';
  return d;
}

function waLink(number, text) {
  const n = normalizePhone(number);
  if (!n) return '';
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

const ERROR_MAP = {
  131047: 'Já se passaram mais de 24h desde a última mensagem da cliente. Use um modelo aprovado.',
  131026: 'Este número não pode receber mensagens pelo WhatsApp.',
  131056: 'Muitas mensagens para este número em pouco tempo. Aguarde alguns minutos.',
  132001: 'O modelo de mensagem não existe ou ainda não foi aprovado pela Meta.',
  132000: 'Os parâmetros do modelo de mensagem não conferem com o modelo aprovado.',
  190: 'O token de acesso do WhatsApp expirou ou é inválido.',
  100: 'Requisição inválida para a API do WhatsApp (verifique a configuração).',
};

async function graph(pathname, { json, form } = {}) {
  const w = config.whatsapp;
  if (!config.whatsappConfigured()) {
    throw new WaError('wa_not_configured', { status: 503, userMessage: 'O envio automático pelo WhatsApp ainda não foi ativado pela clínica.' });
  }
  const url = `${w.graphBase}/${w.apiVersion}/${pathname}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  let r, text;
  try {
    r = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${w.token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) },
      body: json ? JSON.stringify(json) : form,
      signal: ctrl.signal,
    });
    text = await r.text();
  } catch (e) {
    throw new WaError(`wa_network: ${e.name === 'AbortError' ? 'timeout' : e.message}`);
  } finally {
    clearTimeout(timer);
  }
  let body = {};
  try { body = JSON.parse(text); } catch { /* resposta não-JSON */ }
  if (!r.ok || body.error) {
    const code = body?.error?.code;
    throw new WaError(`wa_http_${r.status}: ${String(body?.error?.message || text).slice(0, 300)}`, {
      code, status: r.status === 429 ? 429 : 502, userMessage: ERROR_MAP[code],
    });
  }
  return body;
}

async function uploadMedia(buffer, mime = 'image/jpeg', filename = 'simulacao.jpg') {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mime);
  form.append('file', new Blob([buffer], { type: mime }), filename);
  const r = await graph(`${config.whatsapp.phoneNumberId}/media`, { form });
  if (!r.id) throw new WaError('wa_media_no_id');
  return r.id;
}

async function record(row) {
  await db.query(
    `INSERT INTO wa_messages (direction,phone,kind,body,wa_message_id,status,error,assessment_id,user_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [row.direction || 'out', row.phone, row.kind, row.body || '', row.wa_message_id || null, row.status || 'enviado',
      row.error || '', row.assessment_id || null, row.user_id || null]
  ).catch((e) => log.error('wa_record_failed', { err: e.message }));
}

async function sendMessage(to, payload, meta = {}) {
  const phone = normalizePhone(to);
  if (!phone) throw new WaError('wa_invalid_phone', { status: 400, userMessage: 'Número de WhatsApp inválido.' });
  try {
    const r = await graph(`${config.whatsapp.phoneNumberId}/messages`, {
      json: { messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, ...payload },
    });
    const id = r?.messages?.[0]?.id || null;
    await record({ ...meta, phone, wa_message_id: id, status: 'enviado' });
    return { id };
  } catch (e) {
    if (e instanceof WaError && e.message !== 'wa_not_configured') {
      await record({ ...meta, phone, status: 'falhou', error: e.userMessage });
    }
    log.warn('wa_send_failed', { err: String(e.message).slice(0, 200), code: e.code });
    throw e;
  }
}

/** Envia modelo aprovado. bodyParams: textos para {{1}}, {{2}}…; headerImageId opcional. */
function sendTemplate(to, name, bodyParams = [], { headerImageId, ...meta } = {}) {
  const components = [];
  if (headerImageId) components.push({ type: 'header', parameters: [{ type: 'image', image: { id: headerImageId } }] });
  if (bodyParams.length) {
    components.push({ type: 'body', parameters: bodyParams.map((t) => ({ type: 'text', text: String(t ?? '').slice(0, 900) || '-' })) });
  }
  return sendMessage(to, {
    type: 'template',
    template: { name, language: { code: config.whatsapp.templateLang }, components },
  }, { kind: 'template', body: `[modelo ${name}] ${bodyParams.join(' | ')}`, ...meta });
}

function sendText(to, text, meta = {}) {
  return sendMessage(to, { type: 'text', text: { preview_url: false, body: String(text).slice(0, 4000) } }, { kind: 'text', body: text, ...meta });
}

async function within24h(phone) {
  const r = await db.one(
    "SELECT 1 FROM wa_messages WHERE direction='in' AND phone=$1 AND created_at > now() - interval '24 hours' LIMIT 1",
    [normalizePhone(phone)]
  );
  return !!r;
}

/** Valida a assinatura X-Hub-Signature-256 enviada pela Meta. */
function verifySignature(rawBody, header) {
  if (!config.whatsapp.appSecret) return !config.isProd; // em produção, exige APP_SECRET
  if (!header || !header.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', config.whatsapp.appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function handleWebhook(payload) {
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      const v = change?.value || {};
      for (const s of v.statuses || []) {
        const status = { sent: 'enviado', delivered: 'entregue', read: 'lido', failed: 'falhou' }[s.status] || s.status;
        const err = s.errors?.[0] ? (ERROR_MAP[s.errors[0].code] || s.errors[0].title || '') : '';
        await db.query('UPDATE wa_messages SET status=$1, error=CASE WHEN $2<>\'\' THEN $2 ELSE error END WHERE wa_message_id=$3', [status, err, s.id]);
      }
      for (const m of v.messages || []) {
        const body = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || `[${m.type}]`;
        await record({ direction: 'in', phone: normalizePhone(m.from), kind: m.type || 'text', body, wa_message_id: m.id, status: 'recebido' });
      }
    }
  }
}

module.exports = { normalizePhone, waLink, uploadMedia, sendTemplate, sendText, within24h, verifySignature, handleWebhook, WaError };
