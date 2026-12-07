'use strict';
const bcrypt = require('bcryptjs');
const db = require('./db');
const config = require('./config');
const { randomToken, sha256 } = require('./crypto');

const COOKIE = 'jss_admin';
const SESSION_HOURS = 12;
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

const ROLES = {
  proprietaria: { label: 'Proprietária', perms: ['ops', 'content', 'delete', 'users', 'audit'] },
  gerente: { label: 'Gerente', perms: ['ops', 'content', 'delete'] },
  atendente: { label: 'Atendente', perms: ['ops'] },
};

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setCookie(res, value, maxAgeSec) {
  const attrs = [`${COOKIE}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSec}`];
  if (config.isProd) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

async function login(email, password) {
  const user = await db.one('SELECT * FROM users WHERE email=$1 AND active', [String(email || '').toLowerCase().trim()]);
  // Compara sempre (mesmo sem usuário) para não revelar quais e-mails existem pelo tempo de resposta.
  const ok = await bcrypt.compare(String(password || ''), user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) return null;
  const token = randomToken(32);
  await db.query(`INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ($1,$2, now() + interval '${SESSION_HOURS} hours')`, [sha256(token), user.id]);
  await db.query('UPDATE users SET last_login_at=now() WHERE id=$1', [user.id]);
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  return { token, user };
}

async function logout(req) {
  const t = parseCookies(req)[COOKIE];
  if (t) await db.query('DELETE FROM sessions WHERE token_hash=$1', [sha256(t)]);
}

async function currentUser(req) {
  const t = parseCookies(req)[COOKIE];
  if (!t || t.length > 100) return null;
  return db.one(
    `SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.expires_at > now() AND u.active`,
    [sha256(t)]
  );
}

const can = (user, perm) => !!user && (ROLES[user.role]?.perms || []).includes(perm);

/** Exige sessão válida. Para métodos que alteram dados, exige também cabeçalho anti-CSRF. */
function requireAuth(perm = 'ops') {
  return async (req, res, next) => {
    try {
      if (!['GET', 'HEAD'].includes(req.method)) {
        if (req.get('x-requested-with') !== 'fetch') return res.status(403).json({ error: 'Requisição bloqueada.' });
        const origin = req.get('origin');
        if (origin && new URL(origin).host !== req.get('host')) return res.status(403).json({ error: 'Origem não permitida.' });
      }
      const user = await currentUser(req);
      if (!user) return res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
      if (!can(user, perm)) return res.status(403).json({ error: 'Seu nível de acesso não permite esta ação.' });
      req.user = user;
      next();
    } catch (e) {
      next(e);
    }
  };
}

async function audit(req, action, entity = '', entityId = '') {
  await db.query('INSERT INTO audit_log (user_id,action,entity,entity_id,ip) VALUES ($1,$2,$3,$4,$5)', [
    req.user?.id || null, action, entity, String(entityId ?? ''), req.ip || '',
  ]).catch(() => {});
}

module.exports = { COOKIE, SESSION_HOURS, ROLES, login, logout, currentUser, requireAuth, can, audit, setCookie, parseCookies };
