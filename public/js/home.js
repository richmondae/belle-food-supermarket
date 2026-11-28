/* Homepage */
boot(async () => {
  $('#app').innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <span class="eyebrow">Belle Food &amp; Supermarket</span>
        <h1>${esc(SETTINGS.hero_title || 'Good food, delivered to your door.')}</h1>
        <p>${esc(SETTINGS.hero_text || 'Everyday groceries and household essentials, ready when you are.')}</p>
        <div class="hero-actions">
          <a class="btn big" href="${pageLink('shop')}">Shop all products <span aria-hidden="true">&#8594;</span></a>
          <a class="hero-link" href="${pageLink('track')}">Track an order</a>
        </div>
      </div>
      <div class="hero-visual" aria-hidden="true"><img src="/img/grocery-hero.svg" alt="" width="440" height="360"></div>
    </section>

    <section class="info" aria-label="Store information">
      <div class="info-item">
        <span class="info-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h11v11H3zM14 11h4l3 3v4h-7z"/><circle cx="7.5" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></svg></span>
        <span><b>Delivery</b><span class="muted">${SETTINGS.delivery_fee_kobo != null
          ? `${formatNaira(SETTINGS.delivery_fee_kobo)} fee${SETTINGS.free_delivery_above_kobo ? `, free over ${formatNaira(SETTINGS.free_delivery_above_kobo)}` : ''}.`
          : 'Fee shown before you place your order.'}</span></span>
      </div>
      ${SETTINGS.pickup_enabled ? `<div class="info-item"><span class="info-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 10h16v10H4zM3 10l2-6h14l2 6M9 20v-6h6v6"/><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg></span><span><b>Store pickup</b><span class="muted">Choose pickup at checkout.</span></span></div>` : ''}
      <div class="info-item">
        <span class="info-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></svg></span>
        <span><b>Ways to pay</b><span class="muted">${[SETTINGS.cod_enabled && 'Pay on delivery', SETTINGS.transfer_enabled && 'Bank transfer'].filter(Boolean).join(' or ') || 'Options shown at checkout.'}</span></span>
      </div>
    </section>

    <section class="home-section">
      <div class="section-heading"><div><span class="eyebrow eyebrow-red">Find what you need</span><h2>Shop by department</h2></div><a class="text-link" href="${pageLink('shop')}">Browse everything <span aria-hidden="true">&#8594;</span></a></div>
      <div class="cat-grid" id="cats"></div>
    </section>
    <section id="featuredSec" class="home-section" hidden><div class="section-heading"><div><span class="eyebrow eyebrow-red">Picked for you</span><h2>Featured products</h2></div><a class="text-link" href="${pageLink('shop')}">Shop all <span aria-hidden="true">&#8594;</span></a></div><div class="grid" id="featured"></div></section>
    <section class="home-section">
      <div class="section-heading"><div><span class="eyebrow eyebrow-red">Fresh on the shelves</span><h2>Recently added</h2></div><a class="text-link" href="${pageLink('shop')}">View all products <span aria-hidden="true">&#8594;</span></a></div>
      <div class="grid" id="newest">${skeletons(4)}</div>
    </section>`;

  const [cats, featured, newest] = await Promise.all([
    api('/api/categories'),
    api('/api/products?featured=1&limit=8'),
    api('/api/products?limit=8'),
  ]);

  $('#cats').innerHTML = cats.map((c, i) =>
    `<a class="cat card" href="${pageLink('shop', `?category=${encodeURIComponent(c.slug)}`)}"><span class="cat-number">${String(i + 1).padStart(2, '0')}</span><span class="cat-name">${esc(c.name)}</span><span class="cat-arrow" aria-hidden="true">&#8594;</span></a>`).join('');

  if (featured.length) {
    $('#featuredSec').hidden = false;
    $('#featured').innerHTML = featured.map(productCardHTML).join('');
  }
  $('#newest').innerHTML = newest.length
    ? newest.map(productCardHTML).join('')
    : `<div class="empty-shelf"><span class="empty-shelf-mark" aria-hidden="true">B</span><div><b>We are getting the shelves ready.</b><p class="muted">Products will appear here as soon as they are added to the store.</p></div><a class="btn ghost" href="${pageLink('shop')}">Browse departments</a></div>`;
});
