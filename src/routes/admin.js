// Everything the store owner can do. Every route here needs a logged-in admin.
const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { db, getSettings } = require('../db');
const { AppError, slugify, randomCode, likeTerm, toInt, rateLimit, wrap } = require('../util');
const auth = require('../auth');

const router = express.Router();
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ---------- login ---------- */
const DUMMY_HASH = auth.hashPassword('not-a-real-password'); // makes unknown usernames take as long as real ones

router.post('/login', rateLimit('login', 10, 900000), wrap(async (req, res) => {
  const { username, password } = req.body || {};
  const row = db.prepare('SELECT * FROM admins WHERE username = ?').get(String(username || '').trim().toLowerCase());
  const ok = auth.checkPassword(String(password || ''), row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) throw new AppError(401, 'Wrong username or password.');
  auth.createSession(res, req, row.id);
  res.json({ username: row.username });
}));

router.post('/logout', (req, res) => { auth.destroySession(req, res); res.json({ ok: true }); });
router.get('/me', (req, res) => {
  const a = auth.currentAdmin(req);
  if (!a) throw new AppError(401, 'Please log in.');
  res.json({ username: a.username });
});

router.use(auth.requireAdmin);

const audit = (req, action, entity, entityId, detail) =>
  db.prepare('INSERT INTO audit_log (admin_id, action, entity, entity_id, detail) VALUES (?,?,?,?,?)')
    .run(req.admin.id, action, entity, entityId, detail ? JSON.stringify(detail) : null);

/* ---------- helpers ---------- */
const flag = (v) => (v === true || v === 1 || v === '1' || v === 'true' || v === 'on' ? 1 : 0);
const text = (v, max, field, required = false) => {
  const s = String(v ?? '').trim();
  if (required && s.length < 2) throw new AppError(400, `${field} is required.`);
  if (s.length > max) throw new AppError(400, `${field} is too long.`);
  return s;
};

function productFields(b, { partial = false } = {}) {
  const out = {};
  const has = (k) => b[k] !== undefined;
  if (!partial || has('name')) out.name = text(b.name, 120, 'Name', true);
  if (!partial || has('description')) out.description = text(b.description, 2000, 'Description') || null;
  if (!partial || has('brand')) out.brand = text(b.brand, 60, 'Brand') || null;
  if (!partial || has('unit')) out.unit = text(b.unit || 'each', 20, 'Unit') || 'each';
  if (!partial || has('pack_size')) out.pack_size = text(b.pack_size, 40, 'Size') || null;
  if (!partial || has('price_kobo')) out.price_kobo = toInt(b.price_kobo, { min: 0, max: 1e9, field: 'Price' });
  if (!partial || has('compare_at_kobo')) {
    out.compare_at_kobo = b.compare_at_kobo === '' || b.compare_at_kobo == null ? null : toInt(b.compare_at_kobo, { min: 1, max: 1e9, field: 'Old price' });
  }
  if (!partial || has('low_stock')) out.low_stock = toInt(b.low_stock ?? 5, { min: 0, max: 1e6, field: 'Low-stock level' });
  if (!partial || has('active')) out.active = flag(b.active);
  if (!partial || has('featured')) out.featured = flag(b.featured);
  if (!partial || has('category_id')) {
    const c = b.category_id === '' || b.category_id == null ? null : toInt(b.category_id, { min: 1, field: 'Category' });
    if (c && !db.prepare('SELECT 1 FROM categories WHERE id = ?').get(c)) throw new AppError(400, 'That category does not exist.');
    out.category_id = c;
  }
  if (has('sku') && String(b.sku).trim()) out.sku = text(b.sku, 40, 'Product code');
  return out;
}

/* ---------- images ---------- */
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, randomCode(20) + (EXT[file.mimetype] || '')),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: (req, file, cb) => (EXT[file.mimetype] ? cb(null, true) : cb(new AppError(400, 'Only JPG, PNG, WebP or GIF pictures are allowed.'))),
});

function looksLikeImage(file) {
  const fd = fs.openSync(file.path, 'r');
  const b = Buffer.alloc(12);
  fs.readSync(fd, b, 0, 12, 0);
  fs.closeSync(fd);
  return (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || b.slice(0, 4).toString('hex') === '89504e47' ||
    b.slice(0, 4).toString() === 'GIF8' || (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP');
}
const removeFile = (name) => fs.unlink(path.join(UPLOAD_DIR, path.basename(name)), () => {});

function saveImages(productId, files = []) {
  const bad = files.filter((f) => !looksLikeImage(f));
  if (bad.length) { files.forEach((f) => removeFile(f.filename)); throw new AppError(400, 'One of the files is not a real picture.'); }
  let next = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM product_images WHERE product_id = ?').get(productId).n;
  for (const f of files) db.prepare('INSERT INTO product_images (product_id, filename, sort_order) VALUES (?,?,?)').run(productId, f.filename, next++);
}

/* ---------- dashboard ---------- */
router.get('/stats', (req, res) => {
  const one = (sql) => db.prepare(sql).get();
  res.json({
    products: one('SELECT COUNT(*) AS n FROM products').n,
    live_products: one('SELECT COUNT(*) AS n FROM products WHERE active = 1').n,
    out_of_stock: one('SELECT COUNT(*) AS n FROM products WHERE active = 1 AND stock <= 0').n,
    pending_orders: one("SELECT COUNT(*) AS n FROM orders WHERE status = 'pending'").n,
    active_orders: one("SELECT COUNT(*) AS n FROM orders WHERE status NOT IN ('delivered','cancelled')").n,
    orders_today: one("SELECT COUNT(*) AS n FROM orders WHERE date(created_at, '+1 hour') = date('now', '+1 hour')").n,
    revenue_paid_kobo: one("SELECT COALESCE(SUM(total_kobo), 0) AS n FROM orders WHERE payment_status = 'paid' AND status != 'cancelled'").n,
    low_stock: db.prepare('SELECT id, name, stock, low_stock FROM products WHERE active = 1 AND stock <= low_stock ORDER BY stock LIMIT 10').all(),
  });
});

/* ---------- categories ---------- */
router.get('/categories', (req, res) => {
  res.json(db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
                       FROM categories c ORDER BY sort_order, name`).all());
});
router.post('/categories', wrap(async (req, res) => {
  const name = text(req.body.name, 60, 'Category name', true);
  const slug = slugify(name);
  if (db.prepare('SELECT 1 FROM categories WHERE name = ? OR slug = ?').get(name, slug)) throw new AppError(409, 'That category already exists.');
  const max = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM categories').get().n;
  const info = db.prepare('INSERT INTO categories (name, slug, sort_order) VALUES (?,?,?)').run(name, slug, max);
  audit(req, 'create', 'category', info.lastInsertRowid, { name });
  res.status(201).json({ id: info.lastInsertRowid });
}));
router.patch('/categories/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  const c = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!c) throw new AppError(404, 'Category not found.');
  const name = req.body.name !== undefined ? text(req.body.name, 60, 'Category name', true) : c.name;
  const active = req.body.active !== undefined ? flag(req.body.active) : c.active;
  const sort = req.body.sort_order !== undefined ? toInt(req.body.sort_order, { min: 0, max: 9999 }) : c.sort_order;
  if (name !== c.name && db.prepare('SELECT 1 FROM categories WHERE name = ? AND id != ?').get(name, id)) throw new AppError(409, 'That name is already used.');
  db.prepare('UPDATE categories SET name = ?, active = ?, sort_order = ? WHERE id = ?').run(name, active, sort, id);
  audit(req, 'update', 'category', id, { name, active });
  res.json({ ok: true });
}));
router.delete('/categories/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  if (db.prepare('SELECT 1 FROM products WHERE category_id = ?').get(id)) throw new AppError(409, 'This category still has products. Move them first, or hide the category instead.');
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  audit(req, 'delete', 'category', id);
  res.json({ ok: true });
}));

/* ---------- products ---------- */
router.get('/products', (req, res) => {
  const where = [];
  const args = [];
  if (req.query.q && String(req.query.q).trim()) {
    const t = likeTerm(String(req.query.q).trim().slice(0, 60));
    where.push("(p.name LIKE ? ESCAPE '\\' OR p.sku LIKE ? ESCAPE '\\')");
    args.push(t, t);
  }
  res.json(db.prepare(`SELECT p.id, p.sku, p.name, p.price_kobo, p.compare_at_kobo, p.stock, p.low_stock, p.active, p.featured,
      p.category_id, c.name AS category_name,
      (SELECT filename FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image
      FROM products p LEFT JOIN categories c ON c.id = p.category_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.name COLLATE NOCASE LIMIT 500`).all(...args));
});

router.get('/products/:id', wrap(async (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(toInt(req.params.id, { min: 1 }));
  if (!p) throw new AppError(404, 'Product not found.');
  p.images = db.prepare('SELECT id, filename FROM product_images WHERE product_id = ? ORDER BY sort_order, id').all(p.id)
    .map((i) => ({ id: i.id, url: `/uploads/${i.filename}` }));
  res.json(p);
}));

router.post('/products', upload.array('images', 6), wrap(async (req, res) => {
  const files = req.files || [];
  try {
    const f = productFields(req.body);
    const stock = toInt(req.body.stock ?? 0, { min: 0, max: 1e6, field: 'Opening stock' });
    const sku = f.sku || `BL-${randomCode(6).toUpperCase()}`;
    if (db.prepare('SELECT 1 FROM products WHERE sku = ?').get(sku)) throw new AppError(409, 'That product code is already used.');
    const create = db.transaction(() => {
      const info = db.prepare(`INSERT INTO products (sku, name, slug, description, category_id, brand, unit, pack_size, price_kobo,
          compare_at_kobo, stock, low_stock, active, featured) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(sku, f.name, `${slugify(f.name)}-${randomCode(4)}`, f.description, f.category_id, f.brand, f.unit, f.pack_size,
          f.price_kobo, f.compare_at_kobo, stock, f.low_stock, f.active, f.featured);
      const id = info.lastInsertRowid;
      if (stock > 0) db.prepare("INSERT INTO stock_movements (product_id, change, reason, note, admin_id) VALUES (?,?, 'restock', 'Opening stock', ?)").run(id, stock, req.admin.id);
      saveImages(id, files);
      audit(req, 'create', 'product', id, { name: f.name, price_kobo: f.price_kobo });
      return id;
    });
    res.status(201).json({ id: create() });
  } catch (e) { files.forEach((x) => removeFile(x.filename)); throw e; }
}));

router.patch('/products/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  const old = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!old) throw new AppError(404, 'Product not found.');
  const f = productFields(req.body || {}, { partial: true });
  if (f.sku && db.prepare('SELECT 1 FROM products WHERE sku = ? AND id != ?').get(f.sku, id)) throw new AppError(409, 'That product code is already used.');
  const finalPrice = f.price_kobo ?? old.price_kobo;
  const finalCompare = f.compare_at_kobo !== undefined ? f.compare_at_kobo : old.compare_at_kobo;
  if (finalCompare != null && finalCompare <= finalPrice) f.compare_at_kobo = null; // an "old price" must be higher than the price
  const keys = Object.keys(f);
  if (!keys.length) return res.json({ ok: true });
  db.prepare(`UPDATE products SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => f[k]), id);
  if (f.price_kobo !== undefined && f.price_kobo !== old.price_kobo) audit(req, 'price', 'product', id, { from: old.price_kobo, to: f.price_kobo });
  if (f.active !== undefined && f.active !== old.active) audit(req, f.active ? 'show' : 'hide', 'product', id);
  res.json({ ok: true });
}));

router.post('/products/:id/stock', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  const delta = toInt(req.body.delta, { min: -1e6, max: 1e6, field: 'Stock change' });
  if (delta === 0) throw new AppError(400, 'Enter a number such as 10 or -2.');
  const reason = ['restock', 'correction', 'damaged', 'expired'].includes(req.body.reason) ? req.body.reason : (delta > 0 ? 'restock' : 'correction');
  const change = db.transaction(() => {
    const p = db.prepare('SELECT stock FROM products WHERE id = ?').get(id);
    if (!p) throw new AppError(404, 'Product not found.');
    if (p.stock + delta < 0) throw new AppError(400, `You only have ${p.stock} in stock.`);
    db.prepare("UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?").run(delta, id);
    db.prepare('INSERT INTO stock_movements (product_id, change, reason, note, admin_id) VALUES (?,?,?,?,?)')
      .run(id, delta, reason, text(req.body.note, 200, 'Note') || null, req.admin.id);
    return p.stock + delta;
  });
  res.json({ stock: change() });
}));

router.post('/products/:id/images', upload.array('images', 6), wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  const files = req.files || [];
  if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(id)) { files.forEach((x) => removeFile(x.filename)); throw new AppError(404, 'Product not found.'); }
  if (!files.length) throw new AppError(400, 'Choose at least one picture.');
  saveImages(id, files);
  res.status(201).json({ ok: true });
}));

router.delete('/products/:id/images/:imageId', wrap(async (req, res) => {
  const img = db.prepare('SELECT * FROM product_images WHERE id = ? AND product_id = ?')
    .get(toInt(req.params.imageId, { min: 1 }), toInt(req.params.id, { min: 1 }));
  if (!img) throw new AppError(404, 'Picture not found.');
  db.prepare('DELETE FROM product_images WHERE id = ?').run(img.id);
  removeFile(img.filename);
  res.json({ ok: true });
}));

router.delete('/products/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  if (db.prepare('SELECT 1 FROM order_items WHERE product_id = ?').get(id)) {
    throw new AppError(409, 'This product is in past orders, so it cannot be deleted. Switch it to Draft to hide it instead.');
  }
  const imgs = db.prepare('SELECT filename FROM product_images WHERE product_id = ?').all(id);
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  imgs.forEach((i) => removeFile(i.filename));
  audit(req, 'delete', 'product', id);
  res.json({ ok: true });
}));

/* ---------- orders ---------- */
const NEXT = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['out_for_delivery', 'ready_for_pickup', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  ready_for_pickup: ['delivered', 'cancelled'],
  delivered: [], cancelled: [],
};

router.get('/orders', (req, res) => {
  const where = [];
  const args = [];
  if (req.query.status) { where.push('status = ?'); args.push(String(req.query.status)); }
  if (req.query.q && String(req.query.q).trim()) {
    const t = likeTerm(String(req.query.q).trim().slice(0, 60));
    where.push("(reference LIKE ? ESCAPE '\\' OR customer_name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\')");
    args.push(t, t, t);
  }
  res.json(db.prepare(`SELECT id, reference, customer_name, phone, fulfilment, payment_method, payment_status, total_kobo, status, created_at
      FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 200`).all(...args));
});

router.get('/orders/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!o) throw new AppError(404, 'Order not found.');
  o.items = db.prepare('SELECT name, sku, unit_price_kobo, quantity, line_total_kobo FROM order_items WHERE order_id = ?').all(id);
  o.events = db.prepare('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(id);
  o.next = (NEXT[o.status] || []).filter((s) => !(s === 'out_for_delivery' && o.fulfilment !== 'delivery') && !(s === 'ready_for_pickup' && o.fulfilment !== 'pickup'));
  res.json(o);
}));

router.patch('/orders/:id/status', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  const status = String(req.body.status || '');
  const note = text(req.body.note, 200, 'Note') || null;
  const move = db.transaction(() => {
    const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!o) throw new AppError(404, 'Order not found.');
    if (!(NEXT[o.status] || []).includes(status)) throw new AppError(400, `An order that is "${o.status}" cannot move to "${status}".`);
    if (status === 'out_for_delivery' && o.fulfilment !== 'delivery') throw new AppError(400, 'This is a pickup order.');
    if (status === 'ready_for_pickup' && o.fulfilment !== 'pickup') throw new AppError(400, 'This is a delivery order.');
    if (status === 'cancelled') { // put the stock back on the shelf
      for (const it of db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ? AND product_id IS NOT NULL').all(id)) {
        db.prepare("UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?").run(it.quantity, it.product_id);
        db.prepare("INSERT INTO stock_movements (product_id, change, reason, order_id, admin_id) VALUES (?,?, 'cancel_restock', ?, ?)").run(it.product_id, it.quantity, id, req.admin.id);
      }
    }
    const paid = status === 'delivered' && o.payment_method === 'cod' ? 'paid' : o.payment_status; // cash collected on delivery
    db.prepare("UPDATE orders SET status = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?").run(status, paid, id);
    db.prepare('INSERT INTO order_events (order_id, status, note) VALUES (?,?,?)').run(id, status, note);
  });
  move();
  audit(req, 'status', 'order', id, { status });
  res.json({ ok: true });
}));

router.patch('/orders/:id/payment', wrap(async (req, res) => {
  const id = toInt(req.params.id, { min: 1 });
  const paid = flag(req.body.paid) ? 'paid' : 'unpaid';
  const info = db.prepare("UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?").run(paid, id);
  if (!info.changes) throw new AppError(404, 'Order not found.');
  audit(req, 'payment', 'order', id, { paid });
  res.json({ ok: true });
}));

/* ---------- store settings & account ---------- */
const SETTING_RULES = {
  store_name: (v) => text(v, 80, 'Store name', true), phone: (v) => text(v, 30, 'Phone'), email: (v) => text(v, 120, 'Email'),
  address: (v) => text(v, 200, 'Address'), hero_title: (v) => text(v, 100, 'Homepage title'), hero_text: (v) => text(v, 250, 'Homepage text'),
  announcement: (v) => text(v, 200, 'Announcement'), bank_details: (v) => text(v, 400, 'Bank details'),
  delivery_fee_kobo: (v) => String(toInt(v, { min: 0, max: 1e8, field: 'Delivery fee' })),
  free_delivery_above_kobo: (v) => String(toInt(v, { min: 0, max: 1e9, field: 'Free delivery amount' })),
  pickup_enabled: (v) => String(flag(v)), cod_enabled: (v) => String(flag(v)), transfer_enabled: (v) => String(flag(v)),
};
router.get('/settings', (req, res) => res.json(getSettings()));
router.put('/settings', wrap(async (req, res) => {
  const set = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const cleaned = {};
  for (const [k, rule] of Object.entries(SETTING_RULES)) if (req.body[k] !== undefined) cleaned[k] = rule(req.body[k]);
  db.transaction(() => Object.entries(cleaned).forEach(([k, v]) => set.run(k, v)))();
  audit(req, 'settings', 'settings', null, Object.keys(cleaned));
  res.json({ ok: true });
}));

router.post('/password', wrap(async (req, res) => {
  const row = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.admin.id);
  if (!auth.checkPassword(String(req.body.current || ''), row.password_hash)) throw new AppError(400, 'Your current password is not correct.');
  const next = String(req.body.next || '');
  if (next.length < 10) throw new AppError(400, 'Choose a new password with at least 10 characters.');
  db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(auth.hashPassword(next), row.id);
  db.prepare('DELETE FROM sessions WHERE admin_id = ?').run(row.id);
  auth.destroySession(req, res);
  res.json({ ok: true });
}));

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) return next(new AppError(400, err.code === 'LIMIT_FILE_SIZE' ? 'Each picture must be under 5 MB.' : 'Upload problem: ' + err.message));
  next(err);
});

module.exports = { router, UPLOAD_DIR };
