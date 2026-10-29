/* Product page */
boot(async () => {
  const slug = new URLSearchParams(location.search).get('slug') || '';
  const app = $('#app');
  app.innerHTML = '<div class="card skeleton tall"></div>';
  let p = null;
  try { p = slug ? await api(`/api/products/${encodeURIComponent(slug)}`) : null; } catch (e) { p = null; }

  if (!p) {
    app.innerHTML = `<div class="empty"><h1>Product not found</h1>
      <p>It may have been removed or is not available right now.</p><a class="btn" href="${pageLink('shop')}">Back to the shop</a></div>`;
    return;
  }

  document.title = `${p.name} | ${SETTINGS.store_name}`;
  const out = p.stock_status === 'out_of_stock';
  let qty = 1;
  const imgs = p.images && p.images.length ? p.images : [];

  app.innerHTML = `
    <div class="detail">
      <div>
        <div class="detail-img card" id="mainImg">${imgs.length
          ? `<img src="${esc(imgs[0])}" alt="${esc(p.name)}">` : '<span class="placeholder big">🛒</span>'}</div>
        ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((u, i) => `<img src="${esc(u)}" alt="Picture ${i + 1} of ${esc(p.name)}" data-img="${esc(u)}" class="${i === 0 ? 'on' : ''}">`).join('')}</div>` : ''}
      </div>
      <div class="detail-info">
        <h1>${esc(p.name)}</h1>
        <div class="muted">${esc([p.brand, p.pack_size || p.unit].filter(Boolean).join(' · '))}</div>
        <p class="price-lg">${formatNaira(p.price_kobo)}${p.compare_at_price_kobo ? ` <s class="muted small">${formatNaira(p.compare_at_price_kobo)}</s>` : ''}</p>
        ${stockBadge(p.stock_status)}
        ${p.description ? `<p>${esc(p.description)}</p>` : ''}
        <div class="qty">
          <button class="btn ghost icon" id="qMinus" aria-label="Decrease quantity">−</button>
          <span id="qVal">1</span>
          <button class="btn ghost icon" id="qPlus" aria-label="Increase quantity">+</button>
        </div>
        <button class="btn big" id="addBtn" ${out ? 'disabled' : ''}>${out ? 'Currently unavailable' : 'Add to cart'}</button>
      </div>
    </div>
    <section id="relatedSec" hidden><h2>You may also like</h2><div class="grid" id="related"></div></section>`;

  const show = () => { $('#qVal').textContent = qty; };
  $('#qMinus').addEventListener('click', () => { qty = Math.max(1, qty - 1); show(); });
  $('#qPlus').addEventListener('click', () => { qty = Math.min(99, qty + 1); show(); });
  $('#addBtn').addEventListener('click', () => { cartAdd(p.id, qty); openCart(); });
  $$('.thumbs img').forEach((t) => t.addEventListener('click', () => {
    $('#mainImg').innerHTML = `<img src="${esc(t.dataset.img)}" alt="${esc(p.name)}">`;
    $$('.thumbs img').forEach((x) => x.classList.toggle('on', x === t));
  }));

  if (p.category_slug) {
    const related = (await api(`/api/products?category=${encodeURIComponent(p.category_slug)}&limit=5`)).filter((r) => r.id !== p.id).slice(0, 4);
    if (related.length) {
      $('#relatedSec').hidden = false;
      $('#related').innerHTML = related.map(productCardHTML).join('');
    }
  }
});
