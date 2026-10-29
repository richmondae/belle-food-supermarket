/* Shop page: search, category, sort, in-stock filter, load more */
boot(async () => {
  const PAGE = 24;
  const params = new URLSearchParams(location.search);
  const state = {
    q: params.get('q') || '',
    category: params.get('category') || '',
    sort: params.get('sort') || 'newest',
    stock: params.get('stock') === '1',
    page: 1,
  };
  const cats = await api('/api/categories');

  $('#app').innerHTML = `
    <h1 id="shopTitle"></h1>
    <div class="filters">
      <div class="chips" id="chips"></div>
      <div class="controls">
        <label>Sort by
          <select id="sortSel">
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="name">Name</option>
          </select>
        </label>
        <label class="check"><input type="checkbox" id="stockChk"> In stock only</label>
      </div>
    </div>
    <div id="results"></div>
    <p class="center" id="moreWrap" hidden><button class="btn ghost" id="moreBtn">Load more</button></p>`;

  $('#sortSel').value = state.sort;
  $('#stockChk').checked = state.stock;

  function drawChips() {
    $('#chips').innerHTML =
      `<button class="chip ${!state.category ? 'on' : ''}" data-cat="">All</button>` +
      cats.map((c) => `<button class="chip ${c.slug === state.category ? 'on' : ''}" data-cat="${esc(c.slug)}">${esc(c.name)}</button>`).join('');
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category) p.set('category', state.category);
    if (state.sort !== 'newest') p.set('sort', state.sort);
    if (state.stock) p.set('stock', '1');
    try { history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname); } catch (e) { /* ignore */ }
  }

  async function load() {
    const category = cats.find((c) => c.slug === state.category);
    $('#shopTitle').textContent = category ? category.name : state.q ? `Results for “${state.q}”` : 'All products';
    drawChips();
    syncUrl();
    $('#results').innerHTML = `<div class="grid">${skeletons(8)}</div>`;
    try {
      const qs = new URLSearchParams({ limit: PAGE * state.page, sort: state.sort });
      if (state.q) qs.set('search', state.q);
      if (state.category) qs.set('category', state.category);
      if (state.stock) qs.set('stock', '1');
      const list = await api(`/api/products?${qs}`);
      $('#results').innerHTML = list.length
        ? `<div class="grid">${list.map(productCardHTML).join('')}</div>`
        : '<div class="empty"><p>No products found here yet.</p></div>';
      $('#moreWrap').hidden = list.length < PAGE * state.page;
    } catch (e) {
      $('#results').innerHTML = `<p class="error">Could not load products: ${esc(e.message)}</p>`;
    }
  }

  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.category = b.dataset.cat; state.page = 1; load();
  });
  $('#sortSel').addEventListener('change', (e) => { state.sort = e.target.value; state.page = 1; load(); });
  $('#stockChk').addEventListener('change', (e) => { state.stock = e.target.checked; state.page = 1; load(); });
  $('#moreBtn').addEventListener('click', () => { state.page += 1; load(); });

  await load();
});
