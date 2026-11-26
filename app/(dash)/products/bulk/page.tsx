import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { categoriesOf } from '@/lib/data';
import { Empty, PageHead } from '@/components/ui';
import BulkEditor from '@/components/BulkEditor';

export const metadata = { title: 'Bulk edit products' };

export default async function Bulk({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const s = await requireStore();
  const list = String((await searchParams).ids || '').split(',').map(Number).filter((n) => n > 0).slice(0, 300);
  const prods = await q<{ id: number; name: string; image: string | null; status: string; category_id: number | null; compare_at: number; cost: number }>(
    `SELECT p.id, p.name, p.status, p.category_id, p.compare_at, p.cost, (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
       FROM products p WHERE p.merchant_id = ? ${list.length ? 'AND p.id IN (?)' : ''} ORDER BY p.name LIMIT 300`, list.length ? [s.id, list] : [s.id]);
  const vars = prods.length ? await q<{ id: number; product_id: number; title: string; price: number; stock: number; sku: string }>('SELECT id, product_id, title, price, stock, sku FROM product_variants WHERE product_id IN (?) ORDER BY sort, id', [prods.map((p) => p.id)]) : [];
  const data = prods.map((p) => ({ ...p, variants: vars.filter((v) => v.product_id === p.id).map(({ product_id: _p, ...v }) => { void _p; return v; }) }));
  return (
    <>
      <PageHead back={{ href: '/products', label: 'Products' }} title="Bulk edit" sub={list.length ? `Editing ${data.length} selected product${data.length === 1 ? '' : 's'}.` : `Editing all products${data.length === 300 ? ' (first 300)' : ''}. Select products on the Products page to edit only some.`} />
      {data.length ? <BulkEditor products={data} categories={await categoriesOf(s.id)} /> : <div className="card"><Empty icon="products" title="No products to edit" action={<Link className="btn btn-primary btn-sm" href="/products/new">Add product</Link>} /></div>}
    </>
  );
}
