import 'server-only';
import { q } from './db';

/* Read helpers used by several pages. Every query is limited to one store (merchant_id). */

export type OrderRow = { id: number; number: number; name: string; phone: string; city: string; total: number; status: string; payment_method: string; payment_status: string; source: string; created_at: Date; items: number };

export async function salesByDay(mid: number, days: number) {
  const rows = await q<{ d: string; v: number; n: number }>(
    `SELECT DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:00'), '%Y-%m-%d') AS d, SUM(total) AS v, COUNT(*) AS n
       FROM orders WHERE merchant_id = ? AND status <> 'cancelled' AND created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)
      GROUP BY d`, [mid, days]);
  const map = new Map(rows.map((r) => [r.d, r]));
  const out: { l: string; full: string; v: number; n: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const t = new Date(Date.now() + 5 * 3600000 - i * 86400000);
    const key = t.toISOString().slice(0, 10);
    const r = map.get(key);
    const lbl = new Date(key + 'T12:00:00Z');
    out.push({ l: lbl.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), full: lbl.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) + ' · ' + (r ? Number(r.n) : 0) + ' orders', v: r ? Number(r.v) : 0, n: r ? Number(r.n) : 0 });
  }
  return out;
}

export async function topProducts(mid: number, days: number, limit = 8) {
  return q<{ id: number; name: string; image: string | null; qty: number; rev: number }>(
    `SELECT p.id, p.name, (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image, SUM(oi.qty) AS qty, SUM(oi.qty * oi.price) AS rev
       FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
      WHERE o.merchant_id = ? AND o.status <> 'cancelled' AND o.created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)
      GROUP BY p.id ORDER BY rev DESC LIMIT ?`, [mid, days, limit]);
}

export const ORDER_LIST_SQL = `SELECT o.id, o.number, o.name, o.phone, o.city, o.total, o.status, o.payment_method, o.payment_status, o.source, o.created_at,
  (SELECT COALESCE(SUM(qty),0) FROM order_items WHERE order_id = o.id) AS items FROM orders o`;

export async function categoriesOf(mid: number) {
  return q<{ id: number; name: string; slug: string }>('SELECT id, name, slug FROM categories WHERE merchant_id = ? ORDER BY sort, name', [mid]);
}
export async function pagesOf(mid: number) {
  return q<{ slug: string; title: string; kind: string }>('SELECT slug, title, kind FROM store_pages WHERE merchant_id = ? ORDER BY kind, title', [mid]);
}
export async function productsBrief(mid: number) {
  return q<{ id: number; name: string; slug: string; price: number; status: string }>('SELECT id, name, slug, price, status FROM products WHERE merchant_id = ? ORDER BY name', [mid]);
}

export async function plansList() {
  return q<{ id: string; name: string; monthly: number; yearly: number; staff_accounts: number; ai_usage: string; featured: number }>('SELECT id, name, monthly, yearly, staff_accounts, ai_usage, featured FROM plans WHERE active = 1 ORDER BY sort, monthly');
}
