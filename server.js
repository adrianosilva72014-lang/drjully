'use strict';
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const multer = require('multer');
const config = require('./src/config');
const log = require('./src/logger');
const db = require('./src/db');
const { seed } = require('./src/seed');
const retention = require('./src/retention');
const render = require('./src/render');
const { loadKey } = require('./src/crypto');
const { wrap } = require('./src/util');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", 'https://fonts.googleapis.com'],
        'style-src-attr': ["'unsafe-inline'"], // atributos style="" (sem risco de execução de script)
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'img-src': ["'self'", 'data:', 'blob:'],
        'connect-src': ["'self'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'"],
        'upgrade-insecure-requests': config.isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
  }));
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });
  app.use(compression());

  // Log de requisições (sem dados pessoais)
  app.use((req, res, next) => {
    const t = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/media/') || req.path.startsWith('/css/') || req.path.startsWith('/js/') || req.path.startsWith('/img/')) return;
      log.info('http', { m: req.method, p: req.path.replace(/[0-9a-f-]{36}/gi, ':id'), s: res.statusCode, ms: Date.now() - t });
    });
    next();
  });

  // Webhook precisa do corpo bruto (assinatura) — registrado antes do parser JSON.
  app.use(require('./src/routes/webhook'));
  app.use(express.json({ limit: '200kb' }));

  app.use(require('./src/routes/public'));
  app.use(require('./src/routes/assessment'));
  app.use(require('./src/routes/admin'));

  // Páginas públicas (renderizadas no servidor)
  const html = (fn) => wrap(async (req, res, next) => {
    const out = await fn(req);
    if (out == null) return next();
    res.set('Cache-Control', 'no-cache').type('html').send(out);
  });
  app.get('/', html(() => render.renderHome()));
  app.get('/procedimentos/:slug', html((req) => render.renderProcedure(String(req.params.slug).slice(0, 80))));
  app.get('/avaliacao', html(() => render.renderAssessment()));
  app.get('/privacidade', html(() => render.renderPrivacy()));
  app.get('/sitemap.xml', wrap(async (req, res) => res.type('application/xml').send(await render.renderSitemap())));
  app.get('/robots.txt', (req, res) =>
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /sistema\nDisallow: /api/\nSitemap: ${config.publicUrl}/sitemap.xml\n`));

  // Sistema da Clínica (gestão: atendimentos, agenda, vendas, caixa...). É um app que fala direto com o
  // Supabase da clínica; por isso tem uma política de segurança própria, liberando só esse endereço.
  const SISTEMA_SUPA = config.sistema.url || 'https://byjcknmrprwiyswgklda.supabase.co';
  app.get(['/sistema', '/sistema/'], (req, res) => {
    res.set({
      'Cache-Control': 'no-cache',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        `img-src 'self' data: blob: ${SISTEMA_SUPA}`,
        `connect-src 'self' ${SISTEMA_SUPA}`,
        "frame-ancestors 'none'", "form-action 'self'", "base-uri 'self'", "object-src 'none'",
      ].join('; '),
    });
    res.sendFile(path.join(__dirname, 'sistema', 'index.html'));
  });

  app.get(['/admin', '/admin/'], (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    res.sendFile(path.join(__dirname, 'public', 'admin', 'index.html'));
  });

  app.use(express.static(path.join(__dirname, 'public'), {
    index: false,
    maxAge: config.isProd ? '7d' : 0,
    setHeaders: (res, file) => { if (file.includes(`${path.sep}admin${path.sep}`)) res.setHeader('X-Robots-Tag', 'noindex'); },
  }));

  // 404
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Recurso não encontrado.' });
    res.status(404).type('html').send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Página não encontrada</title><link rel="stylesheet" href="/css/site.css"></head><body class="page"><main class="legal center"><p class="eyebrow">404</p><h1 class="display-md">Página não encontrada</h1><p><a class="btn btn--dark" href="/">Voltar ao início</a></p></main></body></html>`);
  });

  // Tratamento central de erros: mensagens amigáveis, sem vazar detalhes internos.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let status = err.status || err.statusCode || 500;
    let message = err.expose ? err.message : 'Ocorreu um erro inesperado. Tente novamente.';
    if (err instanceof multer.MulterError) {
      status = 400;
      message = err.code === 'LIMIT_FILE_SIZE' ? 'A foto é muito grande (máximo 12 MB).' : 'Não foi possível receber o arquivo.';
    } else if (err.type === 'entity.too.large') {
      status = 413; message = 'Conteúdo muito grande.';
    } else if (err.type === 'entity.parse.failed') {
      status = 400; message = 'Requisição inválida.';
    }
    if (status >= 500) log.error('unhandled', { p: req.path, err: err.message, stack: err.stack?.split('\n').slice(0, 4).join(' | ') });
    if (res.headersSent) return;
    res.status(status).json({ error: message });
  });
  return app;
}

async function start() {
  loadKey(); // valida a chave de criptografia antes de aceitar tráfego
  await db.migrate();
  await seed();
  await retention.recoverInterrupted();
  retention.start();
  const app = createApp();
  const server = app.listen(config.port, () => log.info('server_started', {
    port: config.port, url: config.publicUrl, ai: config.aiConfigured() ? config.ai.provider : 'desativada',
    whatsapp_api: config.whatsappConfigured(),
  }));
  const shutdown = () => { server.close(() => db.pool.end().finally(() => process.exit(0))); setTimeout(() => process.exit(0), 8000).unref(); };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  return server;
}

if (require.main === module) {
  start().catch((e) => {
    log.error('startup_failed', { err: e.message });
    process.exit(1);
  });
}

module.exports = { createApp, start };
