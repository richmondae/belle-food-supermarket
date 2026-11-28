// Customer registration, login, logout, and account order history.
const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { AppError, rateLimit, wrap } = require('../util');
const { createCustomerSession, destroyCustomerSession, currentCustomer } = require('../customer-auth');

const router = express.Router();
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_HASH = bcrypt.hashSync(cryptoRandomPassword(), 10);

function cryptoRandomPassword() {
  return require('crypto').randomBytes(32).toString('hex');
}

function requireFetch(req, res, next) {
  if (req.headers['x-requested-with'] !== 'fetch') return next(new AppError(403, 'Blocked request.'));
  next();
}

function customerSummary(customer) {
  return customer ? { id: customer.id, name: customer.name, email: customer.email } : null;
}

router.get('/auth/me', (req, res) => {
  res.json({ customer: customerSummary(currentCustomer(req)) });
});

router.post('/auth/register', requireFetch, rateLimit('customer-register', 5, 3600000), wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (name.length < 2 || name.length > 80) throw new AppError(400, 'Name must be between 2 and 80 characters.');
  if (email.length > 120 || !EMAIL_OK.test(email)) throw new AppError(400, 'Enter a valid email address.');
  if (password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new AppError(400, 'Password must be at least 10 characters and no more than 72 bytes.');
  }
  if (db.prepare('SELECT 1 FROM customers WHERE email = ?').get(email)) {
    throw new AppError(409, 'An account with that email already exists. Try signing in instead.');
  }
  const passwordHash = await bcrypt.hash(password, 10);
  let result;
  try {
    result = db.prepare('INSERT INTO customers (name, email, password_hash) VALUES (?,?,?)').run(name, email, passwordHash);
  } catch (error) {
    if (String(error.code || '').startsWith('SQLITE_CONSTRAINT')) {
      throw new AppError(409, 'An account with that email already exists. Try signing in instead.');
    }
    throw error;
  }
  const customer = { id: result.lastInsertRowid, name, email };
  createCustomerSession(req, res, customer.id);
  res.status(201).json({ customer });
}));

router.post('/auth/login', requireFetch, rateLimit('customer-login', 8, 900000), wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (email.length > 120 || !EMAIL_OK.test(email) || !password || Buffer.byteLength(password, 'utf8') > 72) {
    throw new AppError(400, 'Enter a valid email address and password.');
  }
  const customer = db.prepare('SELECT id, name, email, password_hash FROM customers WHERE email = ?').get(email);
  const matches = await bcrypt.compare(password, customer?.password_hash || DUMMY_HASH);
  if (!customer || !matches) throw new AppError(401, 'Email or password is incorrect.');
  createCustomerSession(req, res, customer.id);
  res.json({ customer: customerSummary(customer) });
}));

router.post('/auth/logout', requireFetch, (req, res) => {
  destroyCustomerSession(req, res);
  res.json({ ok: true });
});

router.get('/account/orders', (req, res) => {
  const customer = currentCustomer(req);
  if (!customer) throw new AppError(401, 'Please sign in to view your account.');
  const orders = db.prepare(`SELECT id, reference, fulfilment, payment_method, payment_status, subtotal_kobo,
      delivery_fee_kobo, total_kobo, status, created_at
    FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 50`).all(customer.id);
  const withItems = orders.map((order) => ({
    ...order,
    items: db.prepare('SELECT name, quantity, unit_price_kobo, line_total_kobo FROM order_items WHERE order_id = ? ORDER BY id').all(order.id),
  }));
  res.json({ orders: withItems });
});

module.exports = { router };
