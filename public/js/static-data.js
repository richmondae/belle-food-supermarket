/* Browser-only sample data for opening the pages with VS Code Live Server. */
// Whether this is a browser-only preview is resolved by common.js against the API.
// A real server can serve .html URLs too, so the filename alone must not disable login.
let STATIC_PREVIEW = location.protocol === 'file:';

const STATIC_SETTINGS = {
  store_name: 'Belle Food & Supermarket', phone: '', email: '', address: '',
  hero_title: 'Good food, delivered to your door.',
  hero_text: 'Shop groceries, drinks, baby items and household essentials from Belle.',
  announcement: 'Demo preview: changes stay in this browser. For sign-in, admin tools and shared products, open the store app at http://localhost:3000.',
  delivery_fee_kobo: 150000, free_delivery_above_kobo: 2000000,
  pickup_enabled: true, cod_enabled: true, transfer_enabled: true,
  bank_details: 'Demo preview only. Do not send payment.',
};

const STATIC_CATEGORIES = [
  ['Foodstuffs', 'foodstuffs'], ['Cooking oil and spices', 'cooking-oil-and-spices'],
  ['Fruits and vegetables', 'fruits-and-vegetables'], ['Meat, fish and frozen foods', 'meat-fish-and-frozen-foods'],
  ['Bread, dairy and breakfast', 'bread-dairy-and-breakfast'], ['Beverages', 'beverages'],
  ['Snacks and confectionery', 'snacks-and-confectionery'], ['Toiletries and personal care', 'toiletries-and-personal-care'],
  ['Cleaning products', 'cleaning-products'], ['Baby products', 'baby-products'], ['Household essentials', 'household-essentials'],
].map(([name, slug], i) => ({ id: i + 1, name, slug, description: '' }));

const STATIC_PRODUCT_SEEDS = [
  ['Foodstuffs', 'Local rice 5kg', 850000, 40, 1], ['Foodstuffs', 'Spaghetti 500g', 120000, 80, 0],
  ['Foodstuffs', 'Beans (brown) 1kg', 220000, 30, 0], ['Cooking oil and spices', 'Vegetable oil 3L', 980000, 25, 1],
  ['Cooking oil and spices', 'Tomato paste 400g', 150000, 60, 0], ['Beverages', 'Bottled water 75cl (12 pack)', 240000, 50, 0],
  ['Beverages', 'Orange juice 1L', 180000, 3, 0], ['Meat, fish and frozen foods', 'Frozen chicken 1kg', 520000, 20, 1],
  ['Snacks and confectionery', 'Plantain chips', 60000, 100, 0], ['Toiletries and personal care', 'Bath soap (4 pack)', 160000, 45, 0],
  ['Cleaning products', 'Laundry detergent 1kg', 210000, 35, 0], ['Baby products', 'Baby diapers (size 3)', 750000, 15, 1],
  ['Baby products', 'Baby wipes 80 sheets', 130000, 0, 0], ['Household essentials', 'Toilet roll (10 pack)', 280000, 30, 0],
].map(([category, name, price, stock, featured], i) => {
  const cat = STATIC_CATEGORIES.find((c) => c.name === category);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-demo';
  const imageUrl = `/img/products/${slug.replace(/-demo$/, '')}.svg`;
  return {
    id: i + 1, sku: `DEMO-${i + 1}`, name, slug, description: '', category_id: cat.id,
    category_name: cat.name, category_slug: cat.slug, brand: '', unit: 'each', pack_size: '',
    price_kobo: price, compare_at_price_kobo: null, is_featured: !!featured, stock,
    created_at: new Date(Date.now() - i * 86400000).toISOString(), image_url: imageUrl, image_alt: name, images: [imageUrl],
    stock_status: stock <= 0 ? 'out_of_stock' : stock <= 5 ? 'low_stock' : 'in_stock',
  };
});

const STATIC_PRODUCTS_KEY = 'belle_static_products_v1';
const STATIC_ORDERS_KEY = 'belle_static_orders_v1';
const readStatic = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; } };
const writeStatic = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* preview still works for this page */ } };
function staticProducts() {
  return readStatic(STATIC_PRODUCTS_KEY, STATIC_PRODUCT_SEEDS).map((product) => {
    if (product.image_url || !String(product.sku || '').startsWith('DEMO-')) return product;
    const image = `/img/products/${product.slug.replace(/-demo$/, '')}.svg`;
    return { ...product, image_url: image, image_alt: product.image_alt || product.name, images: product.images?.length ? product.images : [image] };
  });
}
function staticSaveProducts(products) { writeStatic(STATIC_PRODUCTS_KEY, products); }
function staticStock(product) { return Number(product.stock) || 0; }
function staticTimestamp() { return new Date().toISOString().slice(0, 19).replace('T', ' '); }
function staticError(message, status = 400) { const e = new Error(message); e.status = status; throw e; }

async function staticApi(path, { method = 'GET', body } = {}) {
  const url = new URL(path, location.href);
  const route = url.pathname.replace(/\/$/, '');
  if (route === '/api/settings') return { ...STATIC_SETTINGS };
  if (route === '/api/auth/me') return { customer: null };
  if (route.startsWith('/api/auth/') || route === '/api/account/orders') staticError('Customer accounts require the Node.js store server.', 503);
  if (route === '/api/categories') return STATIC_CATEGORIES;
  if (route === '/api/products') {
    const params = url.searchParams;
    let products = staticProducts();
    const search = (params.get('search') || '').trim().toLowerCase();
    if (search) products = products.filter((p) => `${p.name} ${p.sku} ${p.brand}`.toLowerCase().includes(search));
    if (params.has('category')) products = products.filter((p) => p.category_slug === params.get('category'));
    if (params.get('featured') === '1') products = products.filter((p) => p.is_featured);
    if (params.get('stock') === '1') products = products.filter((p) => p.stock_status !== 'out_of_stock');
    if (params.has('ids')) { const ids = params.get('ids').split(','); products = products.filter((p) => ids.includes(String(p.id))); }
    const sort = params.get('sort');
    if (sort === 'price_asc') products.sort((a, b) => a.price_kobo - b.price_kobo);
    else if (sort === 'price_desc') products.sort((a, b) => b.price_kobo - a.price_kobo);
    else if (sort === 'name') products.sort((a, b) => a.name.localeCompare(b.name));
    else products.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return products.slice(0, Math.min(Number(params.get('limit')) || 24, 48));
  }
  const productMatch = route.match(/^\/api\/products\/([^/]+)$/);
  if (productMatch && method === 'GET') {
    const product = staticProducts().find((p) => p.slug === decodeURIComponent(productMatch[1]));
    if (!product) staticError('Product not found.', 404);
    return product;
  }
  if (route === '/api/ai/chat' && method === 'POST') {
    const q = String(body?.message || '').toLowerCase();
    const products = staticProducts().filter((p) => p.stock_status !== 'out_of_stock' && `${p.name} ${p.category_name}`.toLowerCase().includes(q));
    return { reply: products.length ? 'Here are a few things that may help:' : 'I could not find a match. Try a product name such as rice, soap, or juice.', products: products.slice(0, 4) };
  }
  if (route === '/api/orders' && method === 'POST') {
    const b = body || {};
    if (!b.name?.trim()) staticError('Please enter your name.');
    if (!b.phone?.trim()) staticError('Please enter your phone number.');
    if (b.fulfilment === 'delivery' && !b.address?.trim()) staticError('Please enter your delivery address.');
    const products = staticProducts();
    const lines = [];
    for (const item of b.items || []) {
      const p = products.find((x) => x.id === Number(item.product_id));
      const qty = Number(item.quantity);
      if (!p || p.stock_status === 'out_of_stock' || qty < 1) staticError('An item is no longer available. Please check your cart.');
      if (qty > staticStock(p)) staticError(`Sorry, only ${staticStock(p)} of ${p.name} left.`);
      lines.push({ product_id: p.id, name: p.name, sku: p.sku, quantity: qty, unit_price_kobo: p.price_kobo, line_total_kobo: p.price_kobo * qty });
      p.stock = staticStock(p) - qty;
      p.stock_status = p.stock <= 0 ? 'out_of_stock' : p.stock <= 5 ? 'low_stock' : 'in_stock';
    }
    if (!lines.length) staticError('Your cart is empty.');
    staticSaveProducts(products);
    const subtotal = lines.reduce((sum, item) => sum + item.line_total_kobo, 0);
    const fee = b.fulfilment === 'delivery' && subtotal < STATIC_SETTINGS.free_delivery_above_kobo ? STATIC_SETTINGS.delivery_fee_kobo : 0;
    const reference = `BLL-${String(new Date().getFullYear()).slice(-2)}-${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`;
    const order = {
      reference, status: 'pending', payment_status: 'unpaid', payment_method: b.payment_method || 'cod',
      fulfilment: b.fulfilment || 'delivery', phone: b.phone, email: b.email || '',
      subtotal_kobo: subtotal, delivery_fee_kobo: fee, total_kobo: subtotal + fee,
      created_at: staticTimestamp(), items: lines,
      events: [{ status: 'pending', created_at: staticTimestamp() }],
    };
    const orders = readStatic(STATIC_ORDERS_KEY, []); orders.push(order); writeStatic(STATIC_ORDERS_KEY, orders);
    return { ...order, bank_details: b.payment_method === 'transfer' ? STATIC_SETTINGS.bank_details : null };
  }
  if (route === '/api/orders/track') {
    const ref = (url.searchParams.get('reference') || '').trim().toUpperCase();
    const contact = (url.searchParams.get('contact') || '').trim().toLowerCase();
    const digits = (value) => String(value || '').replace(/\D/g, '');
    const order = readStatic(STATIC_ORDERS_KEY, []).find((o) => o.reference === ref && (
      (digits(contact).length >= 7 && digits(o.phone).endsWith(digits(contact).slice(-9))) ||
      (o.email && o.email.toLowerCase() === contact)
    ));
    if (!order) staticError('We could not find an order with those details.', 404);
    return order;
  }
  if (route.startsWith('/api/admin/')) staticError('Staff tools need the Node.js server. Static preview has no admin login.', 503);
  staticError('This feature is unavailable in static preview.', 404);
}
