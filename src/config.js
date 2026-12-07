'use strict';
// Configuração central. Todas as chaves ficam SOMENTE no servidor (variáveis de ambiente).
const fs = require('fs');
const path = require('path');

// Carrega .env local (desenvolvimento) sem dependências externas.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

const env = (k, d = '') => (process.env[k] ?? d).toString().trim();
const int = (k, d) => {
  const n = parseInt(env(k, String(d)), 10);
  return Number.isFinite(n) ? n : d;
};

const isProd = env('NODE_ENV') === 'production';

const config = {
  isProd,
  port: int('PORT', 3000),
  publicUrl: env('PUBLIC_URL', 'http://localhost:3000').replace(/\/+$/, ''),
  databaseUrl: env('DATABASE_URL', 'postgres://postgres@localhost:5432/jullyana'),
  dbSsl: env('DB_SSL', 'auto'), // auto | true | false
  dbSchema: env('DB_SCHEMA', ''), // ex.: jullyana (área própria dentro de um banco compartilhado)
  encryptionKey: env('DATA_ENCRYPTION_KEY'), // 32 bytes em base64
  retentionDays: int('RETENTION_DAYS', 30),
  maxSimulationsPerAssessment: int('MAX_SIMULATIONS', 3),
  trustProxy: env('TRUST_PROXY', '1'),
  admin: {
    email: env('ADMIN_EMAIL'),
    password: env('ADMIN_PASSWORD'),
    name: env('ADMIN_NAME', 'Dra. Jullyana Santana'),
  },
  ai: {
    provider: env('AI_PROVIDER', 'openai'), // openai | gemini
    openaiKey: env('OPENAI_API_KEY'),
    openaiBase: env('OPENAI_BASE_URL', 'https://api.openai.com').replace(/\/+$/, ''),
    openaiModel: env('OPENAI_IMAGE_MODEL', 'gpt-image-2.6-sunburst'),
    openaiQuality: env('OPENAI_IMAGE_QUALITY', 'high'),
    geminiKey: env('GEMINI_API_KEY'),
    geminiBase: env('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com').replace(/\/+$/, ''),
    geminiModel: env('GEMINI_IMAGE_MODEL', 'gemini-3.1-flash-image'),
    timeoutMs: int('AI_TIMEOUT_MS', 180000),
  },
  whatsapp: {
    token: env('WHATSAPP_TOKEN'),
    phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID'),
    apiVersion: env('WHATSAPP_API_VERSION', 'v21.0'),
    graphBase: env('WHATSAPP_GRAPH_BASE', 'https://graph.facebook.com').replace(/\/+$/, ''),
    appSecret: env('WHATSAPP_APP_SECRET'),
    verifyToken: env('WHATSAPP_VERIFY_TOKEN'),
    clinicNotifyPhone: env('CLINIC_NOTIFY_PHONE'),
    templateLang: env('WHATSAPP_TEMPLATE_LANG', 'pt_BR'),
    templateSimulation: env('WHATSAPP_TEMPLATE_SIMULATION', 'simulacao_pronta'),
    templateClinic: env('WHATSAPP_TEMPLATE_CLINIC', 'nova_solicitacao'),
    templateFollowup: env('WHATSAPP_TEMPLATE_FOLLOWUP', 'retorno_atendimento'),
  },
};

// Sistema da Clínica (Supabase): recebe as solicitações do site
config.sistema = {
  url: env('SISTEMA_SUPABASE_URL').replace(/\/+$/, ''),
  key: env('SISTEMA_SUPABASE_KEY'), // chave pública (publishable) do projeto
  token: env('SISTEMA_TOKEN'),      // chave secreta da integração (o banco guarda só o hash)
};

config.aiConfigured = () =>
  config.ai.provider === 'gemini' ? !!config.ai.geminiKey : !!config.ai.openaiKey;
config.whatsappConfigured = () => !!(config.whatsapp.token && config.whatsapp.phoneNumberId);

module.exports = config;
