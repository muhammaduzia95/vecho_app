// Fills ONE store with sample products, customers, orders, reviews and videos so you can try the dashboard.
// Usage:  node scripts/seed-demo.mjs demo@vecho.pk "Demo-Pass-2026"
// Creates the merchant (active, Grow plan, 30 days) if the email doesn't exist. Refuses if the store already has products.
import { readFileSync } from 'node:fs';
import { randomBytes, scrypt as _scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import mysql from 'mysql2/promise';

const scrypt = promisify(_scrypt);
const [email, password] = process.argv.slice(2);
if (!email) { console.error('Usage: node scripts/seed-demo.mjs <email> [password]'); process.exit(1); }
const url = process.env.DATABASE_URL || readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)?.[1];
const c = await mysql.createConnection({ uri: url.trim() });

async function hash(pw) {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return ['scrypt', 16384, 8, 1, salt.toString('base64'), h.toString('base64')].join('$');
}

let [[m]] = await c.query('SELECT id FROM merchants WHERE email = ?', [email]);
if (!m) {
  if (!password || password.length < 12) { console.error('New store: give a password of at least 12 characters.'); process.exit(1); }
  const [r] = await c.query(`INSERT INTO merchants (owner_name, email, phone, store_slug, plan_id, cycle, status, plan_start, expires_at, password_hash)
    VALUES ('Ali Khan', ?, '03001112233', ?, 'grow', 'monthly', 'active', UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY), ?)`, [email, 'demo' + randomBytes(2).toString('hex'), await hash(password)]);
  m = { id: r.insertId };
  console.log('Created store', m.id);
}
const mid = m.id;
const [[{ n }]] = await c.query('SELECT COUNT(*) AS n FROM products WHERE merchant_id = ?', [mid]);
if (n > 0) { console.error('This store already has products. Nothing changed.'); process.exit(1); }

let seed = 7;
const rand = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rand() * a.length)];

const cats = {};
for (const [i, [name, desc]] of [['Men', 'Kurtas, shirts and shalwar kameez'], ['Women', 'Lawn, pret and shawls'], ['Footwear', 'Khussas, sandals and sneakers'], ['Accessories', 'Bags, scarves and more']].entries()) {
  const [r] = await c.query('INSERT INTO categories (merchant_id, name, slug, description, sort) VALUES (?, ?, ?, ?, ?)', [mid, name, name.toLowerCase(), desc, i]);
  cats[name] = r.insertId;
}
const P = [
  ['Linen shirt, sky blue', 'Men', 1999, 2499, 900, 46, [{ name: 'Size', values: ['S', 'M', 'L', 'XL'] }], 'Breathable linen shirt for Pakistani summers. Relaxed fit with a button-down collar.', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['Cotton kurta, white', 'Men', 2499, 0, 1100, 31, [{ name: 'Size', values: ['S', 'M', 'L', 'XL'] }], 'Everyday cotton kurta with side pockets and a band collar.', null],
  ['Lawn 3-piece suit', 'Women', 4500, 5200, 2300, 12, [{ name: 'Colour', values: ['Yellow', 'Mint', 'Peach'] }], 'Printed lawn shirt, dyed trouser and chiffon dupatta. Unstitched.', 'https://www.instagram.com/reel/C1a2b3c4d5e/'],
  ['Embroidered shawl', 'Women', 3490, 4200, 1600, 3, [], 'Warm wool-blend shawl with hand-finished embroidery on the border.', null],
  ['Handmade khussa', 'Footwear', 1890, 0, 800, 14, [{ name: 'Size', values: ['37', '38', '39', '40', '41'] }], 'Traditional leather khussa with thread work, made in Multan.', 'https://www.tiktok.com/@vechopk/video/7300000000000000000'],
  ['Leather sandals', 'Footwear', 2290, 0, 1000, 4, [{ name: 'Size', values: ['40', '41', '42', '43'] }], 'Peshawari-style leather sandals with a comfortable footbed.', null],
  ['Canvas tote bag', 'Accessories', 1490, 1890, 550, 27, [], 'Sturdy canvas tote with an inside zip pocket. Fits a 14" laptop.', null],
  ['Silk scarf', 'Accessories', 1290, 0, 500, 0, [], 'Soft printed silk scarf, 90 × 90 cm.', null],
  ['Shalwar kameez, charcoal', 'Men', 3990, 0, 1900, 18, [{ name: 'Size', values: ['M', 'L', 'XL'] }], 'Wash-and-wear shalwar kameez in charcoal grey.', null],
  ['Kids kurta set', 'Men', 1690, 0, 700, 22, [{ name: 'Age', values: ['2-3', '4-5', '6-7'] }], '', null, 'draft'],
];
const products = [];
for (const [name, cat, price, compare, cost, stock, opts, desc, video, status] of P) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
  const [r] = await c.query('INSERT INTO products (merchant_id, name, slug, description, category_id, price, compare_at, cost, sku, status, options, video_url) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    [mid, name, slug, desc, cats[cat], price, compare, cost, 'AKS-' + (products.length + 1), status || 'active', JSON.stringify(opts), video]);
  let combos = [{}];
  opts.forEach((o) => { const nx = []; combos.forEach((cc) => o.values.forEach((v) => nx.push({ ...cc, [o.name]: v }))); combos = nx; });
  const per = Math.floor(stock / combos.length), extra = stock - per * combos.length, vars = [];
  for (const [i, cc] of combos.entries()) {
    const title = Object.values(cc).join(' / ') || 'Default';
    const [v] = await c.query('INSERT INTO product_variants (product_id, merchant_id, title, options, price, stock, sort) VALUES (?,?,?,?,?,?,?)', [r.insertId, mid, title, JSON.stringify(cc), price, per + (i < extra ? 1 : 0), i]);
    vars.push({ id: v.insertId, title, price });
  }
  products.push({ id: r.insertId, name, vars, status: status || 'active' });
}
const people = [['Ayesha Malik', '03215556677', 'Lahore'], ['Usman Tariq', '03001234567', 'Karachi'], ['Sana Javed', '03339876543', 'Islamabad'], ['Hamza Ali', '03451122334', 'Rawalpindi'], ['Fatima Noor', '03124455667', 'Lahore'], ['Bilal Ahmed', '03017788990', 'Faisalabad'], ['Mariam Khan', '03223344556', 'Multan'], ['Zain Raza', '03466677889', 'Peshawar'], ['Hira Saeed', '03312233445', 'Karachi'], ['Omar Farooq', '03025566778', 'Gujranwala']];
const custs = [];
for (const [i, [name, phone, city]] of people.entries()) {
  const [r] = await c.query('INSERT INTO customers (merchant_id, name, phone, city, address, created_at) VALUES (?,?,?,?,?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY))', [mid, name, phone, city, `House ${10 + i * 7}, Street ${i + 2}, ${city}`, 90 - i * 5]);
  custs.push({ id: r.insertId, name, phone, city, address: `House ${10 + i * 7}, Street ${i + 2}, ${city}` });
}
const ST = ['delivered', 'delivered', 'delivered', 'delivered', 'shipped', 'shipped', 'confirmed', 'cancelled', 'returned'];
const active = products.filter((p) => p.status === 'active');
for (let i = 0; i < 40; i++) {
  const d = Math.floor(rand() * 30), cu = pick(custs);
  let st = d < 1 ? 'pending' : d < 3 ? (rand() < 0.5 ? 'confirmed' : 'pending') : d < 6 ? (rand() < 0.6 ? 'shipped' : 'confirmed') : pick(ST);
  const pay = rand() < 0.15 ? pick(['jazzcash', 'easypaisa']) : 'cod';
  const items = [];
  for (let k = 0; k < 1 + Math.floor(rand() * 2); k++) { const p = pick(active), v = pick(p.vars); if (!items.some((x) => x.v.id === v.id)) items.push({ p, v, qty: rand() < 0.2 ? 2 : 1 }); }
  const sub = items.reduce((a, x) => a + x.v.price * x.qty, 0), ship = sub >= 3000 ? 0 : 200;
  const payStatus = pay === 'cod' ? (st === 'delivered' ? 'paid' : 'unpaid') : (st === 'pending' ? 'awaiting' : 'paid');
  const courier = ['shipped', 'delivered', 'returned'].includes(st) ? pick(['Leopards', 'TCS', 'PostEx', 'M&P']) : '';
  const [r] = await c.query(`INSERT INTO orders (merchant_id, number, customer_id, name, phone, address, city, subtotal, shipping, total, payment_method, payment_status, payment_tid, status, courier, tracking, source, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, DATE_SUB(DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY), INTERVAL ? HOUR))`,
    [mid, 1001 + i, cu.id, cu.name, cu.phone, cu.address, cu.city, sub, ship, sub + ship, pay, payStatus, pay === 'cod' ? '' : String(1e10 + Math.floor(rand() * 9e9)).slice(0, 11), st, courier, courier ? 'LE' + Math.floor(1e8 + rand() * 9e8) : '', rand() < 0.2 ? pick(['WhatsApp', 'Instagram']) : 'Store', d, Math.floor(rand() * 20)]);
  for (const x of items) await c.query('INSERT INTO order_items (order_id, product_id, variant_id, name, variant, price, qty) VALUES (?,?,?,?,?,?,?)', [r.insertId, x.p.id, x.v.id, x.p.name, x.v.title, x.v.price, x.qty]);
  await c.query("INSERT INTO order_events (order_id, status, note, created_at) VALUES (?, 'pending', 'Order placed on the store', DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY))", [r.insertId, d]);
  const steps = { confirmed: ['confirmed'], shipped: ['confirmed', 'shipped'], delivered: ['confirmed', 'shipped', 'delivered'], returned: ['confirmed', 'shipped', 'returned'], cancelled: ['cancelled'] }[st] || [];
  for (const [j, e] of steps.entries()) await c.query('INSERT INTO order_events (order_id, status, note, created_at) VALUES (?,?,?, DATE_ADD(DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY), INTERVAL ? HOUR))', [r.insertId, e, { confirmed: 'Confirmed with customer on WhatsApp', shipped: 'Handed to ' + courier, delivered: 'Delivered. Cash collected', returned: 'Customer refused the parcel', cancelled: 'Customer did not answer' }[e], d, (j + 1) * 20]);
}
const R = [['Ayesha Malik', 'Lahore', 5, 'Fabric is really soft and the size was perfect. Delivered in 2 days.', 'approved'], ['Usman Tariq', 'Karachi', 4, 'Good quality, colour slightly lighter than the photo.', 'approved'], ['Sana Javed', 'Islamabad', 5, 'Ordered for Eid, everyone loved it!', 'pending'], ['Hamza Ali', 'Rawalpindi', 2, 'Took a week to arrive.', 'pending'], ['Fatima Noor', 'Lahore', 5, 'Second time ordering. Always on time.', 'approved']];
for (const [i, [name, city, rating, body, status]] of R.entries()) await c.query('INSERT INTO reviews (merchant_id, product_id, name, city, rating, body, status, created_at) VALUES (?,?,?,?,?,?,?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY))', [mid, active[i % active.length].id, name, city, rating, body, status, i * 3]);
for (const [i, [platform, u, title]] of [['instagram', 'https://www.instagram.com/reel/C1a2b3c4d5e/', 'Lawn collection try-on'], ['tiktok', 'https://www.tiktok.com/@vechopk/video/7300000000000000000', 'Packing an order'], ['youtube', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'Khussa making in Multan']].entries())
  await c.query('INSERT INTO social_videos (merchant_id, platform, url, title, sort) VALUES (?,?,?,?,?)', [mid, platform, u, title, i]);
await c.query("INSERT INTO discounts (merchant_id, code, type, value, min_order, uses, max_uses, ends_at) VALUES (?, 'EID20', 'percent', 20, 3000, 37, 200, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 5 DAY)), (?, 'WELCOME200', 'fixed', 200, 1500, 64, 0, NULL)", [mid, mid]);
console.log('Sample data added to store', mid);
await c.end();
