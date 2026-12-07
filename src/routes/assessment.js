'use strict';
const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const config = require('../config');
const wa = require('../whatsapp');
const sim = require('../simulation');
const sistema = require('../sistema');
const { normalizeFacePhoto } = require('../images');
const { randomToken, sha256, safeEqual } = require('../crypto');
const { wrap, str, bool, getSite, HttpError, UUID_RE } = require('../util');

const router = express.Router();
const CONSENT_VERSION = '2026-12-v1';
const PHOTO_KINDS = ['frontal', 'direita', 'esquerda'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 3, fields: 20, fieldSize: 2000 },
  fileFilter: (req, file, cb) => {
    if (!PHOTO_KINDS.includes(file.fieldname)) return cb(new HttpError(400, 'Campo de foto inválido.'));
    if (!/^image\//.test(file.mimetype)) return cb(new HttpError(400, 'Envie apenas fotografias (JPG, PNG ou WEBP).'));
    cb(null, true);
  },
});

const createLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: Number(process.env.RATE_LIMIT_ASSESSMENTS || 6), standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Você atingiu o limite de avaliações por hora. Tente novamente mais tarde.' } });
const actionLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde alguns minutos.' } });

/** Acesso da própria cliente: id + token secreto (entregue só a ela, guardado apenas como hash). */
const clientAccess = wrap(async (req, res, next) => {
  const { id } = req.params;
  const token = req.get('x-access-token') || '';
  if (!UUID_RE.test(id) || !token || token.length > 100) throw new HttpError(404, 'Avaliação não encontrada.');
  const a = await db.one('SELECT * FROM assessments WHERE id=$1', [id]);
  if (!a || !safeEqual(a.token_hash, sha256(token))) throw new HttpError(404, 'Avaliação não encontrada.');
  req.assessment = a;
  next();
});

router.post('/api/assessments', createLimiter, upload.fields(PHOTO_KINDS.map((name) => ({ name, maxCount: 1 }))), wrap(async (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 80);
  const age = parseInt(b.age, 10);
  const phone = wa.normalizePhone(b.phone);
  const region = str(b.region, 40);
  if (name.length < 2) throw new HttpError(400, 'Informe seu nome.');
  if (!Number.isInteger(age) || age < 18 || age > 100) throw new HttpError(400, 'A avaliação online é exclusiva para maiores de 18 anos.');
  if (!phone) throw new HttpError(400, 'Informe um WhatsApp válido, com DDD.');
  if (!bool(b.consent_processing)) throw new HttpError(400, 'É necessário autorizar o uso das fotografias para gerar a simulação.');
  const proc = await db.one('SELECT id, name, sim_angle, price_cents FROM procedures WHERE id=$1 AND active', [parseInt(b.procedure_id, 10) || 0]);
  if (!proc) throw new HttpError(400, 'Selecione um procedimento.');

  const files = req.files || {};
  if (!files.frontal) throw new HttpError(400, 'Envie a foto frontal do rosto.');
  if (proc.sim_angle === 'lateral' && !files.direita && !files.esquerda) {
    throw new HttpError(400, `Para ${proc.name}, envie também uma foto lateral do rosto.`);
  }
  // Valida e re-codifica TODAS as fotos antes de gravar qualquer dado.
  const photos = {};
  for (const k of PHOTO_KINDS) if (files[k]) photos[k] = await normalizeFacePhoto(files[k][0].buffer);

  const token = randomToken(32);
  const consentShare = bool(b.consent_share_clinic);
  const consentWa = bool(b.consent_whatsapp);
  const aiOn = config.aiConfigured();

  const id = await db.tx(async (c) => {
    let client = (await c.query('SELECT id FROM clients WHERE phone=$1 ORDER BY id LIMIT 1', [phone])).rows[0];
    if (!client) {
      client = (await c.query('INSERT INTO clients (name, phone, whatsapp_opt_in) VALUES ($1,$2,$3) RETURNING id', [name, phone, consentWa])).rows[0];
    } else if (consentWa) {
      await c.query('UPDATE clients SET whatsapp_opt_in=true, updated_at=now() WHERE id=$1', [client.id]);
    }
    const r = await c.query(
      `INSERT INTO assessments (token_hash,name,age,phone,region,procedure_id,procedure_name,consent_processing,consent_share_clinic,
         consent_whatsapp,consent_at,consent_ip,consent_version,sim_status,sim_error,client_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8,$9,now(),$10,$11,$12,$13,$14) RETURNING id`,
      [sha256(token), name, age, phone, region, proc.id, proc.name, consentShare, consentWa, req.ip || '', CONSENT_VERSION,
        aiOn ? 'processando' : 'indisponivel', aiOn ? '' : 'A simulação por IA ainda não foi ativada pela clínica.', client.id]
    );
    const aid = r.rows[0].id;
    for (const k of Object.keys(photos)) await sim.storeFile(aid, k, photos[k], {}, c);
    return aid;
  });

  // também entra no Sistema da Clínica, com link seguro para a avaliação no painel do site
  setImmediate(() => sistema.enviarSolicitacao({
    ref: `ia-${id}`, nome: name, telefone: phone, procedimento: proc.name, preco: proc.price_cents != null ? proc.price_cents / 100 : 0,
    tipo: 'consulta', origem: 'avaliacao_ia',
    obs: [`Avaliação com IA · ${age} anos`, region && `região: ${region}`, consentShare ? 'fotos liberadas para a equipe' : 'fotos NÃO compartilhadas com a equipe', consentWa ? 'aceita WhatsApp' : ''].filter(Boolean).join(' · '),
    link: `${config.publicUrl}/admin/#/avaliacoes/${id}`,
  }));
  if (aiOn) {
    setImmediate(() => sim.runSimulation(id, { intensity: 'sutil' }));
  } else {
    setImmediate(async () => sim.notifyClinic(await db.one('SELECT * FROM assessments WHERE id=$1', [id]), 'Nova avaliação pelo site'));
  }
  res.status(201).json({ id, token });
}));

router.get('/api/assessments/:id', clientAccess, wrap(async (req, res) => {
  const a = req.assessment;
  const files = await db.many(
    'SELECT kind, source_kind, intensity, created_at FROM assessment_files WHERE assessment_id=$1 ORDER BY created_at DESC', [a.id]
  );
  const latest = files.find((f) => f.kind === 'simulacao') || null;
  res.set('Cache-Control', 'no-store');
  res.json({
    id: a.id,
    name: a.name,
    procedure_name: a.procedure_name,
    sim_status: sim.isRunning(a.id) ? 'processando' : a.sim_status,
    sim_error: a.sim_error,
    sim_count: a.sim_count,
    max_simulations: config.maxSimulationsPerAssessment,
    photos: files.filter((f) => f.kind !== 'simulacao').map((f) => f.kind),
    simulation: latest ? { source_kind: latest.source_kind, intensity: latest.intensity } : null,
    consent_whatsapp: a.consent_whatsapp,
    evaluation_requested: !!a.evaluation_requested_at,
    retention_days: config.retentionDays,
    features: { ai: config.aiConfigured(), whatsapp_api: config.whatsappConfigured() },
  });
}));

router.get('/api/assessments/:id/file/:kind', clientAccess, wrap(async (req, res) => {
  const { kind } = req.params;
  if (![...PHOTO_KINDS, 'simulacao'].includes(kind)) throw new HttpError(404, 'Arquivo não encontrado.');
  const f = await sim.loadFile('assessment_id=$1 AND kind=$2 ORDER BY created_at DESC', [req.assessment.id, kind]);
  if (!f) throw new HttpError(404, 'Arquivo não encontrado.');
  res.set({ 'Content-Type': f.mime, 'Cache-Control': 'no-store, private', 'Content-Disposition': `inline; filename="${kind}.jpg"` });
  res.send(f.buffer);
}));

router.post('/api/assessments/:id/regenerate', actionLimiter, clientAccess, wrap(async (req, res) => {
  const a = req.assessment;
  if (!config.aiConfigured()) throw new HttpError(503, 'A simulação por IA ainda não foi ativada pela clínica.');
  if (a.files_purged_at) throw new HttpError(410, 'As fotografias desta avaliação já foram excluídas pela política de privacidade.');
  if (sim.isRunning(a.id) || a.sim_status === 'processando') throw new HttpError(409, 'Sua simulação ainda está sendo preparada.');
  if (a.sim_count >= config.maxSimulationsPerAssessment) {
    throw new HttpError(429, 'Você já gerou o número máximo de simulações. A equipe poderá conversar com você na avaliação personalizada.');
  }
  const angle = ['frontal', 'direita', 'esquerda', 'lateral'].includes(req.body?.angle) ? req.body.angle : undefined;
  const intensity = req.body?.intensity === 'moderada' ? 'moderada' : 'sutil';
  await db.query("UPDATE assessments SET sim_status='processando', sim_error='', updated_at=now() WHERE id=$1", [a.id]);
  setImmediate(() => sim.runSimulation(a.id, { angle, intensity }));
  res.status(202).json({ ok: true });
}));

router.post('/api/assessments/:id/whatsapp', actionLimiter, clientAccess, wrap(async (req, res) => {
  const a = req.assessment;
  if (!config.whatsappConfigured()) throw new HttpError(503, 'O envio automático pelo WhatsApp ainda não está ativo. Use o botão de baixar a imagem.');
  if (!a.consent_whatsapp) {
    if (!bool(req.body?.consent)) throw new HttpError(400, 'Autorize o recebimento de mensagens pelo WhatsApp para continuar.');
    await db.query('UPDATE assessments SET consent_whatsapp=true WHERE id=$1', [a.id]);
    if (a.client_id) await db.query('UPDATE clients SET whatsapp_opt_in=true WHERE id=$1', [a.client_id]);
  }
  const f = await sim.loadFile("assessment_id=$1 AND kind='simulacao' ORDER BY created_at DESC", [a.id]);
  if (!f) throw new HttpError(409, 'Sua simulação ainda não está pronta.');
  const recent = await db.one(
    "SELECT 1 FROM wa_messages WHERE assessment_id=$1 AND direction='out' AND kind='template' AND body LIKE $2 AND status<>'falhou' AND created_at > now() - interval '2 minutes'",
    [a.id, `[modelo ${config.whatsapp.templateSimulation}]%`]
  );
  if (recent) throw new HttpError(429, 'Acabamos de enviar sua simulação. Confira seu WhatsApp.');
  try {
    const mediaId = await wa.uploadMedia(f.buffer, f.mime);
    await wa.sendTemplate(a.phone, config.whatsapp.templateSimulation, [a.name.split(' ')[0], a.procedure_name], {
      headerImageId: mediaId, assessment_id: a.id,
    });
  } catch (e) {
    throw new HttpError(e.status === 429 ? 429 : 502, e.userMessage || 'Não foi possível enviar pelo WhatsApp agora. Tente novamente.');
  }
  res.json({ ok: true });
}));

router.post('/api/assessments/:id/request-evaluation', actionLimiter, clientAccess, wrap(async (req, res) => {
  const a = req.assessment;
  const first = !a.evaluation_requested_at;
  await db.query(
    "UPDATE assessments SET evaluation_requested_at=COALESCE(evaluation_requested_at, now()), status=CASE WHEN status='novo' THEN 'avaliacao_solicitada' ELSE status END, updated_at=now() WHERE id=$1",
    [a.id]
  );
  if (first) {
    setImmediate(() => sim.notifyClinic(a, 'Cliente pediu avaliação personalizada'));
    setImmediate(() => sistema.enviarSolicitacao({
      ref: `ia-${a.id}-avaliacao`, nome: a.name, telefone: a.phone, procedimento: a.procedure_name,
      tipo: 'pedido', origem: 'avaliacao_ia', obs: 'Pediu avaliação personalizada depois da simulação com IA',
      link: `${config.publicUrl}/admin/#/avaliacoes/${a.id}`,
    }));
  }
  const site = await getSite();
  const text = `Olá, Dra. Jullyana! Sou ${a.name}. Fiz a simulação de ${a.procedure_name} no site e gostaria de agendar minha avaliação personalizada.`;
  res.json({ ok: true, wa_link: wa.waLink(site.whatsapp_number, text) });
}));

// Direito de exclusão (LGPD): a própria cliente apaga fotos, simulações e a solicitação.
router.delete('/api/assessments/:id', actionLimiter, clientAccess, wrap(async (req, res) => {
  const a = req.assessment;
  await db.tx(async (c) => {
    await c.query('DELETE FROM assessments WHERE id=$1', [a.id]);
    if (a.client_id) {
      await c.query(
        `DELETE FROM clients c WHERE c.id=$1
           AND NOT EXISTS (SELECT 1 FROM assessments WHERE client_id=c.id)
           AND NOT EXISTS (SELECT 1 FROM appointments WHERE client_id=c.id)`,
        [a.client_id]
      );
    }
  });
  res.json({ ok: true });
}));

module.exports = router;
