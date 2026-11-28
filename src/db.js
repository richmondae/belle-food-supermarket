// Database: one SQLite file. No separate database server to install or pay for.
const path = require('path');
const fs = require('fs');
let Database = require('better-sqlite3');
let useNodeSqlite = false;
try {
  // Node 22.5+ includes a synchronous SQLite driver, so local setup does not
  // depend on a Visual Studio C++ toolchain to compile a native addon.
  Database = require('node:sqlite').DatabaseSync;
  useNodeSqlite = true;
} catch (e) { /* Keep better-sqlite3 as the fallback on older supported Node versions. */ }

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'belle.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
if (useNodeSqlite) {
  db.pragma = (setting) => {
    const [name, value] = setting.split('=');
    return db.prepare(`PRAGMA ${name.trim()} = ${value.trim()}`).get();
  };
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
}
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Money is stored as whole KOBO (₦1,500 = 150000) so there are no decimal rounding errors.
db.exec(`
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  brand TEXT,
  unit TEXT NOT NULL DEFAULT 'each',
  pack_size TEXT,
  price_kobo INTEGER NOT NULL CHECK (price_kobo >= 0),
  compare_at_kobo INTEGER CHECK (compare_at_kobo IS NULL OR compare_at_kobo > price_kobo),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock INTEGER NOT NULL DEFAULT 5 CHECK (low_stock >= 0),
  active INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS products_category_idx ON products(category_id, active);

CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  change INTEGER NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  order_id INTEGER,
  admin_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  fulfilment TEXT NOT NULL CHECK (fulfilment IN ('delivery','pickup')),
  address TEXT,
  notes TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cod','transfer')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid')),
  subtotal_kobo INTEGER NOT NULL,
  delivery_fee_kobo INTEGER NOT NULL,
  total_kobo INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status, created_at);

-- A copy of name/price at the time of purchase, so old orders stay correct when you change prices later
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  unit_price_kobo INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total_kobo INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_sessions (
  token_hash TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS customer_sessions_customer_idx ON customer_sessions(customer_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  admin_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Add the optional account link to existing order tables without disturbing guest orders.
const orderColumns = new Set(db.prepare('PRAGMA table_info(orders)').all().map((column) => column.name));
if (!orderColumns.has('customer_id')) {
  db.exec('ALTER TABLE orders ADD COLUMN customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL');
}
db.exec('CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id, created_at)');

const DEFAULT_SETTINGS = {
  store_name: 'Belle Food & Supermarket',
  phone: '',
  email: '',
  address: '',
  hero_title: 'Good food, delivered to your door.',
  hero_text: 'Shop groceries, drinks, baby items and household essentials from Belle.',
  announcement: '',
  delivery_fee_kobo: '150000',
  free_delivery_above_kobo: '2000000',
  pickup_enabled: '1',
  cod_enabled: '1',
  transfer_enabled: '1',
  bank_details: '',
};
const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(k, v);

const defaultCategories = [
  'Foodstuffs', 'Cooking oil and spices', 'Fruits and vegetables', 'Meat, fish and frozen foods',
  'Bread, dairy and breakfast', 'Beverages', 'Snacks and confectionery', 'Toiletries and personal care',
  'Cleaning products', 'Baby products', 'Household essentials', 'Stationery and general',
];
if (db.prepare('SELECT COUNT(*) AS n FROM categories').get().n === 0) {
  const ins = db.prepare('INSERT INTO categories (name, slug, sort_order) VALUES (?, ?, ?)');
  defaultCategories.forEach((name, i) =>
    ins.run(name, name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), i + 1));
}

function getSettings() {
  const out = {};
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = r.value;
  return out;
}

module.exports = { db, getSettings, DEFAULT_SETTINGS };
