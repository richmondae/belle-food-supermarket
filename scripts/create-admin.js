// Make (or reset) an admin login:   npm run create-admin
require('dotenv').config();
const readline = require('readline');
const { db } = require('../src/db');
const { hashPassword } = require('../src/auth');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((r) => rl.question(q, r));

(async () => {
  const username = (process.argv[2] || (await ask('Admin username (e.g. richmond): '))).trim().toLowerCase();
  const password = process.argv[3] || (await ask('Password (at least 10 characters): '));
  rl.close();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) { console.error('Username: 3 to 30 letters, numbers, dots or dashes.'); process.exit(1); }
  if (password.length < 10) { console.error('Password must be at least 10 characters.'); process.exit(1); }
  const hash = hashPassword(password);
  const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(username);
  if (existing) {
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hash, existing.id);
    db.prepare('DELETE FROM sessions WHERE admin_id = ?').run(existing.id);
    console.log(`Password updated for "${username}". Existing sessions were signed out.`);
  }
  else { db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(username, hash); console.log(`Admin "${username}" created. Open /admin to log in.`); }
})();
