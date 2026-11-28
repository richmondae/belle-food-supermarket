/* Shared helpers, header and footer. Loaded on every page. */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// Always escape text from the database before putting it into HTML
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Money is stored as whole kobo (₦1,500 = 150000)
const nairaFmt = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const formatNaira = (kobo) => nairaFmt.format(kobo / 100);
function nairaToKobo(input) {
  const text = String(input).replace(/[,₦\s]/g, '');
  const n = Number(text);
  if (text === '' || !Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
// The server stores UTC times; show them in Nigerian time
function dateTime(s) {
  if (!s) return '';
  return new Date(s.replace(' ', 'T') + 'Z').toLocaleString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' });
}
const STATUS_LABEL = {
  pending: 'Order received', confirmed: 'Confirmed', processing: 'Being packed', out_for_delivery: 'Out for delivery',
  ready_for_pickup: 'Ready for pickup', delivered: 'Completed', cancelled: 'Cancelled',
};

/* Talk to the server. Throws an Error with a friendly message if something fails. */
async function api(path, { method = 'GET', body, form } = {}) {
  if (STATIC_PREVIEW) return staticApi(path, { method, body, form });
  const headers = { 'X-Requested-With': 'fetch' };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(path, { method, headers, body: payload, credentials: 'same-origin' }); }
  catch (e) { throw new Error('Cannot reach the server. Check your internet connection.'); }
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) { const err = new Error((data && data.error) || 'Something went wrong. Please try again.'); err.status = res.status; throw err; }
  return data;
}

function pageLink(name, query = '') {
  return STATIC_PREVIEW ? `${name}.html${query}` : `/${name}${query}`;
}

function toast(message) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = message;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function bindPasswordVisibility(root = document) {
  $$('input[type="password"]', root).forEach((input) => {
    if (input.dataset.visibilityBound) return;
    input.dataset.visibilityBound = '1';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'password-toggle';
    button.textContent = 'Show password';
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      const reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      button.textContent = reveal ? 'Hide password' : 'Show password';
      button.setAttribute('aria-pressed', String(reveal));
    });
    input.insertAdjacentElement('afterend', button);
  });
}

/* ---------- page frame ---------- */
let SETTINGS = { store_name: 'Belle Food & Supermarket' };
let CUSTOMER = null;

function renderHeader() {
  const q = new URLSearchParams(location.search).get('q') || '';
  $('#site-header').innerHTML = `
    ${SETTINGS.announcement ? `<div class="announce">${esc(SETTINGS.announcement)}</div>` : ''}
    <header class="header">
      <div class="container header-row">
        <a href="${pageLink('index')}" class="logo" aria-label="${esc(SETTINGS.store_name)} home">
          <img src="/img/logo-192.png" alt="" width="46" height="46">
          <span>Belle <small>Food &amp; Supermarket</small></span>
        </a>
        <span class="service-mark" title="Belle service, 24 hours a day">
          <img src="/img/logo-24-7.svg" alt="24/7">
          <span>Always here for you</span>
        </span>
        <form class="search" id="searchForm" role="search">
          <input id="searchInput" value="${esc(q)}" placeholder="Search for rice, milk, soap…" aria-label="Search products">
          <button class="btn" type="submit">Search</button>
        </form>
        <nav class="nav" aria-label="Main navigation">
          <a class="btn ghost" href="${pageLink('shop')}">Shop</a>
          ${CUSTOMER
            ? `<a class="btn ghost" href="${pageLink('account')}">My account</a><button class="btn ghost" id="customerLogoutBtn" type="button">Sign out</button>`
            : `<a class="btn ghost" href="${STATIC_PREVIEW ? 'http://localhost:3000/login' : pageLink('login')}">Sign in</a><a class="btn ghost" href="${STATIC_PREVIEW ? 'http://localhost:3000/signup' : pageLink('signup')}">Create account</a>`}
          <a class="btn ghost" href="${pageLink('track')}">Track order</a>
          <button class="btn" id="cartBtn" aria-label="Open cart">🛒 Cart <span class="pill" id="cartCount">0</span></button>
        </nav>
      </div>
    </header>`;
  $('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const term = $('#searchInput').value.trim();
    location.href = pageLink('shop', term ? `?q=${encodeURIComponent(term)}` : '');
  });
  $('#cartBtn').addEventListener('click', () => openCart());
  $('#customerLogoutBtn')?.addEventListener('click', async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
      CUSTOMER = null;
      renderHeader();
      toast('You have signed out.');
    } catch (e) { toast(e.message || 'Could not sign out.'); }
  });
  updateCartCount();
}

function renderFooter() {
  const bits = [SETTINGS.phone && `📞 ${esc(SETTINGS.phone)}`, SETTINGS.email && `✉️ ${esc(SETTINGS.email)}`, SETTINGS.address && `📍 ${esc(SETTINGS.address)}`].filter(Boolean);
  $('#site-footer').innerHTML = `
    <footer class="footer"><div class="container">
      <b>${esc(SETTINGS.store_name)}</b>
      ${bits.length ? `<span class="muted">${bits.join(' · ')}</span>` : ''}
      <nav class="footer-links small" aria-label="Helpful links">
        <a href="${pageLink('index')}">Home</a>
        <a href="${pageLink('shop')}">Shop products</a>
        <a href="${pageLink('track')}">Track an order</a>
        ${CUSTOMER ? `<a href="${pageLink('account')}">My account</a>` : `<a href="${STATIC_PREVIEW ? 'http://localhost:3000/login' : pageLink('login')}">Customer sign in</a><a href="${STATIC_PREVIEW ? 'http://localhost:3000/signup' : pageLink('signup')}">Create account</a>`}
        <a href="${STATIC_PREVIEW ? 'http://localhost:3000/admin' : '/admin'}">Staff / admin sign in</a>
      </nav>
    </div></footer>`;
}

/* Every page calls boot(its own function). */
async function boot(pageFn) {
  if (location.protocol !== 'file:') {
    try {
      const probe = await fetch('/api/settings', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      STATIC_PREVIEW = !probe.ok || !(probe.headers.get('content-type') || '').includes('application/json');
    } catch (e) { STATIC_PREVIEW = true; }
  }
  try { SETTINGS = await api('/api/settings'); } catch (e) { /* use defaults */ }
  try { CUSTOMER = (await api('/api/auth/me')).customer || null; } catch (e) { CUSTOMER = null; }
  document.title = document.title.replace('Belle Food & Supermarket', SETTINGS.store_name || 'Belle Food & Supermarket');
  renderHeader();
  renderFooter();
  initCart();
  initChat();
  try {
    await pageFn();
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = `<p class="error">Something went wrong: ${esc(e.message || e)}</p>`;
  }
  $('#app').setAttribute('data-ready', '1');
}

/* ---------- pieces used on several pages ---------- */
function stockBadge(status) {
  const label = { in_stock: 'In stock', low_stock: 'Low stock', out_of_stock: 'Out of stock' }[status] || '';
  return `<span class="badge ${esc(status)}">${label}</span>`;
}

function productCardHTML(p) {
  const out = p.stock_status === 'out_of_stock';
  const onSale = p.compare_at_price_kobo != null && p.compare_at_price_kobo > p.price_kobo;
  const meta = [p.brand, p.pack_size || p.unit].filter(Boolean).join(' · ');
  const link = pageLink('product', `?slug=${encodeURIComponent(p.slug)}`);
  return `
    <article class="card product">
      <a class="product-img" href="${link}" aria-label="${esc(p.name)}">
        ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.image_alt || p.name)}" loading="lazy">` : '<span class="placeholder">🛒</span>'}
        ${onSale ? '<span class="tag">Offer</span>' : ''}
      </a>
      <div class="product-body">
        <a class="product-name" href="${link}">${esc(p.name)}</a>
        <div class="muted small">${esc(meta)}</div>
        <div class="row">
          <div><b class="price">${formatNaira(p.price_kobo)}</b>${onSale ? ` <s class="muted small">${formatNaira(p.compare_at_price_kobo)}</s>` : ''}</div>
          ${stockBadge(p.stock_status)}
        </div>
        <button class="btn full" data-add="${esc(p.id)}" ${out ? 'disabled' : ''}>${out ? 'Unavailable' : 'Add to cart'}</button>
      </div>
    </article>`;
}

const skeletons = (n = 8) => Array.from({ length: n }).map(() => '<div class="card skeleton"></div>').join('');
