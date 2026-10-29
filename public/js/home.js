/* Homepage */
boot(async () => {
  $('#app').innerHTML = `
    <section class="hero">
      <div>
        <h1>${esc(SETTINGS.hero_title || 'Good food, delivered to your door.')}</h1>
        <p>${esc(SETTINGS.hero_text || '')}</p>
        <div class="hero-actions"><a class="btn big" href="${pageLink('shop')}">Start shopping</a></div>
      </div>
      <img class="hero-art" src="/img/logo.png" alt="Belle Food and Supermarket logo" width="190" height="190">
    </section>

    <section class="info">
      <div class="card"><b>🚚 Delivery</b><span class="muted">${SETTINGS.delivery_fee_kobo != null
        ? `${formatNaira(SETTINGS.delivery_fee_kobo)} delivery, free above ${formatNaira(SETTINGS.free_delivery_above_kobo)}.` : 'Your delivery fee is shown before you order.'}</span></div>
      <div class="card"><b>🏷️ Special offers</b><span class="muted">Look for the Offer tag on products.</span></div>
      <div class="card"><b>💳 Easy payment</b><span class="muted">${[SETTINGS.cod_enabled && 'Pay on delivery', SETTINGS.transfer_enabled && 'bank transfer'].filter(Boolean).join(' or ') || 'Choose how to pay at checkout.'}</span></div>
    </section>

    <section><h2>Shop by category</h2><div class="cat-grid" id="cats"></div></section>
    <section id="featuredSec" hidden><h2>Featured</h2><div class="grid" id="featured"></div></section>
    <section><h2>Recently added</h2><div class="grid" id="newest">${skeletons(4)}</div></section>`;

  const [cats, featured, newest] = await Promise.all([
    api('/api/categories'),
    api('/api/products?featured=1&limit=8'),
    api('/api/products?limit=8'),
  ]);

  $('#cats').innerHTML = cats.map((c) =>
    `<a class="cat card" href="${pageLink('shop', `?category=${encodeURIComponent(c.slug)}`)}">${esc(c.name)}</a>`).join('');

  if (featured.length) {
    $('#featuredSec').hidden = false;
    $('#featured').innerHTML = featured.map(productCardHTML).join('');
  }
  $('#newest').innerHTML = newest.length
    ? newest.map(productCardHTML).join('')
    : `<div class="empty" style="grid-column:1/-1"><p>New products are on their way. Please check back soon.</p></div>`;
});
