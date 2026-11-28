/* Store admin: dashboard, prices and stock, products, categories, orders, settings, account. */
boot(async () => {
  if (STATIC_PREVIEW) {
    $('#app').innerHTML = `<div class="card panel"><h1>Admin tools are preview-only</h1><p>This shared storefront is a static preview. Staff login, product editing, stock and order management require the full Node.js store server.</p><p>For a local full version, start it with <code>npm start</code> and open <code>http://localhost:3000/admin</code>.</p><a class="btn" href="${pageLink('index')}">Back to the shop</a></div>`;
    return;
  }
  try {
    const staff = await api('/api/admin/me');
    showAdmin(staff.username);
  } catch (e) {
    if (e.status === 401) showLogin(); else throw e;
  }
});

const body = () => $('#adminBody');
const bad = (e) => toast(e.message || 'Something went wrong');

/* ============ LOGIN ============ */
function showLogin() {
  $('#app').innerHTML = `
    <form class="card form narrow" id="loginForm">
      <h1>Staff login</h1>
      <label>Username<input id="lUser" required autocomplete="username"></label>
      <label>Password<input id="lPass" type="password" required autocomplete="current-password"></label>
      <p class="notice-inline bad" id="lErr" role="alert" hidden></p>
      <button class="btn full">Log in</button>
      <p class="muted small">No login yet? Run <code>npm run create-admin</code> on the computer that runs the shop.</p>
    </form>`;
  bindPasswordVisibility($('#loginForm'));
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const staff = await api('/api/admin/login', { method: 'POST', body: { username: $('#lUser').value, password: $('#lPass').value } });
      showAdmin(staff.username);
    } catch (ex) { $('#lErr').textContent = ex.message; $('#lErr').hidden = false; }
  });
}

/* ============ FRAME ============ */
const TABS = [['dashboard', 'Dashboard'], ['products', 'Prices and stock'], ['form', 'Add product'], ['categories', 'Categories'], ['orders', 'Orders'], ['settings', 'Store settings'], ['account', 'Account']];
const VIEWS = { dashboard: viewDashboard, products: viewProducts, form: () => viewProductForm(), categories: viewCategories, orders: viewOrders, settings: viewSettings, account: viewAccount };

function showAdmin(username) {
  clearInterval(adminSessionTimer);
  $('#app').innerHTML = `
    <div class="row"><div><h1>Store admin</h1><p class="muted small">Signed in as <b>${esc(username)}</b>. Admin sessions expire after one hour.</p></div><button class="btn ghost" id="logoutBtn">Log out</button></div>
    <div class="chips" id="tabs">${TABS.map(([k, label]) => `<button class="chip" data-tab="${k}">${label}</button>`).join('')}</div>
    <div id="adminBody"></div>`;
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
  $('#logoutBtn').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST', body: {} }); showLogin(); toast('You have signed out of the admin account.'); });
  adminSessionTimer = setInterval(checkAdminSession, 60000);
  go('dashboard');
}

let adminSessionTimer;
let adminSessionCheckPending = false;
async function checkAdminSession() {
  if (document.hidden || adminSessionCheckPending || !$('#logoutBtn')) return;
  adminSessionCheckPending = true;
  try { await api('/api/admin/me'); }
  catch (e) {
    if (e.status === 401) {
      clearInterval(adminSessionTimer);
      showLogin();
      toast('Your admin session expired. Please sign in again.');
    }
  } finally { adminSessionCheckPending = false; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkAdminSession(); });

async function go(tab) {
  $$('#tabs .chip').forEach((c) => c.classList.toggle('on', c.dataset.tab === tab));
  body().innerHTML = '<p class="muted">Loading…</p>';
  try { await VIEWS[tab](); } catch (e) {
    if (e.status === 401) { showLogin(); return; }
    body().innerHTML = `<p class="error">${esc(e.message)}</p>`;
  }
}

/* ============ DASHBOARD ============ */
async function viewDashboard() {
  const s = await api('/api/admin/stats');
  body().innerHTML = `
    <div class="stats">
      <div class="card stat"><b>${s.pending_orders}</b>New orders to confirm</div>
      <div class="card stat"><b>${s.active_orders}</b>Orders in progress</div>
      <div class="card stat"><b>${s.orders_today}</b>Orders today</div>
      <div class="card stat"><b>${formatNaira(s.revenue_paid_kobo)}</b>Money received (paid orders)</div>
      <div class="card stat"><b>${s.live_products}</b>Products in the shop</div>
      <div class="card stat"><b>${s.out_of_stock}</b>Out of stock</div>
    </div>
    <h2>Running low</h2>
    ${s.low_stock.length ? `<div class="table-wrap"><table><thead><tr><th>Product</th><th>In stock</th></tr></thead><tbody>
      ${s.low_stock.map((p) => `<tr><td>${esc(p.name)}</td><td><span class="badge ${p.stock <= 0 ? 'out_of_stock' : 'low_stock'}">${p.stock}</span></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">Nothing is running low.</p>'}`;
}

/* ============ PRICES AND STOCK ============ */
let productFilter = '';
async function viewProducts() {
  body().innerHTML = `
    <p class="muted">Click a price, type the new amount in naira and press Enter. It saves straight away.</p>
    <div class="actions"><input class="filter" id="pFilter" placeholder="Find a product…" aria-label="Find a product" value="${esc(productFilter)}">
      <button class="btn" id="pAdd">+ Add product</button></div>
    <div id="pTable"><p class="muted">Loading…</p></div>
    <div id="pEdit"></div>`;
  $('#pAdd').addEventListener('click', () => go('form'));
  let timer;
  $('#pFilter').addEventListener('input', (e) => { productFilter = e.target.value; clearTimeout(timer); timer = setTimeout(drawProducts, 250); });
  $('#pTable').addEventListener('change', onProductChange);
  $('#pTable').addEventListener('click', onProductClick);
  await drawProducts();
}

async function drawProducts() {
  const rows = await api(`/api/admin/products?q=${encodeURIComponent(productFilter)}`);
  $('#pTable').innerHTML = rows.length ? `
    <div class="table-wrap"><table>
      <thead><tr><th></th><th>Product</th><th>Price (₦)</th><th>In stock</th><th>Add / remove stock</th><th>In shop</th><th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td>${r.image ? `<img class="thumb-sm" src="/uploads/${esc(r.image)}" alt="">` : '<span class="thumb-sm">🛒</span>'}</td>
        <td><b>${esc(r.name)}</b><div class="muted small">${esc(r.sku)} · ${esc(r.category_name || 'No category')}</div></td>
        <td><input class="price-input" data-kind="price" data-id="${r.id}" inputmode="decimal" value="${r.price_kobo / 100}" aria-label="Price for ${esc(r.name)}"></td>
        <td><span class="badge ${r.stock <= 0 ? 'out_of_stock' : r.stock <= r.low_stock ? 'low_stock' : 'in_stock'}">${r.stock}</span></td>
        <td><input class="stock-input" data-kind="stock" data-id="${r.id}" placeholder="+10 or -2" inputmode="numeric" aria-label="Change stock for ${esc(r.name)}"></td>
        <td><label class="switch"><input type="checkbox" data-kind="live" data-id="${r.id}" ${r.active ? 'checked' : ''}><span>${r.active ? 'Live' : 'Draft'}</span></label></td>
        <td class="actions"><button class="btn ghost small" data-edit="${r.id}">Edit</button><button class="btn danger small" data-del="${r.id}" data-name="${esc(r.name)}">Delete</button></td>
      </tr>`).join('')}</tbody></table></div>`
    : '<div class="empty"><p>No products yet. Click “Add product” to create your first one.</p></div>';
}

async function onProductChange(e) {
  const el = e.target;
  const id = el.dataset.id;
  if (!el.dataset.kind) return;
  try {
    if (el.dataset.kind === 'price') {
      const kobo = nairaToKobo(el.value);
      if (kobo === null) { toast('Please enter a valid price.'); return drawProducts(); }
      const old = Number(el.defaultValue) * 100;
      // Safety net against typos such as 150 instead of 1,500
      if (old > 0 && Math.abs(kobo - old) / old > 0.5 && !confirm(`Change this price from ${formatNaira(old)} to ${formatNaira(kobo)}?`)) return drawProducts();
      await api(`/api/admin/products/${id}`, { method: 'PATCH', body: { price_kobo: kobo } });
      toast(`Saved: ${formatNaira(kobo)}`);
    } else if (el.dataset.kind === 'stock') {
      const delta = Number(el.value);
      if (!el.value.trim() || !Number.isInteger(delta) || delta === 0) return;
      const r = await api(`/api/admin/products/${id}/stock`, { method: 'POST', body: { delta } });
      toast(`Stock is now ${r.stock}`);
    } else if (el.dataset.kind === 'live') {
      await api(`/api/admin/products/${id}`, { method: 'PATCH', body: { active: el.checked ? 1 : 0 } });
      toast(el.checked ? 'Now live in the shop' : 'Hidden from the shop (draft)');
    }
  } catch (err) { bad(err); }
  await drawProducts();
}

async function onProductClick(e) {
  const edit = e.target.closest('[data-edit]');
  const del = e.target.closest('[data-del]');
  if (edit) { await viewProductForm(edit.dataset.edit); }
  if (del && confirm(`Delete “${del.dataset.name}” for good? (To just hide it, switch it to Draft instead.)`)) {
    try { await api(`/api/admin/products/${del.dataset.del}`, { method: 'DELETE' }); toast('Deleted'); await drawProducts(); } catch (err) { bad(err); }
  }
}

/* ============ ADD / EDIT PRODUCT ============ */
async function viewProductForm(id) {
  const [cats, p] = await Promise.all([api('/api/admin/categories'), id ? api(`/api/admin/products/${id}`) : null]);
  const target = id && $('#pEdit') ? $('#pEdit') : body();
  if (id) $$('#tabs .chip').forEach((c) => c.classList.remove('on'));
  const v = (x, d = '') => esc(p && p[x] != null ? p[x] : d);
  target.innerHTML = `
    <form class="card form" id="pForm" style="margin-top:1rem">
      <h2 style="margin-top:0">${p ? `Edit: ${esc(p.name)}` : 'Add a product'}</h2>
      <label>Name<input id="fName" required maxlength="120" value="${v('name')}" placeholder="e.g. Local rice 5kg"></label>
      <div class="two">
        <label>Category<select id="fCat"><option value="">No category</option>${cats.map((c) => `<option value="${c.id}" ${p && p.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label>Price (₦)<input id="fPrice" required inputmode="decimal" value="${p ? p.price_kobo / 100 : ''}" placeholder="1500"></label>
      </div>
      <div class="two">
        <label>Old price (₦, optional, shows as an offer)<input id="fCompare" inputmode="decimal" value="${p && p.compare_at_kobo ? p.compare_at_kobo / 100 : ''}"></label>
        <label>${p ? 'Stock (change it on the stock list)' : 'Opening stock'}<input id="fStock" inputmode="numeric" value="${p ? p.stock : 0}" ${p ? 'disabled' : ''}></label>
      </div>
      <div class="two">
        <label>Unit<input id="fUnit" value="${v('unit', 'each')}" placeholder="each, kg, pack"></label>
        <label>Size or weight (optional)<input id="fPack" value="${v('pack_size')}" placeholder="5kg"></label>
      </div>
      <div class="two">
        <label>Brand (optional)<input id="fBrand" value="${v('brand')}"></label>
        <label>Low-stock warning at<input id="fLow" inputmode="numeric" value="${v('low_stock', 5)}"></label>
      </div>
      <label>Description (optional)<textarea id="fDesc" rows="3" maxlength="2000">${v('description')}</textarea></label>
      <label>Product code (optional, made automatically if empty)<input id="fSku" value="${v('sku')}"></label>
      ${p ? `<div><b>Pictures</b><div class="img-edit" id="imgList">${p.images.map((i) => `<figure><img src="${esc(i.url)}" alt=""><button type="button" class="btn danger small" data-rmimg="${i.id}" aria-label="Remove picture">✕</button></figure>`).join('') || '<span class="muted">No pictures yet.</span>'}</div></div>` : ''}
      <label>${p ? 'Add pictures' : 'Pictures'} (optional, JPG, PNG or WebP, up to 5 MB each)<input id="fFiles" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple></label>
      <label class="check"><input type="checkbox" id="fActive" ${!p || p.active ? 'checked' : ''}> Show in the shop</label>
      <label class="check"><input type="checkbox" id="fFeatured" ${p && p.featured ? 'checked' : ''}> Feature on the homepage</label>
      <p class="notice-inline bad" id="fErr" role="alert" hidden></p>
      <div class="actions"><button class="btn big" id="fSave">${p ? 'Save changes' : 'Add product'}</button>
        ${p ? '<button type="button" class="btn ghost" id="fCancel">Close</button>' : ''}</div>
    </form>`;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (p) {
    $('#fCancel').addEventListener('click', () => { target.innerHTML = ''; });
    $('#imgList').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-rmimg]');
      if (!b || !confirm('Remove this picture?')) return;
      try { await api(`/api/admin/products/${p.id}/images/${b.dataset.rmimg}`, { method: 'DELETE' }); await viewProductForm(p.id); await drawProducts(); } catch (err) { bad(err); }
    });
  }
  $('#pForm').addEventListener('submit', (e) => { e.preventDefault(); saveProduct(p); });
}

async function saveProduct(p) {
  const err = $('#fErr');
  err.hidden = true;
  const price = nairaToKobo($('#fPrice').value);
  const compare = $('#fCompare').value.trim() ? nairaToKobo($('#fCompare').value) : null;
  if (price === null || (compare === null && $('#fCompare').value.trim())) { err.textContent = 'Please enter valid prices in naira.'; err.hidden = false; return; }
  const fields = {
    name: $('#fName').value, category_id: $('#fCat').value, price_kobo: price, compare_at_kobo: compare ?? '',
    unit: $('#fUnit').value, pack_size: $('#fPack').value, brand: $('#fBrand').value, low_stock: $('#fLow').value || '5',
    description: $('#fDesc').value, sku: $('#fSku').value, active: $('#fActive').checked ? 1 : 0, featured: $('#fFeatured').checked ? 1 : 0,
  };
  const files = Array.from($('#fFiles').files);
  $('#fSave').disabled = true;
  try {
    if (p) {
      await api(`/api/admin/products/${p.id}`, { method: 'PATCH', body: fields });
      if (files.length) { const f = new FormData(); files.forEach((x) => f.append('images', x)); await api(`/api/admin/products/${p.id}/images`, { method: 'POST', form: f }); }
      toast('Saved');
      await viewProductForm(p.id);
      await drawProducts();
    } else {
      const f = new FormData();
      Object.entries(fields).forEach(([k, v]) => f.append(k, v));
      f.append('stock', $('#fStock').value || '0');
      files.forEach((x) => f.append('images', x));
      await api('/api/admin/products', { method: 'POST', form: f });
      toast(`Added “${fields.name.trim()}”`);
      go('products');
    }
  } catch (ex) { err.textContent = ex.message; err.hidden = false; $('#fSave').disabled = false; }
}

/* ============ CATEGORIES ============ */
async function viewCategories() {
  const cats = await api('/api/admin/categories');
  body().innerHTML = `
    <form class="actions" id="catAdd"><input id="catName" placeholder="New category name" maxlength="60" required style="max-width:280px"><button class="btn">Add category</button></form>
    <div class="table-wrap" id="catTable"><table><thead><tr><th>Name</th><th>Products</th><th>Shown in shop</th><th></th></tr></thead><tbody>
      ${cats.map((c) => `<tr>
        <td><input data-cat="${c.id}" data-kind="name" value="${esc(c.name)}" maxlength="60" aria-label="Category name"></td>
        <td>${c.product_count}</td>
        <td><label class="switch"><input type="checkbox" data-cat="${c.id}" data-kind="active" ${c.active ? 'checked' : ''}><span>${c.active ? 'Yes' : 'Hidden'}</span></label></td>
        <td><button class="btn danger small" data-delcat="${c.id}">Delete</button></td></tr>`).join('')}</tbody></table></div>`;
  $('#catAdd').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/api/admin/categories', { method: 'POST', body: { name: $('#catName').value } }); toast('Category added'); viewCategories(); } catch (err) { bad(err); }
  });
  $('#catTable').addEventListener('change', async (e) => {
    const el = e.target;
    if (!el.dataset.cat) return;
    try {
      await api(`/api/admin/categories/${el.dataset.cat}`, { method: 'PATCH', body: { [el.dataset.kind]: el.dataset.kind === 'active' ? (el.checked ? 1 : 0) : el.value } });
      toast('Saved'); if (el.dataset.kind === 'active') viewCategories();
    } catch (err) { bad(err); viewCategories(); }
  });
  $('#catTable').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-delcat]');
    if (!b || !confirm('Delete this category?')) return;
    try { await api(`/api/admin/categories/${b.dataset.delcat}`, { method: 'DELETE' }); viewCategories(); } catch (err) { bad(err); }
  });
}

/* ============ ORDERS ============ */
let orderFilter = { status: '', q: '' };
async function viewOrders() {
  body().innerHTML = `
    <div class="actions">
      <select id="oStatus" style="width:auto" aria-label="Filter by status"><option value="">All orders</option>${Object.entries(STATUS_LABEL).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>
      <input class="filter" id="oSearch" placeholder="Order number, name or phone…" style="margin:0">
    </div>
    <div id="oTable"></div><div id="oDetail"></div>`;
  $('#oStatus').value = orderFilter.status;
  $('#oSearch').value = orderFilter.q;
  let timer;
  $('#oStatus').addEventListener('change', (e) => { orderFilter.status = e.target.value; drawOrders(); });
  $('#oSearch').addEventListener('input', (e) => { orderFilter.q = e.target.value; clearTimeout(timer); timer = setTimeout(drawOrders, 250); });
  $('#oTable').addEventListener('click', (e) => { const r = e.target.closest('[data-order]'); if (r) openOrder(r.dataset.order); });
  await drawOrders();
}

async function drawOrders() {
  const rows = await api(`/api/admin/orders?status=${encodeURIComponent(orderFilter.status)}&q=${encodeURIComponent(orderFilter.q)}`);
  $('#oTable').innerHTML = rows.length ? `<div class="table-wrap"><table>
    <thead><tr><th>Order</th><th>Customer</th><th>When</th><th>Total</th><th>Payment</th><th>Status</th><th></th></tr></thead>
    <tbody>${rows.map((o) => `<tr>
      <td><b>${esc(o.reference)}</b><div class="muted small">${o.fulfilment === 'delivery' ? 'Delivery' : 'Pickup'}</div></td>
      <td>${esc(o.customer_name)}<div class="muted small">${esc(o.phone)}</div></td>
      <td class="small">${esc(dateTime(o.created_at))}</td><td>${formatNaira(o.total_kobo)}</td>
      <td><span class="badge ${esc(o.payment_status)}">${o.payment_status === 'paid' ? 'Paid' : 'Not paid'}</span></td>
      <td><span class="badge ${esc(o.status)}">${esc(STATUS_LABEL[o.status] || o.status)}</span></td>
      <td><button class="btn ghost small" data-order="${o.id}">Open</button></td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty"><p>No orders found.</p></div>';
}

async function openOrder(id) {
  const o = await api(`/api/admin/orders/${id}`);
  const box = $('#oDetail');
  box.innerHTML = `
    <div class="card panel" id="oPanel">
      <div class="row"><h2 style="margin:0">${esc(o.reference)}</h2><span class="badge ${esc(o.status)}">${esc(STATUS_LABEL[o.status] || o.status)}</span></div>
      <p><b>${esc(o.customer_name)}</b> · <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>${o.email ? ` · ${esc(o.email)}` : ''}<br>
        ${o.fulfilment === 'delivery' ? `Deliver to: ${esc(o.address)}` : 'Customer will pick up in the store'}
        ${o.notes ? `<br>Note: ${esc(o.notes)}` : ''}</p>
      ${o.items.map((i) => `<div class="sum-line"><span>${i.quantity} × ${esc(i.name)} <span class="muted small">(${formatNaira(i.unit_price_kobo)})</span></span><b>${formatNaira(i.line_total_kobo)}</b></div>`).join('')}
      <div class="sum-line"><span>Delivery</span><b>${o.delivery_fee_kobo ? formatNaira(o.delivery_fee_kobo) : 'Free'}</b></div>
      <div class="sum-line sum-total"><span>Total (${o.payment_method === 'cod' ? 'pay on delivery' : 'bank transfer'})</span><span>${formatNaira(o.total_kobo)}</span></div>
      <div class="actions" style="margin-top:1rem">
        ${o.next.map((s) => `<button class="btn ${s === 'cancelled' ? 'danger' : ''}" data-status="${s}">${s === 'cancelled' ? 'Cancel order' : `Mark: ${esc(STATUS_LABEL[s])}`}</button>`).join('')}
        <label class="switch"><input type="checkbox" id="paidChk" ${o.payment_status === 'paid' ? 'checked' : ''}><span>Payment received</span></label>
        <button class="btn ghost" onclick="window.print()">Print</button>
        <button class="btn ghost" id="oClose">Close</button>
      </div>
      <h3>History</h3>
      <ul class="timeline">${o.events.map((ev) => `<li><b>${esc(STATUS_LABEL[ev.status] || ev.status)}</b>${ev.note ? ` · ${esc(ev.note)}` : ''}<br><span class="muted small">${esc(dateTime(ev.created_at))}</span></li>`).join('')}</ul>
    </div>`;
  $('#oPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#oClose').addEventListener('click', () => { box.innerHTML = ''; });
  $('#paidChk').addEventListener('change', async (e) => {
    try { await api(`/api/admin/orders/${id}/payment`, { method: 'PATCH', body: { paid: e.target.checked ? 1 : 0 } }); toast('Saved'); await drawOrders(); } catch (err) { bad(err); }
  });
  $$('[data-status]', box).forEach((b) => b.addEventListener('click', async () => {
    const s = b.dataset.status;
    if (s === 'cancelled' && !confirm('Cancel this order? The items go back into stock.')) return;
    try { await api(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: { status: s } }); toast('Order updated'); await openOrder(id); await drawOrders(); } catch (err) { bad(err); }
  }));
}

/* ============ STORE SETTINGS ============ */
async function viewSettings() {
  const s = await api('/api/admin/settings');
  const k = (key) => esc(s[key] ?? '');
  body().innerHTML = `
    <form class="card form" id="setForm">
      <label>Store name<input id="sName" value="${k('store_name')}" maxlength="80" required></label>
      <div class="two"><label>Phone<input id="sPhone" value="${k('phone')}" maxlength="30"></label><label>Email<input id="sEmail" value="${k('email')}" maxlength="120"></label></div>
      <label>Store address<input id="sAddr" value="${k('address')}" maxlength="200"></label>
      <label>Homepage title<input id="sHero" value="${k('hero_title')}" maxlength="100"></label>
      <label>Homepage text<input id="sHeroText" value="${k('hero_text')}" maxlength="250"></label>
      <label>Announcement bar (leave empty to hide)<input id="sAnn" value="${k('announcement')}" maxlength="200" placeholder="e.g. Free delivery this weekend!"></label>
      <div class="two">
        <label>Delivery fee (₦)<input id="sFee" inputmode="decimal" value="${Number(s.delivery_fee_kobo) / 100}"></label>
        <label>Free delivery above (₦)<input id="sFree" inputmode="decimal" value="${Number(s.free_delivery_above_kobo) / 100}"></label>
      </div>
      <label class="check"><input type="checkbox" id="sPick" ${s.pickup_enabled === '1' ? 'checked' : ''}> Allow store pickup</label>
      <label class="check"><input type="checkbox" id="sCod" ${s.cod_enabled === '1' ? 'checked' : ''}> Allow pay on delivery</label>
      <label class="check"><input type="checkbox" id="sTr" ${s.transfer_enabled === '1' ? 'checked' : ''}> Allow bank transfer</label>
      <label>Bank details shown to customers who pay by transfer<textarea id="sBank" rows="3" maxlength="400" placeholder="Bank name, account number, account name">${k('bank_details')}</textarea></label>
      <p class="notice-inline bad" id="sErr" hidden></p>
      <button class="btn big">Save settings</button>
    </form>`;
  $('#setForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fee = nairaToKobo($('#sFee').value), free = nairaToKobo($('#sFree').value);
    if (fee === null || free === null) { $('#sErr').textContent = 'Please enter valid amounts in naira.'; $('#sErr').hidden = false; return; }
    try {
      await api('/api/admin/settings', { method: 'PUT', body: {
        store_name: $('#sName').value, phone: $('#sPhone').value, email: $('#sEmail').value, address: $('#sAddr').value,
        hero_title: $('#sHero').value, hero_text: $('#sHeroText').value, announcement: $('#sAnn').value,
        delivery_fee_kobo: fee, free_delivery_above_kobo: free, bank_details: $('#sBank').value,
        pickup_enabled: $('#sPick').checked ? 1 : 0, cod_enabled: $('#sCod').checked ? 1 : 0, transfer_enabled: $('#sTr').checked ? 1 : 0,
      } });
      toast('Settings saved'); $('#sErr').hidden = true;
    } catch (ex) { $('#sErr').textContent = ex.message; $('#sErr').hidden = false; }
  });
}

/* ============ ACCOUNT ============ */
function viewAccount() {
  body().innerHTML = `
    <form class="card form narrow" id="pwForm" style="margin-left:0">
      <h2 style="margin-top:0">Change your password</h2>
      <label>Current password<input id="pwOld" type="password" required autocomplete="current-password"></label>
      <label>New password (at least 10 characters)<input id="pwNew" type="password" required minlength="10" autocomplete="new-password"></label>
      <p class="notice-inline bad" id="pwErr" hidden></p>
      <button class="btn">Change password</button>
    </form>`;
  bindPasswordVisibility($('#pwForm'));
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/password', { method: 'POST', body: { current: $('#pwOld').value, next: $('#pwNew').value } });
      showLogin(); toast('Password changed. Please sign in again with the new password.');
    } catch (ex) { $('#pwErr').textContent = ex.message; $('#pwErr').hidden = false; }
  });
}
