// Checks the whole server using a temporary database:  npm test
const os = require('os');
const fs = require('fs');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'belle-'));
process.env.DB_PATH = path.join(tmp, 'test.db');
process.env.UPLOAD_DIR = path.join(tmp, 'uploads');
process.env.ANTHROPIC_API_KEY = '';

const app = require('../server');
const { db } = require('../src/db');
const { hashPassword } = require('../src/auth');

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };

(async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  let cookie = '';
  const call = async (method, url, body, { auth = true, csrf = true, form } = {}) => {
    const headers = {};
    if (auth && cookie) headers.cookie = cookie;
    if (csrf) headers['x-requested-with'] = 'fetch';
    let payload;
    if (form) payload = form; else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const r = await fetch(base + url, { method, headers, body: payload });
    const sc = r.headers.get('set-cookie');
    if (sc && sc.includes('belle_session=') && !sc.includes('Max-Age=0')) cookie = sc.split(';')[0];
    let data = null; try { data = await r.json(); } catch (e) { /* not json */ }
    return { status: r.status, data, headers: r.headers };
  };
  const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(40, 1)]);
  const imgForm = (fields, content = PNG, type = 'image/png') => {
    const f = new FormData();
    Object.entries(fields).forEach(([k, v]) => f.append(k, v));
    f.append('images', new Blob([content], { type }), 'pic.png');
    return f;
  };

  // --- public basics
  let r = await call('GET', '/api/settings', undefined, { auth: false });
  ok(r.status === 200 && r.data.store_name === 'Belle Food & Supermarket', 'public settings load');
  r = await call('GET', '/api/categories', undefined, { auth: false });
  ok(r.data.length === 12, '12 starter categories');
  ok((r.headers.get('content-security-policy') || '').includes("script-src 'self'"), 'security headers set');

  // --- admin login & protection
  r = await call('GET', '/api/admin/products', undefined, { auth: false });
  ok(r.status === 401, 'admin API blocked without login');
  db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run('boss', hashPassword('correct-horse-battery'));
  r = await call('POST', '/api/admin/login', { username: 'boss', password: 'wrong' });
  ok(r.status === 401, 'wrong password refused');
  r = await call('POST', '/api/admin/login', { username: 'Boss', password: 'correct-horse-battery' });
  ok(r.status === 200 && cookie.startsWith('belle_session='), 'login works (username not case sensitive)');
  r = await call('POST', '/api/admin/categories', { name: 'Test' }, { csrf: false });
  ok(r.status === 403, 'forged request without header blocked');

  // --- products
  const cats = (await call('GET', '/api/admin/categories')).data;
  const food = cats.find((c) => c.slug === 'foodstuffs');
  r = await call('POST', '/api/admin/products', null, { form: imgForm({ name: 'Local rice 5kg', category_id: food.id, price_kobo: 850000, stock: 10, active: '1', pack_size: '5kg' }) });
  ok(r.status === 201, 'add product with picture');
  const riceId = r.data.id;
  r = await call('POST', '/api/admin/products', null, { form: imgForm({ name: 'Draft item', price_kobo: 1000, stock: 5 }) });
  const draftId = r.data.id;
  r = await call('POST', '/api/admin/products', null, { form: imgForm({ name: 'Fake', price_kobo: 1000 }, Buffer.from('<script>alert(1)</script>'), 'image/png') });
  ok(r.status === 400, 'file that is not a real picture refused');
  r = await call('POST', '/api/admin/products', null, { form: imgForm({ name: 'Bad type', price_kobo: 1000 }, Buffer.from('x'), 'text/html') });
  ok(r.status === 400, 'wrong file type refused');
  r = await call('POST', '/api/admin/products', null, { form: imgForm({ name: 'X', price_kobo: -5 }) });
  ok(r.status === 400, 'negative price refused');

  let list = (await call('GET', '/api/products', undefined, { auth: false })).data;
  ok(list.length === 1 && list[0].name === 'Local rice 5kg', 'draft products are hidden from customers');
  ok(list[0].image_url && list[0].image_url.startsWith('/uploads/'), 'product has picture url');
  const img = await fetch(base + list[0].image_url);
  ok(img.status === 200 && img.headers.get('x-content-type-options') === 'nosniff', 'picture is served safely');

  // --- price + stock
  r = await call('PATCH', `/api/admin/products/${riceId}`, { price_kobo: 900000 });
  ok(r.status === 200, 'price changed');
  ok(db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'price'").get().n === 1, 'price change written to audit log');
  r = await call('POST', `/api/admin/products/${riceId}/stock`, { delta: -50 });
  ok(r.status === 400, 'cannot take stock below zero');
  r = await call('POST', `/api/admin/products/${riceId}/stock`, { delta: 5 });
  ok(r.data.stock === 15, 'stock +5 gives 15');
  r = await call('PATCH', `/api/admin/products/${riceId}`, { compare_at_kobo: 800000 });
  ok(db.prepare('SELECT compare_at_kobo c FROM products WHERE id = ?').get(riceId).c === null, 'old price lower than price is ignored');

  // --- search safety
  r = await call('GET', "/api/products?search=%25' OR 1=1 --", undefined, { auth: false });
  ok(r.status === 200 && r.data.length === 0, 'search is safe against injection');
  r = await call('GET', '/api/products?search=rice', undefined, { auth: false });
  ok(r.data.length === 1, 'search finds rice');

  // --- orders
  const order = (items, extra = {}) => call('POST', '/api/orders', { name: 'Ada Obi', phone: '08031234567', email: 'ada@example.com', fulfilment: 'delivery', address: '12 Market Road, Ikorodu', payment_method: 'cod', items, ...extra }, { auth: false });
  r = await order([{ product_id: riceId, quantity: 99 }]);
  ok(r.status === 409, 'cannot order more than in stock');
  r = await order([{ product_id: draftId, quantity: 1 }]);
  ok(r.status === 409, 'cannot order a hidden product');
  r = await order([{ product_id: riceId, quantity: 2, price_kobo: 1 }]);
  ok(r.status === 201 && r.data.subtotal_kobo === 1800000 && r.data.delivery_fee_kobo === 150000 && r.data.total_kobo === 1950000, 'price comes from server, not browser; delivery fee added');
  const ref = r.data.reference;
  ok(db.prepare('SELECT stock FROM products WHERE id = ?').get(riceId).stock === 13, 'stock reduced by order');
  r = await order([{ product_id: riceId, quantity: 3 }]);
  ok(r.status === 201 && r.data.delivery_fee_kobo === 0 && r.data.total_kobo === 2700000, 'free delivery above the free-delivery amount');
  r = await order([{ product_id: riceId, quantity: 1 }], { fulfilment: 'pickup', address: '' });
  ok(r.status === 201 && r.data.delivery_fee_kobo === 0, 'pickup order has no delivery fee');
  r = await call('PATCH', `/api/admin/products/${riceId}`, { price_kobo: 100000 });
  r = await order([{ product_id: riceId, quantity: 1 }]);
  ok(r.data.delivery_fee_kobo === 150000 && r.data.total_kobo === 250000, 'delivery fee added below free-delivery amount');
  r = await order([], {}); ok(r.status === 400, 'empty cart refused');
  r = await order([{ product_id: riceId, quantity: 1 }], { phone: 'abc' }); ok(r.status === 400, 'bad phone refused');
  r = await order([{ product_id: riceId, quantity: 1 }], { payment_method: 'bitcoin' }); ok(r.status === 400, 'unknown payment method refused');

  // --- tracking
  r = await call('GET', `/api/orders/track?reference=${ref}&contact=0803 123 4567`, undefined, { auth: false });
  ok(r.status === 200 && r.data.items[0].name === 'Local rice 5kg', 'customer can track with phone number');
  r = await call('GET', `/api/orders/track?reference=${ref}&contact=09099999999`, undefined, { auth: false });
  ok(r.status === 404, 'wrong phone cannot see the order');

  // --- order handling
  const orders = (await call('GET', '/api/admin/orders')).data;
  const o1 = orders.find((o) => o.reference === ref);
  r = await call('PATCH', `/api/admin/orders/${o1.id}/status`, { status: 'delivered' });
  ok(r.status === 400, 'cannot skip order steps');
  for (const s of ['confirmed', 'processing', 'out_for_delivery', 'delivered']) {
    r = await call('PATCH', `/api/admin/orders/${o1.id}/status`, { status: s });
    ok(r.status === 200, `order moved to ${s}`);
  }
  const detail = (await call('GET', `/api/admin/orders/${o1.id}`)).data;
  ok(detail.payment_status === 'paid' && detail.events.length === 5, 'cash on delivery marked paid; history kept');
  const o2 = orders.find((o) => o.reference !== ref);
  const before = db.prepare('SELECT stock FROM products WHERE id = ?').get(riceId).stock;
  r = await call('PATCH', `/api/admin/orders/${o2.id}/status`, { status: 'cancelled' });
  ok(r.status === 200 && db.prepare('SELECT stock FROM products WHERE id = ?').get(riceId).stock > before, 'cancelling puts stock back');

  // --- delete rules, categories, settings
  r = await call('DELETE', `/api/admin/products/${riceId}`);
  ok(r.status === 409, 'product with past orders cannot be deleted');
  r = await call('DELETE', `/api/admin/products/${draftId}`);
  ok(r.status === 200, 'unused product can be deleted');
  r = await call('DELETE', `/api/admin/categories/${food.id}`);
  ok(r.status === 409, 'category with products cannot be deleted');
  r = await call('PUT', '/api/admin/settings', { delivery_fee_kobo: 200000, store_name: 'Belle Food & Supermarket', bank_details: 'Bank X 0123456789' });
  ok(r.status === 200 && (await call('GET', '/api/settings', undefined, { auth: false })).data.delivery_fee_kobo === 200000, 'settings saved');
  r = await call('PUT', '/api/admin/settings', { delivery_fee_kobo: -5 });
  ok(r.status === 400, 'bad setting refused');

  // --- AI helper (keyword mode)
  r = await call('POST', '/api/ai/chat', { message: 'I need rice please' }, { auth: false });
  ok(r.status === 200 && r.data.products.length === 1, 'Ask Belle finds products');

  // --- password & logout
  r = await call('POST', '/api/admin/password', { current: 'nope', next: 'brand-new-password' });
  ok(r.status === 400, 'password change needs the current password');
  r = await call('POST', '/api/admin/password', { current: 'correct-horse-battery', next: 'brand-new-password' });
  ok(r.status === 200, 'password changed');
  r = await call('POST', '/api/admin/logout', {});
  const stale = cookie; cookie = stale;
  r = await call('GET', '/api/admin/me');
  ok(r.status === 401, 'logged out');

  srv.close();
  console.log(bad ? `\n${bad} FAILED` : '\nALL SERVER TESTS PASSED');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
