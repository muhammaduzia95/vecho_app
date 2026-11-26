import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { Badge, Empty, PageHead, Tabs, Thumb } from '@/components/ui';
import { ActionButton, ActionForm, Submit } from '@/components/client';
import Icon from '@/components/Icon';
import { setStockAction } from '@/app/actions/catalog';

export const metadata = { title: 'Inventory' };

export default async function Inventory({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStore();
  const sp = await searchParams;
  const f = ['low', 'out'].includes(sp.filter || '') ? sp.filter! : 'all', qs = (sp.q || '').trim().toLowerCase();
  const low = (await getSettings(s.id, 'notifications')).lowStockAt;
  const all = await q<{ id: number; pid: number; name: string; title: string; stock: number; sku: string; psku: string; image: string | null }>(
    `SELECT v.id, p.id AS pid, p.name, v.title, v.stock, v.sku, p.sku AS psku, (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
       FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.merchant_id = ? AND p.track_stock = 1 ORDER BY v.stock, p.name, v.sort`, [s.id]);
  const m = (x: (typeof all)[0], k: string) => k === 'all' || (k === 'out' ? x.stock <= 0 : x.stock > 0 && x.stock <= low);
  const rows = all.filter((x) => m(x, f) && (!qs || (x.name + ' ' + x.sku + ' ' + x.psku).toLowerCase().includes(qs)));
  return (
    <>
      <PageHead title="Inventory" sub={<>Stock for every product and variant. Low stock is {low} or fewer (<Link href="/settings/notifications">change</Link>). To edit many at once use <Link href="/products/bulk">Bulk edit</Link>.</>} />
      <section className="card">
        <div className="toolbar"><Tabs base="/inventory" param="filter" current={f} items={[['all', 'All'], ['low', 'Low stock'], ['out', 'Sold out']].map(([k, l]) => [k, l, all.filter((x) => m(x, k)).length] as [string, string, number])} />
          <form method="get" className="filters">{f !== 'all' ? <input type="hidden" name="filter" value={f} /> : null}<label className="search"><span className="sr-only">Search</span><Icon name="search" size={16} /><input type="search" name="q" defaultValue={sp.q} placeholder="Product or SKU" /></label></form></div>
        {rows.length ? <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Status</th><th className="num">In stock</th><th>Adjust</th></tr></thead><tbody>
          {rows.map((x) => <tr key={x.id}>
            <td><div className="cell-prod"><Thumb url={x.image} name={x.name} /><div><Link className="strong" style={{ color: 'var(--ink)', textDecoration: 'none' }} href={'/products/' + x.pid}>{x.name}</Link>{x.title !== 'Default' ? <span className="sub">{x.title}</span> : null}</div></div></td>
            <td className="faint small">{x.sku || x.psku}</td>
            <td>{x.stock <= 0 ? <Badge s="cancelled">Sold out</Badge> : x.stock <= low ? <Badge s="pending">Low</Badge> : <Badge s="active">In stock</Badge>}</td>
            <td className="num strong">{x.stock}</td>
            <td><div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <ActionButton action={setStockAction} fields={{ variant: x.id, mode: 'add', n: -1 }} label="Remove one">−</ActionButton>
              <ActionForm action={setStockAction} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><input type="hidden" name="variant" value={x.id} /><input type="hidden" name="mode" value="set" />
                <input name="n" type="number" min={0} defaultValue={x.stock} key={x.stock} aria-label={'Stock for ' + x.name + ' ' + x.title} style={{ width: 72, height: 32, border: '1px solid var(--border-strong)', borderRadius: 6, padding: '0 8px' }} /><Submit className="btn btn-secondary btn-sm">Set</Submit></ActionForm>
              <ActionButton action={setStockAction} fields={{ variant: x.id, mode: 'add', n: 1 }} label="Add one">+</ActionButton>
            </div></td></tr>)}
        </tbody></table></div> : <Empty icon="inventory" title={f === 'all' ? 'No tracked products' : 'All good. Nothing ' + (f === 'low' ? 'low on stock' : 'sold out')} />}
      </section>
    </>
  );
}
