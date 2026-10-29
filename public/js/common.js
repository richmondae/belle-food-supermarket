/* Shared helpers, light/dark mode, header and footer. Loaded on every page. */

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

/* ---------- light / dark mode ---------- */
function currentTheme() {
  return document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
function updateThemeButton() {
  const b = $('#themeBtn');
  if (!b) return;
  const dark = currentTheme() === 'dark';
  b.textContent = dark ? '☀️' : '🌙';
  b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}
function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('belle_theme', next); } catch (e) { /* ignore */ }
  updateThemeButton();
}

function toast(message) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = message;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

/* ---------- page frame ---------- */
let SETTINGS = { store_name: 'Belle Food & Supermarket' };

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
        <form class="search" id="searchForm" role="search">
          <input id="searchInput" value="${esc(q)}" placeholder="Search for rice, milk, soap…" aria-label="Search products">
          <button class="btn" type="submit">Search</button>
        </form>
        <nav class="nav">
          <a class="btn ghost" href="${pageLink('track')}">Track order</a>
          <button class="btn ghost icon" id="themeBtn"></button>
          <button class="btn" id="cartBtn" aria-label="Open cart">🛒 Cart <span class="pill" id="cartCount">0</span></button>
        </nav>
      </div>
    </header>`;
  $('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const term = $('#searchInput').value.trim();
    location.href = pageLink('shop', term ? `?q=${encodeURIComponent(term)}` : '');
  });
  $('#themeBtn').addEventListener('click', toggleTheme);
  $('#cartBtn').addEventListener('click', () => openCart());
  updateThemeButton();
  updateCartCount();
}

function renderFooter() {
  const bits = [SETTINGS.phone && `📞 ${esc(SETTINGS.phone)}`, SETTINGS.email && `✉️ ${esc(SETTINGS.email)}`, SETTINGS.address && `📍 ${esc(SETTINGS.address)}`].filter(Boolean);
  $('#site-footer').innerHTML = `
    <footer class="footer"><div class="container">
      <b>${esc(SETTINGS.store_name)}</b>
      ${bits.length ? `<span class="muted">${bits.join(' · ')}</span>` : ''}
      <span class="muted small"><a href="${pageLink('track')}">Track an order</a>${STATIC_PREVIEW ? '' : ` · <a href="/admin">Staff login</a>`}</span>
    </div></footer>`;
}

/* Every page calls boot(its own function). */
async function boot(pageFn) {
  try { SETTINGS = await api('/api/settings'); } catch (e) { /* use defaults */ }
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
