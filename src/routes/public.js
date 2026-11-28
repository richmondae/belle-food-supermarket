// Everything customers can do: browse, order, track an order.
const express = require('express');
const { db, getSettings } = require('../db');
const { AppError, likeTerm, toInt, rateLimit, wrap, randomCode } = require('../util');
const { currentCustomer } = require('../customer-auth');

const router = express.Router();

const IMG = '(SELECT filename FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1)';
const SELECT = `SELECT p.*, c.name AS category_name, c.slug AS category_slug, ${IMG} AS image
                FROM products p LEFT JOIN categories c ON c.id = p.category_id`;

function present(r) {
  return {
    id: r.id, sku: r.sku, name: r.name, slug: r.slug, description: r.description,
    category_id: r.category_id, category_name: r.category_name, category_slug: r.category_slug, brand: r.brand, unit: r.unit, pack_size: r.pack_size,
    price_kobo: r.price_kobo, compare_at_price_kobo: r.compare_at_kobo, is_featured: !!r.featured,
    created_at: r.created_at, image_url: r.image ? `/uploads/${r.image}` : null, image_alt: r.name,
    stock_status: r.stock <= 0 ? 'out_of_stock' : r.stock <= r.low_stock ? 'low_stock' : 'in_stock',
  };
}

router.get('/settings', (req, res) => {
  const s = getSettings();
  res.json({
    store_name: s.store_name, phone: s.phone, email: s.email, address: s.address,
    hero_title: s.hero_title, hero_text: s.hero_text, announcement: s.announcement,
    delivery_fee_kobo: Number(s.delivery_fee_kobo), free_delivery_above_kobo: Number(s.free_delivery_above_kobo),
    pickup_enabled: s.pickup_enabled === '1', cod_enabled: s.cod_enabled === '1',
    transfer_enabled: s.transfer_enabled === '1', bank_details: s.bank_details,
  });
});

router.get('/categories', (req, res) => {
  res.json(db.prepare('SELECT id, name, slug, description FROM categories WHERE active = 1 ORDER BY sort_order, name').all());
});

router.get('/products', (req, res) => {
  const where = ['p.active = 1'];
  const args = [];
  const { search, category, sort, stock, featured, ids } = req.query;
  if (category) { where.push('c.slug = ?'); args.push(String(category)); }
  if (featured === '1') where.push('p.featured = 1');
  if (stock === '1') where.push('p.stock > 0');
  if (search && String(search).trim()) {
    const t = likeTerm(String(search).trim().slice(0, 60));
    where.push("(p.name LIKE ? ESCAPE '\\' OR p.sku LIKE ? ESCAPE '\\' OR p.brand LIKE ? ESCAPE '\\')");
    args.push(t, t, t);
  }
  if (ids) {
    const list = String(ids).split(',').map(Number).filter(Number.isInteger).slice(0, 50);
    if (!list.length) return res.json([]);
    where.push(`p.id IN (${list.map(() => '?').join(',')})`);
    args.push(...list);
  }
  const order = { price_asc: 'p.price_kobo ASC', price_desc: 'p.price_kobo DESC', name: 'p.name COLLATE NOCASE ASC' }[sort] || 'p.id DESC';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 48);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...args, limit, offset);
  res.json(rows.map(present));
});

router.get('/products/:slug', (req, res) => {
  const r = db.prepare(`${SELECT} WHERE p.slug = ? AND p.active = 1`).get(req.params.slug);
  if (!r) throw new AppError(404, 'Product not found.');
  const images = db.prepare('SELECT filename FROM product_images WHERE product_id = ? ORDER BY sort_order, id').all(r.id)
    .map((i) => `/uploads/${i.filename}`);
  res.json({ ...present(r), images });
});

/* ---------- placing an order ---------- */
const NAME_OK = (s) => typeof s === 'string' && s.trim().length >= 2 && s.trim().length <= 80;
const PHONE_OK = (s) => typeof s === 'string' && /^[0-9+\-\s()]{7,20}$/.test(s.trim());
const EMAIL_OK = (s) => !s || (typeof s === 'string' && s.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
const digits = (s) => String(s || '').replace(/\D/g, '');

function newReference() {
  const yy = String(new Date().getFullYear()).slice(2);
  for (let i = 0; i < 10; i++) {
    const ref = `BLL-${yy}-${String(parseInt(randomCode(6), 16) % 100000).padStart(5, '0')}`;
    if (!db.prepare('SELECT 1 FROM orders WHERE reference = ?').get(ref)) return ref;
  }
  throw new AppError(500, 'Could not create an order reference. Please try again.');
}

const placeOrder = db.transaction((b, settings, customerId = null) => {
  // Merge repeated products into one line
  const wanted = new Map();
  for (const it of b.items) {
    const id = toInt(it.product_id, { min: 1, field: 'Product' });
    const qty = toInt(it.quantity, { min: 1, max: 99, field: 'Quantity' });
    wanted.set(id, (wanted.get(id) || 0) + qty);
  }
  let subtotal = 0;
  const lines = [];
  for (const [id, qty] of wanted) {
    const p = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(id);
    if (!p) throw new AppError(409, 'One of the products in your cart is no longer available. Please check your cart.');
    if (p.stock < qty) {
      throw new AppError(409, p.stock <= 0 ? `Sorry, ${p.name} is out of stock.` : `Sorry, only ${p.stock} of ${p.name} left.`);
    }
    const line = p.price_kobo * qty;       // price comes from the database, never from the browser
    subtotal += line;
    lines.push({ p, qty, line });
  }
  const fee = b.fulfilment === 'delivery' && subtotal < Number(settings.free_delivery_above_kobo)
    ? Number(settings.delivery_fee_kobo) : 0;
  const total = subtotal + fee;
  const reference = newReference();

  const info = db.prepare(`INSERT INTO orders (reference, customer_name, phone, email, customer_id, fulfilment, address, notes,
      payment_method, subtotal_kobo, delivery_fee_kobo, total_kobo) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(reference, b.name.trim(), b.phone.trim(), (b.email || '').trim() || null, customerId, b.fulfilment,
      b.fulfilment === 'delivery' ? b.address.trim() : null, (b.notes || '').trim().slice(0, 300) || null,
      b.payment_method, subtotal, fee, total);
  const orderId = info.lastInsertRowid;

  for (const { p, qty, line } of lines) {
    db.prepare(`INSERT INTO order_items (order_id, product_id, name, sku, unit_price_kobo, quantity, line_total_kobo)
                VALUES (?,?,?,?,?,?,?)`).run(orderId, p.id, p.name, p.sku, p.price_kobo, qty, line);
    db.prepare("UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ?").run(qty, p.id);
    db.prepare("INSERT INTO stock_movements (product_id, change, reason, order_id) VALUES (?,?, 'sale', ?)").run(p.id, -qty, orderId);
  }
  db.prepare("INSERT INTO order_events (order_id, status, note) VALUES (?, 'pending', 'Order placed')").run(orderId);
  return { reference, subtotal_kobo: subtotal, delivery_fee_kobo: fee, total_kobo: total };
});

router.post('/orders', rateLimit('order', 20, 3600000), wrap(async (req, res) => {
  const b = req.body || {};
  const s = getSettings();
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 50) throw new AppError(400, 'Your cart is empty.');
  if (!NAME_OK(b.name)) throw new AppError(400, 'Please enter your name.');
  if (!PHONE_OK(b.phone)) throw new AppError(400, 'Please enter a valid phone number.');
  if (!EMAIL_OK(b.email)) throw new AppError(400, 'Please enter a valid email address or leave it empty.');
  if (!['delivery', 'pickup'].includes(b.fulfilment)) throw new AppError(400, 'Choose delivery or pickup.');
  if (b.fulfilment === 'pickup' && s.pickup_enabled !== '1') throw new AppError(400, 'Pickup is not available right now.');
  if (b.fulfilment === 'delivery' && (typeof b.address !== 'string' || b.address.trim().length < 5 || b.address.length > 300)) {
    throw new AppError(400, 'Please enter your delivery address.');
  }
  const allowed = { cod: s.cod_enabled === '1', transfer: s.transfer_enabled === '1' };
  if (!allowed[b.payment_method]) throw new AppError(400, 'Choose an available payment option.');

  const customer = currentCustomer(req);
  const result = placeOrder(b, s, customer?.id || null);
  res.status(201).json({
    ...result, payment_method: b.payment_method, status: 'pending',
    bank_details: b.payment_method === 'transfer' ? s.bank_details : null,
  });
}));

router.get('/orders/track', rateLimit('track', 30, 900000), (req, res) => {
  const ref = String(req.query.reference || '').trim().toUpperCase();
  const contact = String(req.query.contact || '').trim();
  const o = db.prepare('SELECT * FROM orders WHERE reference = ?').get(ref);
  const match = o && contact && (
    (digits(contact).length >= 7 && digits(o.phone).endsWith(digits(contact).slice(-9))) ||
    (o.email && o.email.toLowerCase() === contact.toLowerCase()));
  if (!match) throw new AppError(404, 'We could not find an order with those details.');
  res.json({
    reference: o.reference, status: o.status, payment_status: o.payment_status, payment_method: o.payment_method,
    fulfilment: o.fulfilment, subtotal_kobo: o.subtotal_kobo, delivery_fee_kobo: o.delivery_fee_kobo, total_kobo: o.total_kobo,
    created_at: o.created_at,
    items: db.prepare('SELECT name, unit_price_kobo, quantity, line_total_kobo FROM order_items WHERE order_id = ?').all(o.id),
    events: db.prepare('SELECT status, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(o.id),
  });
});

module.exports = { router, present, SELECT };
