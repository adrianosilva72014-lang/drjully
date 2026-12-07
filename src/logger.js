'use strict';
// Logs estruturados em JSON (capturados pelo Render/host). Nunca registrar fotos, tokens ou chaves.
function log(level, msg, meta = {}) {
  const line = { t: new Date().toISOString(), level, msg, ...meta };
  const out = level === 'error' || level === 'warn' ? process.stderr : process.stdout;
  out.write(JSON.stringify(line) + '\n');
}
module.exports = {
  info: (m, x) => log('info', m, x),
  warn: (m, x) => log('warn', m, x),
  error: (m, x) => log('error', m, x),
};
