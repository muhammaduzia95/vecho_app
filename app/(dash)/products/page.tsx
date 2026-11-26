import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { categoriesOf } from '@/lib/data';
import { getSettings } from '@/lib/settings';
import { Empty, PageHead, Tabs } from '@/components/ui';
import { AutoSubmitSelect, FormModal } from '@/components/client';
import ProductsTable from '@/components/ProductsTable';
import Icon from '@/components/Icon';
import { importProductsAction } from '@/app/actions/products';

export const metadata = { title: 'Products' };

export default async function Products({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStore();
  const sp = await searchParams;
  const tab = ['active', 'draft', 'low'].includes(sp.tab || '') ? sp.tab! : 'all';
  const qs = (sp.q || '').trim().slice(0, 60), cat = Number(sp.cat) || 0;
  const low = (await getSettings(s.id, 'notifications')).lowStockAt;
  const cats = await categoriesOf(s.id);
  const all = await q<{ id: number; name: string; sku: string; status: string; price: number; compare_at: number; stock: number; variants: number; track_stock: number; category: string | null; category_id: number | null; image: string | null; video_url: string | null }>(
    `SELECT p.id, p.name, p.sku, p.status, p.price, p.compare_at, p.track_stock, p.category_id, c.name AS category, p.video_url,
            (SELECT COALESCE(SUM(stock),0) FROM product_variants v WHERE v.product_id = p.id) AS stock,
            (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id) AS variants,
            (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
       FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.merchant_id = ? ORDER BY p.created_at DESC, p.id DESC`, [s.id]);
  all.forEach((p) => { p.stock = Number(p.stock); p.variants = Number(p.variants); });
  const match = (p: (typeof all)[0], t: string) => t === 'all' || (t === 'low' ? p.status === 'active' && !!p.track_stock && p.stock <= low : p.status === t);
  const rows = all.filter((p) => match(p, tab) && (!cat || p.category_id === cat) && (!qs || (p.name + ' ' + p.sku).toLowerCase().includes(qs.toLowerCase())));
  const keep = new URLSearchParams(Object.entries({ q: qs, cat: cat ? String(cat) : '' }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHead title="Products" sub="Everything you sell. Draft products are hidden from your store." actions={<>
        <FormModal button={<><Icon name="upload" size={16} />Import</>} buttonClass="btn btn-secondary" title="Import products" action={importProductsAction} submit="Import">
          <p className="muted">Upload a CSV with these columns: <b>Name, Price</b> and optional <b>Description, Category, Status, Compare at, Cost, Stock, SKU, Video</b>. Tip: export first to get a ready template.</p>
          <div className="field"><label htmlFor="csvf">CSV file</label><input type="file" id="csvf" name="file" accept=".csv,text/csv" required /></div>
        </FormModal>
        <a className="btn btn-secondary" href="/export/products"><Icon name="download" size={16} />Export</a>
        <Link className="btn btn-secondary" href="/products/bulk"><Icon name="edit" size={16} />Bulk edit</Link>
        <Link className="btn btn-primary" href="/products/new"><Icon name="plus" size={16} />Add product</Link></>} />
      <section className="card">
        <div className="toolbar">
          <Tabs base="/products" current={tab} extra={keep} items={[['all', 'All'], ['active', 'Active'], ['draft', 'Draft'], ['low', 'Low stock']].map(([k, l]) => [k, l, all.filter((p) => match(p, k)).length] as [string, string, number])} />
          <form className="filters" method="get">{tab !== 'all' ? <input type="hidden" name="tab" value={tab} /> : null}
            <label className="search"><span className="sr-only">Search products</span><Icon name="search" size={16} /><input type="search" name="q" defaultValue={qs} placeholder="Search products" /></label>
            <AutoSubmitSelect name="cat" defaultValue={cat || ''} aria-label="Category"><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</AutoSubmitSelect></form>
        </div>
        {rows.length ? <ProductsTable rows={rows} low={low} categories={cats} /> : <Empty icon="products" title={all.length ? 'No products found' : 'Add your first product'} text={all.length ? 'Try a different search or filter.' : 'Add photos, a price and stock to start selling.'} action={<Link className="btn btn-primary btn-sm" href="/products/new">Add product</Link>} />}
        <div className="pager"><span>{rows.length} product{rows.length === 1 ? '' : 's'}</span></div>
      </section>
    </>
  );
}
