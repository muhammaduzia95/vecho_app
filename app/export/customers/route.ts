import { currentStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { csv } from '@/lib/csv';

export async function GET() {
  const s = await currentStore();
  if (!s || s.status !== 'active') return new Response('Not signed in', { status: 401 });
  const rows = await q<Record<string, unknown>>(`SELECT c.name, c.phone, c.email, c.city, c.address, COUNT(o.id) AS orders, COALESCE(SUM(IF(o.status='delivered', o.total, 0)),0) AS spent
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE c.merchant_id = ? GROUP BY c.id ORDER BY c.name`, [s.id]);
  return new Response(csv([['Name', 'Phone', 'Email', 'City', 'Address', 'Orders', 'Spent'], ...rows.map((r) => Object.values(r))]), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${s.slug}-customers.csv"` } });
}
