const crypto = require('crypto');

class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const slugify = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
const randomCode = (n) => crypto.randomBytes(n).toString('hex').slice(0, n);

// Escape % and _ so a search for "100%" is treated as plain text
const likeTerm = (s) => '%' + String(s).replace(/[\\%_]/g, (c) => '\\' + c) + '%';

function toInt(value, { min = -Infinity, max = Infinity, field = 'Value' } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) throw new AppError(400, `${field} is not valid.`);
  return n;
}

// Simple in-memory rate limiter (resets when the server restarts)
const buckets = new Map();
function rateLimit(name, max, windowMs) {
  return (req, res, next) => {
    const key = `${name}:${req.ip}`;
    const now = Date.now();
    const b = buckets.get(key);
    if (!b || b.reset < now) { buckets.set(key, { count: 1, reset: now + windowMs }); return next(); }
    if (++b.count > max) return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k); }, 60000).unref();

// Wrap async route handlers so errors reach the error handler
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { AppError, slugify, randomCode, likeTerm, toInt, rateLimit, wrap };
