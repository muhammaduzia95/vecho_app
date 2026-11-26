import { notFound } from 'next/navigation';
import { requireStore } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { categoriesOf } from '@/lib/data';
import { aiEnabled } from '@/lib/ai';
import { Badge, PageHead } from '@/components/ui';
import { ActionButton } from '@/components/client';
import ProductForm, { type ProductData } from '@/components/ProductForm';
import Icon from '@/components/Icon';
import { deleteProductsAction, duplicateProductAction } from '@/app/actions/products';
import { aiLimit } from '@/app/actions/studio';

export const metadata = { title: 'Product' };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStore();
  const raw = (await params).id;
  const isNew = raw === 'new';
  let p: ProductData = { id: 0, name: '', slug: '', description: '', short_description: '', seo_tags: '', category_id: null, price: 0, compare_at: 0, cost: 0, sku: '', status: 'active', track_stock: true, weight: 0.5, options: [], variants: [{ title: 'Default', options: {}, price: 0, stock: 0, sku: '' }], images: [], tags: '', video_url: '', seo_title: '', seo_desc: '' };
  let sold = 0, reviews = { n: 0, avg: 0 };
  if (!isNew) {
    const r = await one<Record<string, unknown>>('SELECT * FROM products WHERE id = ? AND merchant_id = ?', [Number(raw), s.id]);
    if (!r) notFound();
    const vars = await q<{ id: number; title: string; options: string; price: number; stock: number; sku: string }>('SELECT id, title, options, price, stock, sku FROM product_variants WHERE product_id = ? ORDER BY sort, id', [r.id]);
    const imgs = await q<{ url: string; file_key: string }>('SELECT url, file_key FROM product_images WHERE product_id = ? ORDER BY sort, id', [r.id]);
    const parse = <T,>(v: unknown, d: T): T => { try { return JSON.parse(String(v || '')) as T; } catch { return d; } };
    p = { id: Number(r.id), name: String(r.name), slug: String(r.slug), description: String(r.description || ''), short_description: String(r.short_description || ''), seo_tags: String(r.seo_tags || ''), category_id: (r.category_id as number) || null, price: Number(r.price), compare_at: Number(r.compare_at), cost: Number(r.cost), sku: String(r.sku), status: String(r.status), track_stock: !!r.track_stock, weight: Number(r.weight), options: parse(r.options, []), variants: vars.map((v) => ({ id: v.id, title: v.title, options: parse(v.options, {}), price: v.price, stock: v.stock, sku: v.sku })), images: imgs.map((i) => ({ url: i.url, key: i.file_key })), tags: String(r.tags || ''), video_url: String(r.video_url || ''), seo_title: String(r.seo_title), seo_desc: String(r.seo_desc) };
    sold = Number((await one<{ n: number }>("SELECT COALESCE(SUM(oi.qty),0) AS n FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.product_id = ? AND o.status <> 'cancelled'", [p.id]))?.n || 0);
    const rv = await one<{ n: number; avg: number }>("SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE product_id = ? AND status = 'approved'", [p.id]);
    reviews = { n: Number(rv?.n || 0), avg: Number(rv?.avg || 0) };
  }
  const cats = await categoriesOf(s.id);
  const aiOn = (await aiEnabled()) && (await aiLimit(s.aiUsage)) > 0;
  return (
    <>
      <PageHead back={{ href: '/products', label: 'Products' }} title={isNew ? 'Add product' : <>{p.name} <Badge s={p.status} /></>}
        sub={isNew ? 'Fill in the basics. You can change everything later.' : `${sold} sold${reviews.n ? ` · ★ ${reviews.avg.toFixed(1)} from ${reviews.n} review${reviews.n === 1 ? '' : 's'}` : ''}`}
        actions={isNew ? null : <>
          <a className="btn btn-secondary" target="_blank" rel="noopener" href={s.url + '/products/' + p.slug}><Icon name="eye" size={16} />View</a>
          <ActionButton action={duplicateProductAction} fields={{ id: p.id }} className="btn btn-secondary"><Icon name="copy" size={16} />Duplicate</ActionButton>
          <ActionButton action={deleteProductsAction} fields={{ ids: p.id, back: 1 }} className="btn btn-danger" confirm={`Delete ${p.name}? Past orders keep their details.`}><Icon name="trash" size={16} />Delete</ActionButton>
        </>} />
      <ProductForm key={p.id} p={p} categories={cats} aiOn={aiOn} storeUrl={s.url} />
    </>
  );
}
