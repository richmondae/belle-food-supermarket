/* Track an order with the order number and the phone number used when ordering */
boot(async () => {
  const q = new URLSearchParams(location.search);
  $('#app').innerHTML = `
    <h1>Track your order</h1>
    <form class="card form" id="trackForm">
      <label>Order number<input id="tRef" required placeholder="BLL-26-12345" value="${esc(q.get('reference') || '')}"></label>
      <label>Phone number or email used when ordering<input id="tContact" required placeholder="0803 123 4567"></label>
      <p class="notice-inline bad" id="tErr" role="alert" hidden></p>
      <button class="btn">Find my order</button>
    </form>
    <div id="tResult"></div>`;

  $('#trackForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#tErr').hidden = true;
    $('#tResult').innerHTML = '';
    try {
      const o = await api(`/api/orders/track?reference=${encodeURIComponent($('#tRef').value)}&contact=${encodeURIComponent($('#tContact').value)}`);
      $('#tResult').innerHTML = `
        <div class="card panel">
          <div class="row"><h2 style="margin:0">${esc(o.reference)}</h2><span class="badge ${esc(o.status)}">${esc(STATUS_LABEL[o.status] || o.status)}</span></div>
          <p class="muted">${o.fulfilment === 'delivery' ? 'Delivery' : 'Store pickup'} · ${o.payment_status === 'paid' ? 'Paid' : 'Not paid yet'}</p>
          ${o.items.map((i) => `<div class="sum-line"><span>${i.quantity} × ${esc(i.name)}</span><b>${formatNaira(i.line_total_kobo)}</b></div>`).join('')}
          <div class="sum-line"><span>Delivery</span><b>${o.delivery_fee_kobo ? formatNaira(o.delivery_fee_kobo) : 'Free'}</b></div>
          <div class="sum-line sum-total"><span>Total</span><span>${formatNaira(o.total_kobo)}</span></div>
          <h3>Progress</h3>
          <ul class="timeline">${o.events.map((ev) => `<li><b>${esc(STATUS_LABEL[ev.status] || ev.status)}</b><br><span class="muted small">${esc(dateTime(ev.created_at))}</span></li>`).join('')}</ul>
        </div>`;
    } catch (ex) {
      $('#tErr').textContent = ex.message;
      $('#tErr').hidden = false;
    }
  });
  if (q.get('reference')) $('#tContact').focus();
});
