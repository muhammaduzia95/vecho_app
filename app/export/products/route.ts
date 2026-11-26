import { currentStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { csv } from '@/lib/csv';

export async function GET() {
  const s = await currentStore();
  if (!s || s.status !== 'active') return new Response('Not signed in', { status: 401 });
  const rows = await q<Record<string, unknown>>(
    `SELECT p.name, p.description, c.name AS category, p.status, v.title AS variant, v.price, p.compare_at, p.cost, v.stock, IF(v.sku <> '', v.sku, p.sku) AS sku, p.video_url
       FROM products p JOIN product_variants v ON v.product_id = p.id LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.merchant_id = ? ORDER BY p.id, v.sort, v.id`, [s.id]);
  const head = ['Name', 'Description', 'Category', 'Status', 'Variant', 'Price', 'Compare at', 'Cost', 'Stock', 'SKU', 'Video'];
  return new Response(csv([head, ...rows.map((r) => Object.values(r))]), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${s.slug}-products.csv"` } });
}
