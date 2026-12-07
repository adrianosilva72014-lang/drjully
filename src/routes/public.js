'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const config = require('../config');
const wa = require('../whatsapp');
const sistema = require('../sistema');
const { wrap, str, getSite, HttpError, UUID_RE } = require('../util');

const router = express.Router();

const PUBLIC_SITE_KEYS = [
  'brand_name', 'specialty', 'hero_title', 'hero_subtitle', 'whatsapp_number', 'whatsapp_default_message',
  'whatsapp_procedure_message', 'instagram', 'address', 'hours', 'show_prices',
];

router.get('/healthz', wrap(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ ok: true });
}));

router.get('/api/public/config', wrap(async (req, res) => {
  const site = await getSite();
  const procedures = await db.many(
    `SELECT id, slug, name, tagline, region, sim_angle, price_cents, image_id FROM procedures WHERE active ORDER BY sort, id`
  );
  const pub = Object.fromEntries(PUBLIC_SITE_KEYS.map((k) => [k, site[k]]));
  res.set('Cache-Control', 'no-cache');
  res.json({
    site: pub,
    procedures: procedures.map((p) => ({ ...p, price_cents: site.show_prices === false ? null : p.price_cents })),
    features: { ai: config.aiConfigured(), whatsapp_api: config.whatsappConfigured(), max_simulations: config.maxSimulationsPerAssessment },
  });
}));

// Imagens públicas (procedimentos, galeria, retrato). IDs mudam a cada troca => cache longo.
router.get('/media/:id', wrap(async (req, res) => {
  const id = req.params.id.replace(/\.webp$/, '');
  if (!UUID_RE.test(id)) throw new HttpError(404, 'Imagem não encontrada.');
  const thumb = req.query.s === 'thumb';
  const img = await db.one(`SELECT mime, ${thumb ? 'COALESCE(thumb,data)' : 'data'} AS bytes FROM images WHERE id=$1`, [id]);
  if (!img) throw new HttpError(404, 'Imagem não encontrada.');
  res.set({ 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable' });
  res.send(img.bytes);
}));

const leadLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Muitas solicitações. Tente novamente mais tarde.' } });

// Solicitação de agendamento/informação (salva no painel e devolve o link do WhatsApp personalizado).
router.post('/api/leads', leadLimiter, wrap(async (req, res) => {
  const b = req.body || {};
  if (str(b.website)) return res.json({ ok: true, wa_link: '' }); // honeypot anti-robô
  const name = str(b.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Informe seu nome.');
  const phoneRaw = str(b.phone, 30);
  const phone = phoneRaw ? wa.normalizePhone(phoneRaw) : '';
  if (phoneRaw && !phone) throw new HttpError(400, 'Confira o número de WhatsApp informado (com DDD).');
  const kind = ['agendamento', 'informacao', 'avaliacao'].includes(b.kind) ? b.kind : 'agendamento';
  let proc = null;
  if (b.procedure_id) proc = await db.one('SELECT id, name, price_cents FROM procedures WHERE id=$1 AND active', [parseInt(b.procedure_id, 10) || 0]);
  const preferred = str(b.preferred, 60);
  const message = str(b.message, 600);
  const lead = await db.one(
    'INSERT INTO leads (name, phone, procedure_id, procedure_name, kind, preferred, message) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
    [name, phone, proc?.id || null, proc?.name || '', kind, preferred, message]
  );
  // também entra no Sistema da Clínica (sem atrasar a resposta para a cliente)
  setImmediate(() => sistema.enviarSolicitacao({
    ref: `lead-${lead.id}`, nome: name, telefone: phone, procedimento: proc?.name || 'Avaliação',
    preco: proc?.price_cents != null ? proc.price_cents / 100 : 0,
    tipo: kind === 'agendamento' ? 'pedido' : 'consulta', origem: 'site',
    obs: [kind === 'agendamento' ? 'Pedido de agendamento pelo site' : 'Dúvida pelo site', preferred && `melhor período: ${preferred}`, message].filter(Boolean).join(' · '),
    link: `${config.publicUrl}/admin/#/solicitacoes`,
  }));
  const site = await getSite();
  let text = proc
    ? String(site.whatsapp_procedure_message || '').replace(/\{procedimento\}/g, proc.name)
    : String(site.whatsapp_default_message || '');
  text = `${text}\n\nNome: ${name}`;
  if (preferred) text += `\nMelhor período: ${preferred}`;
  if (message) text += `\n${message}`;
  res.json({ ok: true, wa_link: wa.waLink(site.whatsapp_number, text) });
}));

module.exports = router;
