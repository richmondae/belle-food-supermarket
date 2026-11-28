// OPTIONAL: adds sample products so you can see how the shop looks.
//   npm run demo-data              add the samples
//   npm run demo-data -- --remove  delete them again (only products whose code starts with DEMO-)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { db } = require('../src/db');
const uploadsDir = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');

if (process.argv.includes('--remove')) {
  const ids = db.prepare("SELECT id FROM products WHERE sku LIKE 'DEMO-%'").all().map((r) => r.id);
  let removed = 0;
  for (const id of ids) {
    if (db.prepare('SELECT 1 FROM order_items WHERE product_id = ?').get(id)) continue; // keep products that were ordered
    db.prepare('DELETE FROM products WHERE id = ?').run(id); removed++;
  }
  console.log(`Removed ${removed} sample products.`); process.exit(0);
}

const samples = [
  ['Foodstuffs', 'Local rice 5kg', 850000, 40, 1], ['Foodstuffs', 'Spaghetti 500g', 120000, 80, 0], ['Foodstuffs', 'Beans (brown) 1kg', 220000, 30, 0],
  ['Cooking oil and spices', 'Vegetable oil 3L', 980000, 25, 1], ['Cooking oil and spices', 'Tomato paste 400g', 150000, 60, 0],
  ['Beverages', 'Bottled water 75cl (12 pack)', 240000, 50, 0], ['Beverages', 'Orange juice 1L', 180000, 3, 0],
  ['Meat, fish and frozen foods', 'Frozen chicken 1kg', 520000, 20, 1], ['Snacks and confectionery', 'Plantain chips', 60000, 100, 0],
  ['Toiletries and personal care', 'Bath soap (4 pack)', 160000, 45, 0], ['Cleaning products', 'Laundry detergent 1kg', 210000, 35, 0],
  ['Baby products', 'Baby diapers (size 3)', 750000, 15, 1], ['Baby products', 'Baby wipes 80 sheets', 130000, 0, 0],
  ['Household essentials', 'Toilet roll (10 pack)', 280000, 30, 0],
];
let n = 0;
for (const [cat, name, price, stock, featured] of samples) {
  const c = db.prepare('SELECT id FROM categories WHERE name = ?').get(cat);
  const sku = 'DEMO-' + name.replace(/[^A-Za-z0-9]+/g, '').slice(0, 12).toUpperCase();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-demo';
  let product = db.prepare('SELECT id FROM products WHERE sku = ?').get(sku);
  if (!product) {
    const result = db.prepare(`INSERT INTO products (sku, name, slug, category_id, price_kobo, stock, active, featured)
              VALUES (?,?,?,?,?,?,1,?)`).run(sku, name, slug, c ? c.id : null, price, stock, featured);
    product = { id: result.lastInsertRowid };
    n++;
  }
  const filename = `${slug.replace(/-demo$/, '').replace(/-$/, '')}.svg`;
  const source = path.join(__dirname, '..', 'public', 'img', 'products', filename);
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.copyFileSync(source, path.join(uploadsDir, filename));
  if (!db.prepare('SELECT 1 FROM product_images WHERE product_id = ? AND filename = ?').get(product.id, filename)) {
    db.prepare('INSERT INTO product_images (product_id, filename, sort_order) VALUES (?,?,0)').run(product.id, filename);
  }
}
console.log(`Added ${n} sample products with illustrations; ensured all sample products have an image.`);
