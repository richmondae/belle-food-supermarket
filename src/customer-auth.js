// Customer sessions use a separate HttpOnly cookie from the staff admin session.
const crypto = require('crypto');
const { db } = require('./db');

const COOKIE = 'belle_customer_session';
const SESSION_DAYS = 7;
const sha = (token) => crypto.createHash('sha256').update(token).digest('hex');

function parseCookies(header = '') {
  const cookies = {};
  header.split(';').forEach((part) => {
    const index = part.indexOf('=');
    if (index > 0) {
      try { cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim()); }
      catch (e) { /* Ignore malformed cookie values. */ }
    }
  });
  return cookies;
}

function createCustomerSession(req, res, customerId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_DAYS * 86400000;
  db.prepare('DELETE FROM customer_sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO customer_sessions (token_hash, customer_id, expires_at) VALUES (?,?,?)')
    .run(sha(token), customerId, expires);
  const secure = process.env.COOKIE_SECURE === '1' || req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}

function destroyCustomerSession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) db.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(sha(token));
  const secure = process.env.COOKIE_SECURE === '1' || req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

function currentCustomer(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) return null;
  const customer = db.prepare(`SELECT c.id, c.name, c.email
    FROM customer_sessions s JOIN customers c ON c.id = s.customer_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha(token), Date.now());
  if (!customer) db.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(sha(token));
  return customer || null;
}

module.exports = { createCustomerSession, destroyCustomerSession, currentCustomer };
