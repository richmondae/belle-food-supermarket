/* Shopping cart. Saved in the browser. Only product ids and quantities are stored;
   prices are always read fresh from the server. */

const CART_KEY = 'belle_cart';

function cartLoad() {
  try { return JSON.parse(localStorage.getItem(CART_KEY) || '{}'); } catch (e) { return {}; }
}
function cartSave(cart) {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) { /* ignore */ }
  updateCartCount();
}
function cartAdd(id, qty = 1) {
  const cart = cartLoad();
  cart[id] = Math.min((cart[id] || 0) + qty, 99);
  cartSave(cart);
}
function cartSetQty(id, qty) {
  const cart = cartLoad();
  if (qty <= 0) delete cart[id]; else cart[id] = Math.min(qty, 99);
  cartSave(cart);
}
function cartClear() { cartSave({}); }
function updateCartCount() {
  const n = Object.values(cartLoad()).reduce((a, b) => a + b, 0);
  const el = $('#cartCount');
  if (el) el.textContent = n;
}
async function fetchProductsByIds(ids) {
  if (!ids.length) return [];
  return api(`/api/products?ids=${ids.join(',')}&limit=48`);
}

function initCart() {
  const root = document.createElement('div');
  root.innerHTML = `
    <div class="scrim" id="cartScrim" hidden></div>
    <aside class="drawer" id="cartDrawer" aria-hidden="true" aria-label="Shopping cart"></aside>`;
  document.body.appendChild(root);
  $('#cartScrim').addEventListener('click', closeCart);

  // one listener handles every "Add to cart" and cart button on every page
  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { cartAdd(add.dataset.add, 1); openCart(); return; }
    if (e.target.closest('[data-cart-close]')) { closeCart(); return; }
    const step = e.target.closest('[data-step]');
    if (step) {
      const id = step.dataset.id;
      cartSetQty(id, (cartLoad()[id] || 0) + Number(step.dataset.step));
      renderCart();
      return;
    }
    const rm = e.target.closest('[data-remove]');
    if (rm) { cartSetQty(rm.dataset.remove, 0); renderCart(); }
  });
  updateCartCount();
}

function openCart() {
  $('#cartScrim').hidden = false;
  $('#cartDrawer').classList.add('open');
  $('#cartDrawer').setAttribute('aria-hidden', 'false');
  renderCart();
}
function closeCart() {
  $('#cartScrim').hidden = true;
  $('#cartDrawer').classList.remove('open');
  $('#cartDrawer').setAttribute('aria-hidden', 'true');
}

async function renderCart() {
  const drawer = $('#cartDrawer');
  const cart = cartLoad();
  const ids = Object.keys(cart);
  const head = `<div class="drawer-head"><h2>Your cart</h2><button class="btn ghost icon" data-cart-close aria-label="Close cart">✕</button></div>`;

  if (!ids.length) {
    drawer.innerHTML = `${head}<div class="drawer-body"><div class="empty small-empty">
      <p>Your basket is empty. Let’s fill it!</p><a class="btn" href="${pageLink('shop')}">Start shopping</a></div></div>`;
    return;
  }
  drawer.innerHTML = `${head}<div class="drawer-body"><p class="muted">Checking prices…</p></div>`;

  let products = [];
  let loaded = false;
  try { products = await fetchProductsByIds(ids); loaded = true; } catch (e) { /* shown below */ }
  // forget products that no longer exist or are hidden
  if (loaded) {
    const live = new Set(products.map((p) => String(p.id)));
    ids.filter((id) => !live.has(id)).forEach((id) => cartSetQty(id, 0));
  }

  const subtotal = products.reduce((sum, p) => sum + p.price_kobo * (cart[p.id] || 0), 0);
  const lines = products.map((p) => `
    <div class="cart-line">
      <div class="cart-thumb">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : '🛒'}</div>
      <div class="grow">
        <div class="product-name">${esc(p.name)}</div>
        <div class="muted small">${formatNaira(p.price_kobo)} each</div>
        <div class="qty">
          <button class="btn ghost icon" data-step="-1" data-id="${esc(p.id)}" aria-label="Decrease quantity">−</button>
          <span>${cart[p.id]}</span>
          <button class="btn ghost icon" data-step="1" data-id="${esc(p.id)}" aria-label="Increase quantity">+</button>
          <button class="link" data-remove="${esc(p.id)}">Remove</button>
        </div>
      </div>
      <b>${formatNaira(p.price_kobo * cart[p.id])}</b>
    </div>`).join('');

  drawer.innerHTML = `${head}
    <div class="drawer-body">${lines || '<p class="muted">Could not load your items right now.</p>'}</div>
    <div class="drawer-foot">
      <div class="row"><span>Subtotal</span><b>${formatNaira(subtotal)}</b></div>
      <p class="muted small">Delivery fee is shown at checkout.</p>
      <a class="btn full" href="${pageLink('checkout')}">Checkout</a>
    </div>`;
}
