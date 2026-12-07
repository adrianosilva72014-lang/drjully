'use strict';
// Criptografia AES-256-GCM para fotografias faciais e simulações (dados sensíveis — LGPD).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('./config');

let KEY;
function loadKey() {
  if (KEY) return KEY;
  let b64 = config.encryptionKey;
  if (!b64) {
    if (config.isProd) {
      throw new Error('DATA_ENCRYPTION_KEY é obrigatória em produção (32 bytes em base64).');
    }
    // Desenvolvimento: gera e guarda uma chave local (nunca use em produção).
    const f = path.join(__dirname, '..', '.dev-encryption-key');
    if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
    b64 = fs.readFileSync(f, 'utf8').trim();
  }
  const key = Buffer.from(b64, 'base64');
  if (key.length !== 32) throw new Error('DATA_ENCRYPTION_KEY deve ter exatamente 32 bytes (base64).');
  KEY = key;
  return KEY;
}

function encrypt(buf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', loadKey(), iv);
  const data = Buffer.concat([cipher.update(buf), cipher.final()]);
  return { iv, tag: cipher.getAuthTag(), data };
}

function decrypt({ iv, tag, data }) {
  const d = crypto.createDecipheriv('aes-256-gcm', loadKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]);
}

const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
function safeEqual(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

module.exports = { encrypt, decrypt, randomToken, sha256, safeEqual, loadKey };
