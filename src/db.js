'use strict';
const { Pool, types } = require('pg');
const config = require('./config');

// BIGINT -> number (contagens)
types.setTypeParser(20, (v) => parseInt(v, 10));

function sslOption() {
  if (config.dbSsl === 'false') return false;
  if (config.dbSsl === 'true') return { rejectUnauthorized: false };
  const local = /@(localhost|127\.0\.0\.1|\/)|host=\//.test(config.databaseUrl) || !/@/.test(config.databaseUrl);
  return local ? false : { rejectUnauthorized: false };
}

const pool = new Pool({ connectionString: config.databaseUrl, ssl: sslOption(), max: 10 });
pool.on('error', (e) => require('./logger').error('pg_pool_error', { err: e.message }));
const SCHEMA_NAME = /^[a-z_][a-z0-9_]{0,40}$/.test(config.dbSchema) ? config.dbSchema : '';
// banco compartilhado: todas as tabelas do site ficam num schema próprio (ex.: "jullyana")
if (SCHEMA_NAME) pool.on('connect', (c) => { c.query(`SET search_path TO ${SCHEMA_NAME}, public, extensions`).catch(() => {}); });

const query = (text, params) => pool.query(text, params);
const one = async (text, params) => (await pool.query(text, params)).rows[0] || null;
const many = async (text, params) => (await pool.query(text, params)).rows;

async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

const SCHEMA = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mime TEXT NOT NULL,
  data BYTEA NOT NULL,
  thumb BYTEA,
  width INT, height INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS procedures (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  details JSONB NOT NULL DEFAULT '[]',
  price_cents INT,
  region TEXT NOT NULL DEFAULT 'rosto',
  sim_angle TEXT NOT NULL DEFAULT 'frontal',
  sim_prompt TEXT NOT NULL DEFAULT '',
  image_id UUID REFERENCES images(id) ON DELETE SET NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  sort INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gallery (
  id SERIAL PRIMARY KEY,
  image_id UUID NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  caption TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'clinica',
  active BOOLEAN NOT NULL DEFAULT true,
  sort INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'atendente',
  active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  birth_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  whatsapp_opt_in BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS clients_phone_idx ON clients(phone);

CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  procedure_id INT REFERENCES procedures(id) ON DELETE SET NULL,
  procedure_name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'agendamento',
  preferred TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'novo',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  age INT NOT NULL,
  phone TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT '',
  procedure_id INT REFERENCES procedures(id) ON DELETE SET NULL,
  procedure_name TEXT NOT NULL DEFAULT '',
  consent_processing BOOLEAN NOT NULL DEFAULT false,
  consent_share_clinic BOOLEAN NOT NULL DEFAULT false,
  consent_whatsapp BOOLEAN NOT NULL DEFAULT false,
  consent_at TIMESTAMPTZ,
  consent_ip TEXT NOT NULL DEFAULT '',
  consent_version TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'novo',
  sim_status TEXT NOT NULL DEFAULT 'pendente',
  sim_error TEXT NOT NULL DEFAULT '',
  sim_count INT NOT NULL DEFAULT 0,
  evaluation_requested_at TIMESTAMPTZ,
  clinic_notified_at TIMESTAMPTZ,
  client_id INT REFERENCES clients(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  files_purged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assessments_created_idx ON assessments(created_at DESC);

CREATE TABLE IF NOT EXISTS assessment_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,              -- frontal | direita | esquerda | simulacao
  source_kind TEXT,                -- para simulações: qual foto foi usada
  intensity TEXT,
  mime TEXT NOT NULL,
  iv BYTEA NOT NULL, tag BYTEA NOT NULL, data BYTEA NOT NULL,
  width INT, height INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assessment_files_a_idx ON assessment_files(assessment_id, kind, created_at DESC);

CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY,
  client_id INT REFERENCES clients(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  procedure_id INT REFERENCES procedures(id) ON DELETE SET NULL,
  procedure_name TEXT NOT NULL DEFAULT '',
  starts_at TIMESTAMPTZ NOT NULL,
  duration_min INT NOT NULL DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'agendado',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS appointments_starts_idx ON appointments(starts_at);

CREATE TABLE IF NOT EXISTS wa_messages (
  id SERIAL PRIMARY KEY,
  direction TEXT NOT NULL,        -- out | in
  phone TEXT NOT NULL,
  kind TEXT NOT NULL,             -- template | text | image
  body TEXT NOT NULL DEFAULT '',
  wa_message_id TEXT,
  status TEXT NOT NULL DEFAULT 'enviado',
  error TEXT NOT NULL DEFAULT '',
  assessment_id UUID REFERENCES assessments(id) ON DELETE SET NULL,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_messages_phone_idx ON wa_messages(phone, created_at DESC);
CREATE INDEX IF NOT EXISTS wa_messages_wamid_idx ON wa_messages(wa_message_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

async function migrate() {
  if (SCHEMA_NAME) {
    const { rowCount } = await query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [SCHEMA_NAME]);
    if (!rowCount) await query(`CREATE SCHEMA ${SCHEMA_NAME}`);
  }
  await query(SCHEMA.replace('CREATE EXTENSION IF NOT EXISTS pgcrypto;', ''));
}

module.exports = { pool, query, one, many, tx, migrate };
