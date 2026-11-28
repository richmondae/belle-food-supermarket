# Belle Food & Supermarket

Your own online supermarket. You run the server and you own the data: no Supabase, no monthly database bill.

- **Website for customers:** browse, search, cart, checkout and track orders in a polished red-and-white layout that works on phones and desktops.
- **Admin for you:** change prices in one click, add products with photos, manage stock, categories, orders and store settings.
- **Customer accounts:** customers can register, sign in, sign out, and see orders placed while signed in. Guest checkout remains available.
- **Ask Belle:** a shopping helper that suggests products from your shop (simple search, or real AI if you add a key).
- **Built with:** Node.js, Express and SQLite (one database file), plus plain HTML, CSS and JavaScript pages.

## 1. Run it on your computer

1. Install **Node.js 20 or newer** (nodejs.org, the "LTS" version).
2. Open this folder in VS Code, then open the terminal (`Ctrl+` ` ` ` ` or **Terminal > New Terminal**).
3. Install the pieces (once):
   ```
   npm install
   ```
4. Create your admin login (once). You choose the username and a password of at least 10 characters:
   ```
   npm run create-admin
   ```
5. Start the shop:
   ```
   npm start
   ```
6. Open **http://localhost:3000** for the shop and **http://localhost:3000/admin** to log in as admin.

While working on the code you can use `npm run dev` instead. It restarts the server every time you save a server file.

### Static preview with VS Code Live Server

Open `public/index.html` and choose **Open with Live Server**. The static preview includes sample products and a browser-local cart and demo order flow so the pages can be explored without Node.js. It does not send orders to the store, and its sample data is not shared with customers or the admin. Product management, staff login, customer accounts, and real order processing still require the Node.js server (`npm start`).

### Share a preview on Vercel

This repository includes `vercel.json` to publish the `public/` folder as a static preview. In Vercel, import `richmondae/belle-food-supermarket` from GitHub and deploy with the **Other** framework preset. Vercel will provide a shareable `*.vercel.app` preview URL. The preview uses sample products and browser-local demo data; customer authentication, staff login, and saved orders require the Node.js server and are not available in this static deployment.

Optional: `npm run demo-data` adds 14 sample products so you can see how the shop looks.
`npm run demo-data -- --remove` takes them away again. The shop starts with no products, as you asked.

## 2. Using the admin (http://localhost:3000/admin)

| I want to... | Do this |
|---|---|
| Change a price | **Prices and stock**, click the price, type the new naira amount, press Enter. A change of more than 50% asks you to confirm, to catch typing mistakes. |
| Add stock or remove stock | In the **Add / remove stock** box type `+20` or `-3` and press Enter. |
| Add a product | **Add product**, fill in the form, choose pictures, press **Add product**. |
| Hide a product | Switch it from **Live** to **Draft** (customers cannot see drafts). |
| Edit a product or its pictures | **Prices and stock**, then **Edit**. |
| Handle an order | **Orders**, click **Open**, then press the next step (Confirmed, Being packed, Out for delivery or Ready for pickup, Completed). Tick **Payment received** when the money arrives. Cancelling puts the items back in stock. |
| Change delivery fee, bank details, phone number, announcement bar | **Store settings**. |
| Add or rename categories | **Categories**. |

Money rules the shop follows: prices always come from your database (a customer cannot change a price from their browser),
stock goes down the moment an order is placed, and it goes back up if you cancel the order.

## 3. Where to change things

| To change... | Edit this file |
|---|---|
| Typography, red and white palette, responsive layout and component styles | `public/css/styles.css` (design tokens are at the top) |
| Logo | replace the pictures in `public/img/` (keep the same names) |
| Homepage layout | `public/js/home.js` (the wording itself is in admin, **Store settings**) |
| Shop page | `public/js/shop.js` |
| Product card (used everywhere) | `productCardHTML` in `public/js/common.js` |
| Product page | `public/js/product.js` |
| Checkout form | `public/js/checkout.js` |
| Cart panel | `public/js/cart.js` |
| Ask Belle chat | `public/js/chat.js` (screen) and `src/routes/ai.js` (answers) |
| Admin screens | `public/js/admin.js` |
| Database tables | `src/db.js` |
| Customer rules (ordering, tracking) | `src/routes/public.js` |
| Admin rules | `src/routes/admin.js` |
| Server settings | `server.js` and `.env` |

## 4. Settings file (.env)

Copy `.env.example` to `.env` to change the port or switch on options. Never share `.env`.

- **Real AI for Ask Belle (optional):** put your key in `ANTHROPIC_API_KEY=`. You pay Anthropic for usage. Without a key the helper uses simple keyword search, so it works either way, and it can only suggest products that are in your shop.

## 5. Putting it on the internet

You need a host that runs Node.js **and keeps files between restarts** (your database file and product pictures live on disk).

**Free option:** Oracle Cloud Always Free offers eligible VM compute and block storage that can keep this app's SQLite database and uploaded product photos. Oracle currently lists a free allowance equivalent to up to 2 OCPUs and 12 GB RAM for an Ampere A1 VM, plus up to 200 GB of block storage. The free capacity is limited to your account's home region and can be temporarily unavailable. Oracle requires a credit or eligible debit card for identity verification and may place a temporary authorization hold. Oracle may reclaim Always Free instances that meet its idle thresholds, so keep regular backups. See [Oracle's Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) and [Free Tier FAQ](https://www.oracle.com/cloud/free/faq/) for current limits and terms.

This option needs more manual setup than an app platform: create an Ubuntu VM, install Node.js 22, clone this repository, configure HTTPS, and run it as a service. Keep the database and uploads on the VM's persistent boot or block volume. Do not use a host whose filesystem is erased on sleep or restart.

1. Upload this folder (not `node_modules`, not `.env`) and run `npm install`, `npm run create-admin`, `npm start`.
2. Put the site behind **https** (your host usually does this for you). Then set in `.env`: `COOKIE_SECURE=1` and, if you are behind a proxy, `TRUST_PROXY=1`.
3. If the disk is somewhere else, set `DB_PATH` and `UPLOAD_DIR` in `.env` to folders on the persistent disk.

**Backups:** copy `data/belle.db` and the `uploads/` folder somewhere safe regularly. That is your whole shop.

## 6. Safety built in

Passwords are stored scrambled (bcrypt); admin login is limited to 10 tries per 15 minutes; forged requests from other websites are blocked;
all text is escaped before it is shown; uploads must be real JPG, PNG, WebP or GIF pictures under 5 MB; searching cannot be used to attack the database;
every admin price change is written to a log table (`audit_log`); customers can see an order only with the order number plus their phone number or email.

## 7. Checked so far

- `npm test` runs 50 checks on the server: logging in, adding products with pictures, refused fake pictures, price changes and the log, stock, overselling, orders (price taken from the server, delivery fee, pickup), tracking, status steps, cancelling, deleting rules, settings, and Ask Belle.
- I also clicked through the whole website in a simulated browser against the real server: 48 checks covering the shop, cart, checkout, tracking, light/dark mode, Ask Belle and every admin screen. All passed.
- I have **not** been able to view it in a real browser on a real phone, and I did not test the optional real-AI key. Your first run is the real test. Tell me anything that looks wrong.

## 8. Not built yet

- **Online card payments** (for example Paystack). For now customers choose pay on delivery or bank transfer, and you tick "Payment received" yourself.
- **Saved customer addresses and password reset emails.** Account order history is available for orders placed while signed in; guest orders can still be tracked with the order number and phone number.
- **Email or SMS messages** to customers, delivery zones with different fees (there is one delivery fee), and more than one admin screen for staff accounts (you can add more logins with `npm run create-admin`).
