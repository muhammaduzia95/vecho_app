import { currentStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { csv } from '@/lib/csv';

export async function GET(req: Request) {
  const s = await currentStore();
  if (!s || s.status !== 'active') return new Response('Not signed in', { status: 401 });
  const u = new URL(req.url);
  const where = ['o.merchant_id = ?'], args: unknown[] = [s.id];
  const tab = u.searchParams.get('tab'); if (tab) { where.push('o.status = ?'); args.push(tab); }
  const city = u.searchParams.get('city'); if (city) { where.push('o.city = ?'); args.push(city); }
  if (u.searchParams.get('pay') === 'awaiting') where.push("o.payment_status = 'awaiting'");
  const qs = (u.searchParams.get('q') || '').trim(); if (qs) { where.push('(o.name LIKE ? OR o.phone LIKE ?)'); args.push('%' + qs + '%', '%' + qs + '%'); }
  const rows = await q<Record<string, unknown>>(
    `SELECT o.number, DATE_FORMAT(CONVERT_TZ(o.created_at,'+00:00','+05:00'),'%Y-%m-%d %H:%i') AS date, o.name, o.phone, o.city, o.address, o.landmark,
            (SELECT GROUP_CONCAT(CONCAT(qty, ' x ', name, IF(variant <> 'Default', CONCAT(' (', variant, ')'), '')) SEPARATOR '; ') FROM order_items WHERE order_id = o.id) AS items,
            o.subtotal, o.shipping, o.discount, o.total, o.payment_method, o.payment_status, o.status, o.courier, o.tracking, o.customer_note
       FROM orders o WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC LIMIT 5000`, args);
  const head = ['Order', 'Date', 'Customer', 'Phone', 'City', 'Address', 'Landmark', 'Items', 'Subtotal', 'Delivery', 'Discount', 'Total', 'Payment', 'Payment status', 'Status', 'Courier', 'Tracking', 'Note'];
  return new Response(csv([head, ...rows.map((r) => Object.values(r))]), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${s.slug}-orders.csv"` } });
}
