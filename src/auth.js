// Admin login: passwords are hashed (bcrypt); the browser keeps a random session token in a cookie.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { db } = require('./db');
const { AppError } = require('./util');

const COOKIE = 'belle_session';
const SESSION_MINUTES = 60;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

function createSession(res, req, adminId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_MINUTES * 60000;
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at) VALUES (?, ?, ?)').run(sha(token), adminId, expires);
  const secure = process.env.COOKIE_SECURE === '1' || req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MINUTES * 60}${secure}`);
}

function destroySession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function currentAdmin(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) return null;
  return db.prepare(`SELECT a.id, a.username FROM sessions s JOIN admins a ON a.id = s.admin_id
                     WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha(token), Date.now()) || null;
}

function requireAdmin(req, res, next) {
  const admin = currentAdmin(req);
  if (!admin) return next(new AppError(401, 'Please log in.'));
  res.setHeader('Cache-Control', 'no-store');
  // Browsers on other websites cannot add this custom header, which blocks forged requests
  if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'fetch') return next(new AppError(403, 'Blocked request.'));
  req.admin = admin;
  next();
}

const hashPassword = (p) => bcrypt.hashSync(p, 10);
const checkPassword = (p, hash) => bcrypt.compareSync(p, hash);

module.exports = { createSession, destroySession, currentAdmin, requireAdmin, hashPassword, checkPassword };
