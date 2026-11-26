import 'server-only';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { UserError } from './action';

/* Order status rules, shared by single and bulk updates. */
export const FLOW: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'], shipped: ['delivered', 'returned'],
  delivered: ['returned'], cancelled: [], returned: [],
};

/** Change an order's status inside a transaction. Puts stock back on cancel/return. */
export async function changeStatus(c: PoolConnection, mid: number, orderId: number, to: string, extra: { courier?: string; tracking?: string; reason?: string } = {}) {
  const [rows] = await c.query<RowDataPacket[]>('SELECT id, number, status, payment_method FROM orders WHERE id = ? AND merchant_id = ? FOR UPDATE', [orderId, mid]);
  const o = rows[0];
  if (!o) throw new UserError('Order not found.');
  if (!FLOW[o.status]?.includes(to)) return false;
  const sets: string[] = ['status = ?']; const vals: unknown[] = [to];
  if (to === 'shipped') { sets.push('courier = ?', 'tracking = ?'); vals.push((extra.courier || '').slice(0, 40), (extra.tracking || '').slice(0, 60)); }
  if (to === 'delivered' && o.payment_method === 'cod') sets.push("payment_status = 'paid'");
  await c.query(`UPDATE orders SET ${sets.join(', ')} WHERE id = ?`, [...vals, orderId]);
  if (to === 'cancelled' || to === 'returned') {
    await c.query(`UPDATE product_variants v JOIN order_items oi ON oi.variant_id = v.id SET v.stock = v.stock + oi.qty WHERE oi.order_id = ? AND v.merchant_id = ?`, [orderId, mid]);
  }
  const note = { confirmed: 'Confirmed with customer', shipped: 'Handed to ' + (extra.courier || 'courier') + (extra.tracking ? ' · ' + extra.tracking : ''), delivered: o.payment_method === 'cod' ? 'Delivered. Cash collected' : 'Delivered', cancelled: 'Cancelled' + (extra.reason ? ': ' + extra.reason : ''), returned: 'Returned to store' + (extra.reason ? ': ' + extra.reason : '') }[to] || to;
  await c.query('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)', [orderId, to, note.slice(0, 300)]);
  return true;
}
