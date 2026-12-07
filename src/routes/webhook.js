'use strict';
// Webhook da WhatsApp Cloud API: verificação (GET) e eventos de status/mensagens recebidas (POST).
const express = require('express');
const config = require('../config');
const wa = require('../whatsapp');
const log = require('../logger');
const { safeEqual } = require('../crypto');

const router = express.Router();

router.get('/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = String(req.query['hub.verify_token'] || '');
  if (mode === 'subscribe' && config.whatsapp.verifyToken && safeEqual(token, config.whatsapp.verifyToken)) {
    return res.type('text/plain').send(String(req.query['hub.challenge'] || ''));
  }
  res.sendStatus(403);
});

router.post('/webhooks/whatsapp', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!wa.verifySignature(raw, req.get('x-hub-signature-256'))) return res.sendStatus(401);
  res.sendStatus(200); // responde rápido; a Meta reenvia se não receber 200
  try {
    await wa.handleWebhook(JSON.parse(raw.toString('utf8') || '{}'));
  } catch (e) {
    log.error('wa_webhook_failed', { err: e.message });
  }
});

module.exports = router;
