/* Customer account and recent orders */
boot(async () => {
  const app = $('#app');
  if (STATIC_PREVIEW) {
    app.innerHTML = `<div class="card auth-message"><h1>My account</h1><p>Customer accounts are available when the store server is running.</p><a class="btn" href="${pageLink('index')}">Back to the shop</a></div>`;
    return;
  }
  if (!CUSTOMER) { location.href = pageLink('login'); return; }
  const result = await api('/api/account/orders');
  const orders = result.orders || [];
  app.innerHTML = `
    <div class="account-heading"><div><span class="eyebrow eyebrow-red">Your Belle account</span><h1>Hello, ${esc(CUSTOMER.name)}</h1><p class="muted">${esc(CUSTOMER.email)}</p></div><a class="btn ghost" href="${pageLink('shop')}">Continue shopping</a></div>
    <section class="account-orders"><div class="section-heading"><div><span class="eyebrow eyebrow-red">Your purchases</span><h2>Order history</h2></div></div>
      ${orders.length ? orders.map((order) => `
        <article class="card account-order">
          <div class="account-order-head"><div><b>Order ${esc(order.reference)}</b><span class="muted small">${esc(dateTime(order.created_at))}</span></div><span class="badge ${esc(order.status)}">${esc(STATUS_LABEL[order.status] || order.status)}</span></div>
          <div class="account-order-items">${order.items.map((item) => `<div class="row"><span>${item.quantity} &times; ${esc(item.name)}</span><b>${formatNaira(item.line_total_kobo)}</b></div>`).join('')}</div>
          <div class="account-order-foot"><span class="muted small">${order.fulfilment === 'pickup' ? 'Store pickup' : 'Delivery'} &middot; ${order.payment_status === 'paid' ? 'Paid' : 'Payment pending'}</span><b>Total ${formatNaira(order.total_kobo)}</b></div>
          <a class="text-link" href="${pageLink('track', `?reference=${encodeURIComponent(order.reference)}`)}">Track order <span aria-hidden="true">&#8594;</span></a>
        </article>`).join('') : `<div class="empty"><h3>No orders yet</h3><p class="muted">Orders placed while signed in will appear here.</p><a class="btn" href="${pageLink('shop')}">Start shopping</a></div>`}
    </section>`;
});
