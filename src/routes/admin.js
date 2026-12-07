'use strict';
const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const db = require('../db');
const config = require('../config');
const wa = require('../whatsapp');
const sim = require('../simulation');
const auth = require('../auth');
const { savePublicImage } = require('../images');
const { DEFAULT_SITE } = require('../seed');
const { wrap, str, bool, getSite, HttpError, UUID_RE } = require('../util');

const router = express.Router();
const A = '/api/admin';
const ops = auth.requireAuth('ops');
const content = auth.requireAuth('content');
const del = auth.requireAuth('delete');
const owner = auth.requireAuth('users');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (/^image\//.test(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Envie uma imagem (JPG, PNG ou WEBP).'))),
});

const LEAD_STATUS = ['novo', 'em_contato', 'agendado', 'concluido', 'arquivado'];
const ASSESS_STATUS = ['novo', 'avaliacao_solicitada', 'em_contato', 'agendado', 'concluido', 'arquivado'];
const APPT_STATUS = ['agendado', 'confirmado', 'realizado', 'cancelado', 'faltou'];
const GALLERY_CATS = ['clinica', 'profissional', 'resultados'];
const REGIONS = ['nariz', 'perfil', 'labios', 'mandibula', 'testa', 'olhos', 'rosto'];

const id = (v) => {
  const n = parseInt(v, 10);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(404, 'Registro não encontrado.');
  return n;
};
const cents = (v) => {
  if (v === '' || v == null) return null;
  const n = Math.round(Number(String(v).replace(/\./g, '').replace(',', '.')) * 100);
  if (!Number.isFinite(n) || n < 0 || n > 100000000) throw new HttpError(400, 'Preço inválido.');
  return n;
};
const slugify = (s) => str(s, 80).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------------- Sessão ----------------
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Muitas tentativas de acesso. Aguarde 15 minutos.' } });

router.post(`${A}/login`, loginLimiter, wrap(async (req, res) => {
  if (req.get('x-requested-with') !== 'fetch') throw new HttpError(403, 'Requisição bloqueada.');
  const r = await auth.login(req.body?.email, req.body?.password);
  if (!r) throw new HttpError(401, 'E-mail ou senha incorretos.');
  auth.setCookie(res, r.token, auth.SESSION_HOURS * 3600);
  req.user = r.user;
  await auth.audit(req, 'login');
  res.json({ user: { id: r.user.id, name: r.user.name, email: r.user.email, role: r.user.role } });
}));

router.post(`${A}/logout`, wrap(async (req, res) => {
  await auth.logout(req);
  auth.setCookie(res, '', 0);
  res.json({ ok: true });
}));

router.get(`${A}/me`, ops, wrap(async (req, res) => {
  const perms = auth.ROLES[req.user.role]?.perms || [];
  res.json({ user: req.user, perms, roles: Object.fromEntries(Object.entries(auth.ROLES).map(([k, v]) => [k, v.label])) });
}));

router.post(`${A}/me/password`, ops, wrap(async (req, res) => {
  const u = await db.one('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!(await bcrypt.compare(String(req.body?.current || ''), u.password_hash))) throw new HttpError(400, 'Senha atual incorreta.');
  const next = String(req.body?.password || '');
  if (next.length < 10) throw new HttpError(400, 'A nova senha precisa ter pelo menos 10 caracteres.');
  await db.query('UPDATE users SET password_hash=$1 WHERE id=$2', [await bcrypt.hash(next, 12), req.user.id]);
  await auth.audit(req, 'password_change', 'user', req.user.id);
  res.json({ ok: true });
}));

// ---------------- Painel inicial ----------------
router.get(`${A}/dashboard`, ops, wrap(async (req, res) => {
  const site = await getSite();
  const counts = await db.one(`SELECT
    (SELECT count(*) FROM leads WHERE status='novo') AS leads_novos,
    (SELECT count(*) FROM assessments WHERE status IN ('novo','avaliacao_solicitada')) AS avaliacoes_novas,
    (SELECT count(*) FROM assessments WHERE created_at > now() - interval '30 days') AS avaliacoes_30d,
    (SELECT count(*) FROM appointments WHERE starts_at::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date AND status IN ('agendado','confirmado')) AS agenda_hoje,
    (SELECT count(*) FROM clients) AS clientes`);
  const upcoming = await db.many(
    `SELECT id, client_name, procedure_name, starts_at, status FROM appointments
     WHERE starts_at >= now() - interval '2 hours' AND status IN ('agendado','confirmado') ORDER BY starts_at LIMIT 8`
  );
  const recent = await db.many(
    `(SELECT 'avaliacao' AS tipo, id::text, name, procedure_name, status, created_at FROM assessments ORDER BY created_at DESC LIMIT 6)
     UNION ALL (SELECT 'solicitacao', id::text, name, procedure_name, status, created_at FROM leads ORDER BY created_at DESC LIMIT 6)
     ORDER BY created_at DESC LIMIT 8`
  );
  res.json({
    counts, upcoming, recent,
    setup: {
      whatsapp_number: !!wa.normalizePhone(site.whatsapp_number),
      ai: config.aiConfigured(), ai_provider: config.ai.provider,
      whatsapp_api: config.whatsappConfigured(), clinic_notify: !!config.whatsapp.clinicNotifyPhone,
      webhook_secret: !!config.whatsapp.appSecret, retention_days: config.retentionDays,
      sistema: require('../sistema').ativo(),
    },
  });
}));

// ---------------- Procedimentos ----------------
router.get(`${A}/procedures`, ops, wrap(async (req, res) => {
  res.json(await db.many('SELECT * FROM procedures ORDER BY sort, id'));
}));

function procedureFields(b) {
  const name = str(b.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Informe o nome do procedimento.');
  const details = Array.isArray(b.details) ? b.details : String(b.details || '').split('\n');
  return {
    name,
    tagline: str(b.tagline, 160),
    description: str(b.description, 3000),
    details: JSON.stringify(details.map((d) => str(d, 160)).filter(Boolean).slice(0, 12)),
    price_cents: cents(b.price),
    region: REGIONS.includes(b.region) ? b.region : 'rosto',
    sim_angle: b.sim_angle === 'lateral' ? 'lateral' : 'frontal',
    sim_prompt: str(b.sim_prompt, 1500),
    active: b.active === undefined ? true : bool(b.active),
    sort: parseInt(b.sort, 10) || 0,
  };
}

router.post(`${A}/procedures`, content, wrap(async (req, res) => {
  const f = procedureFields(req.body || {});
  let slug = slugify(req.body?.slug || f.name) || `procedimento-${Date.now()}`;
  if (await db.one('SELECT 1 FROM procedures WHERE slug=$1', [slug])) slug = `${slug}-${Date.now().toString(36)}`;
  const row = await db.one(
    `INSERT INTO procedures (slug,name,tagline,description,details,price_cents,region,sim_angle,sim_prompt,active,sort)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [slug, f.name, f.tagline, f.description, f.details, f.price_cents, f.region, f.sim_angle, f.sim_prompt, f.active, f.sort]
  );
  await auth.audit(req, 'procedure_create', 'procedure', row.id);
  res.status(201).json(row);
}));

router.put(`${A}/procedures/:id`, content, wrap(async (req, res) => {
  const f = procedureFields(req.body || {});
  const row = await db.one(
    `UPDATE procedures SET name=$2,tagline=$3,description=$4,details=$5,price_cents=$6,region=$7,sim_angle=$8,sim_prompt=$9,active=$10,sort=$11,updated_at=now()
     WHERE id=$1 RETURNING *`,
    [id(req.params.id), f.name, f.tagline, f.description, f.details, f.price_cents, f.region, f.sim_angle, f.sim_prompt, f.active, f.sort]
  );
  if (!row) throw new HttpError(404, 'Procedimento não encontrado.');
  await auth.audit(req, 'procedure_update', 'procedure', row.id);
  res.json(row);
}));

router.post(`${A}/procedures/:id/image`, content, upload.single('image'), wrap(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Selecione uma imagem.');
  const pid = id(req.params.id);
  const imageId = await savePublicImage(req.file.buffer, db);
  const row = await db.one('UPDATE procedures SET image_id=$2, updated_at=now() WHERE id=$1 RETURNING *', [pid, imageId]);
  if (!row) throw new HttpError(404, 'Procedimento não encontrado.');
  await auth.audit(req, 'procedure_image', 'procedure', pid);
  res.json(row);
}));

router.delete(`${A}/procedures/:id`, del, wrap(async (req, res) => {
  const r = await db.query('DELETE FROM procedures WHERE id=$1', [id(req.params.id)]);
  if (!r.rowCount) throw new HttpError(404, 'Procedimento não encontrado.');
  await auth.audit(req, 'procedure_delete', 'procedure', req.params.id);
  res.json({ ok: true });
}));

// ---------------- Galeria ----------------
router.get(`${A}/gallery`, ops, wrap(async (req, res) => {
  res.json(await db.many('SELECT * FROM gallery ORDER BY sort, id'));
}));

router.post(`${A}/gallery`, content, upload.single('image'), wrap(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Selecione uma imagem.');
  const imageId = await savePublicImage(req.file.buffer, db);
  const cat = GALLERY_CATS.includes(req.body?.category) ? req.body.category : 'clinica';
  const max = await db.one('SELECT COALESCE(max(sort),0)+1 AS n FROM gallery');
  const row = await db.one('INSERT INTO gallery (image_id, caption, category, sort) VALUES ($1,$2,$3,$4) RETURNING *',
    [imageId, str(req.body?.caption, 140), cat, max.n]);
  await auth.audit(req, 'gallery_add', 'gallery', row.id);
  res.status(201).json(row);
}));

router.put(`${A}/gallery/:id`, content, wrap(async (req, res) => {
  const b = req.body || {};
  const row = await db.one('UPDATE gallery SET caption=$2, category=$3, active=$4, sort=$5 WHERE id=$1 RETURNING *', [
    id(req.params.id), str(b.caption, 140), GALLERY_CATS.includes(b.category) ? b.category : 'clinica',
    b.active === undefined ? true : bool(b.active), parseInt(b.sort, 10) || 0,
  ]);
  if (!row) throw new HttpError(404, 'Foto não encontrada.');
  res.json(row);
}));

router.delete(`${A}/gallery/:id`, content, wrap(async (req, res) => {
  const g = await db.one('DELETE FROM gallery WHERE id=$1 RETURNING image_id', [id(req.params.id)]);
  if (!g) throw new HttpError(404, 'Foto não encontrada.');
  // remove o arquivo se não estiver sendo usado em outro lugar
  await db.query(
    `DELETE FROM images i WHERE i.id=$1 AND NOT EXISTS (SELECT 1 FROM gallery WHERE image_id=i.id)
       AND NOT EXISTS (SELECT 1 FROM procedures WHERE image_id=i.id)
       AND NOT EXISTS (SELECT 1 FROM settings WHERE key='site' AND value::text LIKE '%' || i.id::text || '%')`,
    [g.image_id]
  );
  await auth.audit(req, 'gallery_delete', 'gallery', req.params.id);
  res.json({ ok: true });
}));

// ---------------- Configurações do site ----------------
const SETTINGS_TEXT = Object.keys(DEFAULT_SITE).filter((k) => !k.endsWith('_image_id') && k !== 'show_prices');
const SETTINGS_IMAGES = ['hero_image_id', 'about_image_id', 'about_image2_id', 'logo_image_id'];

router.get(`${A}/settings`, ops, wrap(async (req, res) => {
  res.json({ ...DEFAULT_SITE, ...(await getSite()) });
}));

router.put(`${A}/settings`, content, wrap(async (req, res) => {
  const b = req.body || {};
  const site = { ...DEFAULT_SITE, ...(await getSite()) };
  for (const k of SETTINGS_TEXT) if (b[k] !== undefined) site[k] = str(b[k], k.includes('text') ? 4000 : 400);
  if (b.show_prices !== undefined) site.show_prices = bool(b.show_prices);
  if (site.whatsapp_number) {
    const n = wa.normalizePhone(site.whatsapp_number);
    if (!n) throw new HttpError(400, 'Número de WhatsApp inválido. Use DDD + número, ex.: 31 99999-9999.');
    site.whatsapp_number = n;
  }
  site.instagram = String(site.instagram || '').replace(/^@/, '').replace(/[^a-zA-Z0-9._]/g, '');
  await db.query("UPDATE settings SET value=$1, updated_at=now() WHERE key='site'", [site]);
  await auth.audit(req, 'settings_update', 'settings');
  res.json(site);
}));

router.post(`${A}/settings/image/:key`, content, upload.single('image'), wrap(async (req, res) => {
  const key = req.params.key;
  if (!SETTINGS_IMAGES.includes(key)) throw new HttpError(404, 'Campo de imagem inválido.');
  const site = { ...DEFAULT_SITE, ...(await getSite()) };
  if (bool(req.body?.remove)) site[key] = null;
  else {
    if (!req.file) throw new HttpError(400, 'Selecione uma imagem.');
    site[key] = await savePublicImage(req.file.buffer, db);
  }
  await db.query("UPDATE settings SET value=$1, updated_at=now() WHERE key='site'", [site]);
  await auth.audit(req, 'settings_image', 'settings', key);
  res.json(site);
}));

// ---------------- Solicitações (agendamento/informações) ----------------
router.get(`${A}/leads`, ops, wrap(async (req, res) => {
  const status = LEAD_STATUS.includes(req.query.status) ? req.query.status : null;
  res.json(await db.many(
    `SELECT * FROM leads WHERE ($1::text IS NULL OR status=$1) ORDER BY created_at DESC LIMIT 300`, [status]
  ));
}));

router.put(`${A}/leads/:id`, ops, wrap(async (req, res) => {
  const b = req.body || {};
  const row = await db.one('UPDATE leads SET status=$2, notes=$3, updated_at=now() WHERE id=$1 RETURNING *', [
    id(req.params.id), LEAD_STATUS.includes(b.status) ? b.status : 'novo', str(b.notes, 2000),
  ]);
  if (!row) throw new HttpError(404, 'Solicitação não encontrada.');
  res.json(row);
}));

router.post(`${A}/leads/:id/client`, ops, wrap(async (req, res) => {
  const l = await db.one('SELECT * FROM leads WHERE id=$1', [id(req.params.id)]);
  if (!l) throw new HttpError(404, 'Solicitação não encontrada.');
  let c = l.phone ? await db.one('SELECT * FROM clients WHERE phone=$1 LIMIT 1', [l.phone]) : null;
  if (!c) c = await db.one('INSERT INTO clients (name, phone, notes) VALUES ($1,$2,$3) RETURNING *', [l.name, l.phone, l.message]);
  res.json(c);
}));

router.delete(`${A}/leads/:id`, del, wrap(async (req, res) => {
  await db.query('DELETE FROM leads WHERE id=$1', [id(req.params.id)]);
  await auth.audit(req, 'lead_delete', 'lead', req.params.id);
  res.json({ ok: true });
}));

// ---------------- Avaliações com IA ----------------
const assessId = (v) => {
  if (!UUID_RE.test(String(v))) throw new HttpError(404, 'Avaliação não encontrada.');
  return v;
};

router.get(`${A}/assessments`, ops, wrap(async (req, res) => {
  const status = ASSESS_STATUS.includes(req.query.status) ? req.query.status : null;
  res.json(await db.many(
    `SELECT id,name,age,phone,region,procedure_name,status,sim_status,sim_count,consent_share_clinic,consent_whatsapp,
            evaluation_requested_at,files_purged_at,created_at
     FROM assessments WHERE ($1::text IS NULL OR status=$1) ORDER BY created_at DESC LIMIT 300`, [status]
  ));
}));

router.get(`${A}/assessments/:id`, ops, wrap(async (req, res) => {
  const a = await db.one('SELECT * FROM assessments WHERE id=$1', [assessId(req.params.id)]);
  if (!a) throw new HttpError(404, 'Avaliação não encontrada.');
  delete a.token_hash;
  const files = await db.many(
    'SELECT id, kind, source_kind, intensity, width, height, created_at FROM assessment_files WHERE assessment_id=$1 ORDER BY created_at', [a.id]
  );
  const messages = await db.many('SELECT * FROM wa_messages WHERE phone=$1 ORDER BY created_at DESC LIMIT 50', [a.phone]);
  await auth.audit(req, 'assessment_view', 'assessment', a.id);
  res.json({ ...a, files, messages, retention_days: config.retentionDays });
}));

// Fotos só aparecem para a equipe se a cliente autorizou o compartilhamento com a clínica.
router.get(`${A}/assessments/:id/files/:fileId`, ops, wrap(async (req, res) => {
  const a = await db.one('SELECT consent_share_clinic FROM assessments WHERE id=$1', [assessId(req.params.id)]);
  if (!a) throw new HttpError(404, 'Arquivo não encontrado.');
  if (!UUID_RE.test(req.params.fileId)) throw new HttpError(404, 'Arquivo não encontrado.');
  const f = await sim.loadFile('id=$1 AND assessment_id=$2', [req.params.fileId, req.params.id]);
  if (!f) throw new HttpError(404, 'Arquivo não encontrado.');
  if (!a.consent_share_clinic) throw new HttpError(403, 'A cliente não autorizou o compartilhamento das fotografias com a equipe.');
  res.set({ 'Content-Type': f.mime, 'Cache-Control': 'no-store, private' });
  res.send(f.buffer);
}));

router.put(`${A}/assessments/:id`, ops, wrap(async (req, res) => {
  const b = req.body || {};
  const row = await db.one('UPDATE assessments SET status=$2, notes=$3, updated_at=now() WHERE id=$1 RETURNING id,status,notes', [
    assessId(req.params.id), ASSESS_STATUS.includes(b.status) ? b.status : 'novo', str(b.notes, 4000),
  ]);
  if (!row) throw new HttpError(404, 'Avaliação não encontrada.');
  await auth.audit(req, 'assessment_update', 'assessment', row.id);
  res.json(row);
}));

router.post(`${A}/assessments/:id/files/delete`, del, wrap(async (req, res) => {
  const aid = assessId(req.params.id);
  await db.query('DELETE FROM assessment_files WHERE assessment_id=$1', [aid]);
  await db.query("UPDATE assessments SET files_purged_at=now(), sim_status=CASE WHEN sim_status='pronto' THEN 'expirado' ELSE sim_status END WHERE id=$1", [aid]);
  await auth.audit(req, 'assessment_files_delete', 'assessment', aid);
  res.json({ ok: true });
}));

router.delete(`${A}/assessments/:id`, del, wrap(async (req, res) => {
  const aid = assessId(req.params.id);
  await db.query('DELETE FROM assessments WHERE id=$1', [aid]);
  await auth.audit(req, 'assessment_delete', 'assessment', aid);
  res.json({ ok: true });
}));

// ---------------- Clientes ----------------
function clientFields(b) {
  const name = str(b.name, 100);
  if (name.length < 2) throw new HttpError(400, 'Informe o nome da cliente.');
  const phoneRaw = str(b.phone, 30);
  const phone = phoneRaw ? wa.normalizePhone(phoneRaw) : '';
  if (phoneRaw && !phone) throw new HttpError(400, 'Telefone inválido. Use DDD + número.');
  const email = str(b.email, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-mail inválido.');
  const birth = str(b.birth_date, 10);
  if (birth && !/^\d{4}-\d{2}-\d{2}$/.test(birth)) throw new HttpError(400, 'Data de nascimento inválida.');
  return { name, phone, email, birth_date: birth || null, notes: str(b.notes, 4000), whatsapp_opt_in: bool(b.whatsapp_opt_in) };
}

router.get(`${A}/clients`, ops, wrap(async (req, res) => {
  const q = str(req.query.q, 80);
  res.json(await db.many(
    `SELECT c.*, (SELECT count(*) FROM appointments WHERE client_id=c.id) AS agendamentos,
            (SELECT count(*) FROM assessments WHERE client_id=c.id) AS avaliacoes
     FROM clients c WHERE ($1='' OR c.name ILIKE '%'||$1||'%' OR (regexp_replace($1,'\\D','','g') <> '' AND c.phone LIKE '%'||regexp_replace($1,'\\D','','g')||'%'))
     ORDER BY c.created_at DESC LIMIT 300`, [q]
  ));
}));

router.get(`${A}/clients/:id`, ops, wrap(async (req, res) => {
  const c = await db.one('SELECT * FROM clients WHERE id=$1', [id(req.params.id)]);
  if (!c) throw new HttpError(404, 'Cliente não encontrada.');
  const [appointments, assessments, leads] = await Promise.all([
    db.many('SELECT * FROM appointments WHERE client_id=$1 ORDER BY starts_at DESC', [c.id]),
    db.many('SELECT id, procedure_name, status, sim_status, created_at FROM assessments WHERE client_id=$1 ORDER BY created_at DESC', [c.id]),
    c.phone ? db.many('SELECT * FROM leads WHERE phone=$1 ORDER BY created_at DESC', [c.phone]) : [],
  ]);
  res.json({ ...c, appointments, assessments, leads });
}));

router.post(`${A}/clients`, ops, wrap(async (req, res) => {
  const f = clientFields(req.body || {});
  const row = await db.one(
    'INSERT INTO clients (name,phone,email,birth_date,notes,whatsapp_opt_in) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [f.name, f.phone, f.email, f.birth_date, f.notes, f.whatsapp_opt_in]
  );
  await auth.audit(req, 'client_create', 'client', row.id);
  res.status(201).json(row);
}));

router.put(`${A}/clients/:id`, ops, wrap(async (req, res) => {
  const f = clientFields(req.body || {});
  const row = await db.one(
    'UPDATE clients SET name=$2,phone=$3,email=$4,birth_date=$5,notes=$6,whatsapp_opt_in=$7,updated_at=now() WHERE id=$1 RETURNING *',
    [id(req.params.id), f.name, f.phone, f.email, f.birth_date, f.notes, f.whatsapp_opt_in]
  );
  if (!row) throw new HttpError(404, 'Cliente não encontrada.');
  await auth.audit(req, 'client_update', 'client', row.id);
  res.json(row);
}));

router.delete(`${A}/clients/:id`, del, wrap(async (req, res) => {
  await db.query('DELETE FROM clients WHERE id=$1', [id(req.params.id)]);
  await auth.audit(req, 'client_delete', 'client', req.params.id);
  res.json({ ok: true });
}));

// ---------------- Agendamentos ----------------
async function appointmentFields(b) {
  const starts = new Date(b.starts_at);
  if (!b.starts_at || Number.isNaN(starts.getTime())) throw new HttpError(400, 'Informe data e horário válidos.');
  let client = null;
  if (b.client_id) client = await db.one('SELECT * FROM clients WHERE id=$1', [parseInt(b.client_id, 10) || 0]);
  const name = str(b.client_name, 100) || client?.name || '';
  if (name.length < 2) throw new HttpError(400, 'Informe a cliente.');
  let proc = null;
  if (b.procedure_id) proc = await db.one('SELECT id, name FROM procedures WHERE id=$1', [parseInt(b.procedure_id, 10) || 0]);
  const phoneRaw = str(b.phone, 30) || client?.phone || '';
  const phone = phoneRaw ? wa.normalizePhone(phoneRaw) : '';
  if (phoneRaw && !phone) throw new HttpError(400, 'Telefone inválido.');
  const duration = Math.min(600, Math.max(10, parseInt(b.duration_min, 10) || 60));
  return {
    client_id: client?.id || null, client_name: name, phone, procedure_id: proc?.id || null,
    procedure_name: proc?.name || str(b.procedure_name, 100), starts_at: starts.toISOString(), duration_min: duration,
    status: APPT_STATUS.includes(b.status) ? b.status : 'agendado', notes: str(b.notes, 2000),
  };
}

router.get(`${A}/appointments`, ops, wrap(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 7 * 864e5);
  const to = req.query.to ? new Date(req.query.to) : new Date(Date.now() + 60 * 864e5);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new HttpError(400, 'Período inválido.');
  res.json(await db.many('SELECT * FROM appointments WHERE starts_at BETWEEN $1 AND $2 ORDER BY starts_at', [from, to]));
}));

router.post(`${A}/appointments`, ops, wrap(async (req, res) => {
  const f = await appointmentFields(req.body || {});
  const clash = await db.one(
    `SELECT client_name FROM appointments WHERE status IN ('agendado','confirmado')
     AND tstzrange(starts_at, starts_at + (duration_min || ' minutes')::interval) && tstzrange($1::timestamptz, $1::timestamptz + ($2 || ' minutes')::interval) LIMIT 1`,
    [f.starts_at, String(f.duration_min)]
  );
  if (clash && !bool(req.body?.force)) {
    return res.status(409).json({ error: `Já existe um horário marcado neste período (${clash.client_name}).`, conflict: true });
  }
  const row = await db.one(
    `INSERT INTO appointments (client_id,client_name,phone,procedure_id,procedure_name,starts_at,duration_min,status,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [f.client_id, f.client_name, f.phone, f.procedure_id, f.procedure_name, f.starts_at, f.duration_min, f.status, f.notes]
  );
  await auth.audit(req, 'appointment_create', 'appointment', row.id);
  res.status(201).json(row);
}));

router.put(`${A}/appointments/:id`, ops, wrap(async (req, res) => {
  const f = await appointmentFields(req.body || {});
  const row = await db.one(
    `UPDATE appointments SET client_id=$2,client_name=$3,phone=$4,procedure_id=$5,procedure_name=$6,starts_at=$7,duration_min=$8,status=$9,notes=$10,updated_at=now()
     WHERE id=$1 RETURNING *`,
    [id(req.params.id), f.client_id, f.client_name, f.phone, f.procedure_id, f.procedure_name, f.starts_at, f.duration_min, f.status, f.notes]
  );
  if (!row) throw new HttpError(404, 'Agendamento não encontrado.');
  await auth.audit(req, 'appointment_update', 'appointment', row.id);
  res.json(row);
}));

router.delete(`${A}/appointments/:id`, ops, wrap(async (req, res) => {
  await db.query('DELETE FROM appointments WHERE id=$1', [id(req.params.id)]);
  await auth.audit(req, 'appointment_delete', 'appointment', req.params.id);
  res.json({ ok: true });
}));

// ---------------- WhatsApp ----------------
router.get(`${A}/whatsapp/messages`, ops, wrap(async (req, res) => {
  const phone = wa.normalizePhone(req.query.phone);
  if (!phone) return res.json([]);
  res.json(await db.many('SELECT * FROM wa_messages WHERE phone=$1 ORDER BY created_at DESC LIMIT 100', [phone]));
}));

router.post(`${A}/whatsapp/send`, ops, wrap(async (req, res) => {
  const b = req.body || {};
  const phone = wa.normalizePhone(b.phone);
  if (!phone) throw new HttpError(400, 'Número de WhatsApp inválido.');
  const text = str(b.text, 1000);
  if (!text) throw new HttpError(400, 'Escreva a mensagem.');
  const manual = wa.waLink(phone, text);
  if (!config.whatsappConfigured()) {
    return res.status(503).json({ error: 'A API oficial do WhatsApp ainda não foi configurada. Use o envio manual.', wa_link: manual });
  }
  try {
    if (b.mode === 'template') {
      await wa.sendTemplate(phone, config.whatsapp.templateFollowup, [str(b.first_name, 40) || 'tudo bem', text], { user_id: req.user.id });
    } else {
      if (!(await wa.within24h(phone))) {
        return res.status(409).json({
          error: 'A cliente não enviou mensagem nas últimas 24h. Pelas regras do WhatsApp, use o envio por modelo aprovado.',
          needs_template: true, wa_link: manual,
        });
      }
      await wa.sendText(phone, text, { user_id: req.user.id });
    }
  } catch (e) {
    return res.status(e.status === 429 ? 429 : 502).json({ error: e.userMessage || 'Falha ao enviar.', wa_link: manual });
  }
  await auth.audit(req, 'whatsapp_send', 'phone', phone.slice(-4));
  res.json({ ok: true });
}));

// ---------------- Equipe (somente proprietária) ----------------
router.get(`${A}/users`, owner, wrap(async (req, res) => {
  res.json(await db.many('SELECT id,name,email,role,active,last_login_at,created_at FROM users ORDER BY id'));
}));

router.post(`${A}/users`, owner, wrap(async (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 80);
  const email = str(b.email, 160).toLowerCase();
  const password = String(b.password || '');
  if (name.length < 2) throw new HttpError(400, 'Informe o nome.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-mail inválido.');
  if (password.length < 10) throw new HttpError(400, 'A senha precisa ter pelo menos 10 caracteres.');
  if (!auth.ROLES[b.role]) throw new HttpError(400, 'Nível de acesso inválido.');
  if (await db.one('SELECT 1 FROM users WHERE email=$1', [email])) throw new HttpError(409, 'Já existe um acesso com este e-mail.');
  const row = await db.one('INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id,name,email,role,active',
    [name, email, await bcrypt.hash(password, 12), b.role]);
  await auth.audit(req, 'user_create', 'user', row.id);
  res.status(201).json(row);
}));

router.put(`${A}/users/:id`, owner, wrap(async (req, res) => {
  const uid = id(req.params.id);
  const b = req.body || {};
  if (uid === req.user.id && (b.role !== req.user.role || !bool(b.active))) {
    throw new HttpError(400, 'Você não pode alterar o próprio nível de acesso nem se desativar.');
  }
  if (!auth.ROLES[b.role]) throw new HttpError(400, 'Nível de acesso inválido.');
  const row = await db.one('UPDATE users SET name=$2, role=$3, active=$4 WHERE id=$1 RETURNING id,name,email,role,active',
    [uid, str(b.name, 80), b.role, bool(b.active)]);
  if (!row) throw new HttpError(404, 'Usuário não encontrado.');
  if (b.password) {
    if (String(b.password).length < 10) throw new HttpError(400, 'A senha precisa ter pelo menos 10 caracteres.');
    await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [uid, await bcrypt.hash(String(b.password), 12)]);
    await db.query('DELETE FROM sessions WHERE user_id=$1', [uid]);
  }
  if (!row.active) await db.query('DELETE FROM sessions WHERE user_id=$1', [uid]);
  await auth.audit(req, 'user_update', 'user', uid);
  res.json(row);
}));

router.delete(`${A}/users/:id`, owner, wrap(async (req, res) => {
  const uid = id(req.params.id);
  if (uid === req.user.id) throw new HttpError(400, 'Você não pode excluir o próprio acesso.');
  await db.query('DELETE FROM users WHERE id=$1', [uid]);
  await auth.audit(req, 'user_delete', 'user', uid);
  res.json({ ok: true });
}));

router.get(`${A}/audit`, auth.requireAuth('audit'), wrap(async (req, res) => {
  res.json(await db.many(
    'SELECT l.*, u.name AS user_name FROM audit_log l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.id DESC LIMIT 300'
  ));
}));

module.exports = router;
