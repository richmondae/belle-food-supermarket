/* Checkout: customer details, delivery or pickup, payment choice, place the order */
boot(async () => {
  const app = $('#app');
  const cart = cartLoad();
  const ids = Object.keys(cart);

  if (!ids.length) {
    app.innerHTML = `<div class="empty"><h1>Your cart is empty</h1><p>Add something nice first.</p><a class="btn" href="${pageLink('shop')}">Start shopping</a></div>`;
    return;
  }
  const products = await fetchProductsByIds(ids);
  const items = products.filter((p) => p.stock_status !== 'out_of_stock').map((p) => ({ p, qty: cart[p.id] }));
  const gone = products.filter((p) => p.stock_status === 'out_of_stock').map((p) => p.name);
  if (!items.length) {
    app.innerHTML = `<div class="empty"><h1>Nothing to order</h1><p>The items in your cart are no longer available.</p><a class="btn" href="${pageLink('shop')}">Back to the shop</a></div>`;
    return;
  }

  const S = SETTINGS;
  const subtotal = items.reduce((s, i) => s + i.p.price_kobo * i.qty, 0);
  const feeFor = (mode) => (mode === 'delivery' && subtotal < S.free_delivery_above_kobo ? S.delivery_fee_kobo : 0);

  app.innerHTML = `
    <h1>Checkout</h1>
    ${gone.length ? `<p class="notice-inline bad">Not available right now and left out: ${esc(gone.join(', '))}</p>` : ''}
    <div class="checkout">
      <form class="card form" id="orderForm" novalidate>
        <h2 style="margin-top:0">Your details</h2>
        <label>Full name<input id="oName" required maxlength="80" autocomplete="name" value="${esc(CUSTOMER?.name || '')}"></label>
        <div class="two">
          <label>Phone number<input id="oPhone" required inputmode="tel" maxlength="20" autocomplete="tel" placeholder="0803 123 4567"></label>
          <label>Email (optional)<input id="oEmail" type="email" maxlength="120" autocomplete="email" value="${esc(CUSTOMER?.email || '')}"></label>
        </div>

        <h2>Delivery or pickup</h2>
        <div class="choices">
          <label class="choice"><input type="radio" name="fulfil" value="delivery" checked>
            <span>Deliver to me<small>${S.delivery_fee_kobo ? `${formatNaira(S.delivery_fee_kobo)}, free above ${formatNaira(S.free_delivery_above_kobo)}` : 'Free delivery'}</small></span></label>
          ${S.pickup_enabled ? `<label class="choice"><input type="radio" name="fulfil" value="pickup"><span>I will pick up in the store<small>No delivery fee${S.address ? ` · ${esc(S.address)}` : ''}</small></span></label>` : ''}
        </div>
        <label id="addrWrap">Delivery address<textarea id="oAddress" rows="3" maxlength="300" placeholder="House number, street, area, nearest landmark"></textarea></label>
        <label>Note for the store (optional)<input id="oNotes" maxlength="300" placeholder="e.g. call me when you arrive"></label>

        <h2>How would you like to pay?</h2>
        <div class="choices">
          ${S.cod_enabled ? `<label class="choice"><input type="radio" name="pay" value="cod" checked><span>Pay when I receive my order<small>Cash or transfer to the rider or at the store</small></span></label>` : ''}
          ${S.transfer_enabled ? `<label class="choice"><input type="radio" name="pay" value="transfer" ${S.cod_enabled ? '' : 'checked'}><span>Pay by bank transfer<small>We show the account details after you order</small></span></label>` : ''}
        </div>
        <p class="notice-inline bad" id="oErr" role="alert" hidden></p>
        <button class="btn big" id="placeBtn">Place order</button>
      </form>

      <aside class="card summary">
        <h2 style="margin-top:0">Your order</h2>
        ${items.map((i) => `<div class="sum-line"><span>${i.qty} × ${esc(i.p.name)}</span><b>${formatNaira(i.p.price_kobo * i.qty)}</b></div>`).join('')}
        <div class="sum-line"><span>Subtotal</span><b>${formatNaira(subtotal)}</b></div>
        <div class="sum-line"><span>Delivery</span><b id="sumFee"></b></div>
        <div class="sum-line sum-total"><span>Total</span><span id="sumTotal"></span></div>
        <p class="muted small">The final price is confirmed by the store when you place the order.</p>
      </aside>
    </div>`;

  const mode = () => $('input[name="fulfil"]:checked').value;
  function refresh() {
    const fee = feeFor(mode());
    $('#sumFee').textContent = mode() === 'pickup' ? 'Pickup (free)' : fee ? formatNaira(fee) : 'Free';
    $('#sumTotal').textContent = formatNaira(subtotal + fee);
    $('#addrWrap').hidden = mode() === 'pickup';
  }
  $$('input[name="fulfil"]').forEach((r) => r.addEventListener('change', refresh));
  refresh();

  $('#orderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#oErr');
    err.hidden = true;
    const body = {
      name: $('#oName').value, phone: $('#oPhone').value, email: $('#oEmail').value,
      fulfilment: mode(), address: $('#oAddress').value, notes: $('#oNotes').value,
      payment_method: $('input[name="pay"]:checked') ? $('input[name="pay"]:checked').value : '',
      items: items.map((i) => ({ product_id: i.p.id, quantity: i.qty })),
    };
    $('#placeBtn').disabled = true;
    try {
      const r = await api('/api/orders', { method: 'POST', body });
      cartClear();
      app.innerHTML = `
        <div class="card done">
          <h1>🎉 Thank you, your order is placed!</h1>
          <p>Your order number is</p>
          <p class="ref">${esc(r.reference)}</p>
          <p>Total to pay: <b>${formatNaira(r.total_kobo)}</b></p>
          ${r.payment_method === 'transfer'
            ? `<div class="notice-inline"><b>Please transfer ${formatNaira(r.total_kobo)} to:</b><br>${r.bank_details ? esc(r.bank_details).replace(/\n/g, '<br>') : 'The store will send you the account details.'}<br><span class="muted small">Use ${esc(r.reference)} as the payment reference.</span></div>`
            : `<p>You will pay when you ${body.fulfilment === 'delivery' ? 'receive your order' : 'collect your order'}.</p>`}
          <p class="muted">Keep your order number. You can follow your order any time with your phone number.</p>
          <p><a class="btn" href="${pageLink('track', `?reference=${encodeURIComponent(r.reference)}`)}">Track my order</a> <a class="btn ghost" href="${pageLink('shop')}">Keep shopping</a></p>
        </div>`;
      window.scrollTo(0, 0);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      $('#placeBtn').disabled = false;
      err.scrollIntoView({ block: 'center' });
    }
  });
});
