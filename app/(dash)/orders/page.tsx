import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { ORDER_LIST_SQL, type OrderRow } from '@/lib/data';
import { CITIES, ORDER_LABEL, rs } from '@/lib/format';
import { Empty, PageHead, Tabs } from '@/components/ui';
import { AutoSubmitSelect } from '@/components/client';
import OrdersTable from '@/components/OrdersTable';
import Icon from '@/components/Icon';

export const metadata = { title: 'Orders' };
const TABS = ['all', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'];
const PER = 50;

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStore();
  const sp = await searchParams;
  const tab = TABS.includes(sp.tab || '') ? sp.tab! : 'all';
  const qs = (sp.q || '').trim().slice(0, 60), city = sp.city || '', pay = sp.pay === 'awaiting' ? 'awaiting' : '', page = Math.max(1, Number(sp.page) || 1);
  const where = ['o.merchant_id = ?'], args: unknown[] = [s.id];
  if (tab !== 'all') { where.push('o.status = ?'); args.push(tab); }
  if (city) { where.push('o.city = ?'); args.push(city); }
  if (pay) where.push("o.payment_status = 'awaiting' AND o.status NOT IN ('cancelled','returned')");
  if (qs) { const n = qs.replace(/^#/, ''); where.push('(o.number = ? OR o.name LIKE ? OR o.phone LIKE ?)'); args.push(/^\d+$/.test(n) ? Number(n) : -1, '%' + qs + '%', '%' + qs.replace(/\D/g, '').replace(/^92/, '0') + '%'); }
  const counts = await q<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM orders WHERE merchant_id = ? GROUP BY status', [s.id]);
  const cnt = (t: string) => (t === 'all' ? counts.reduce((a, c) => a + Number(c.n), 0) : Number(counts.find((c) => c.status === t)?.n || 0));
  const rows = await q<OrderRow>(ORDER_LIST_SQL + ' WHERE ' + where.join(' AND ') + ' ORDER BY o.created_at DESC LIMIT ? OFFSET ?', [...args, PER + 1, (page - 1) * PER]);
  const more = rows.length > PER;
  const keep = new URLSearchParams(Object.entries({ q: qs, city, pay }).filter(([, v]) => v) as [string, string][]).toString();
  const exportQs = new URLSearchParams(Object.entries({ tab: tab === 'all' ? '' : tab, q: qs, city, pay }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <PageHead title="Orders" sub="Orders from your store, WhatsApp and Instagram." actions={<><a className="btn btn-secondary" href={'/export/orders' + (exportQs ? '?' + exportQs : '')}><Icon name="download" size={16} />Export</a><Link className="btn btn-primary" href="/orders/new"><Icon name="plus" size={16} />Create order</Link></>} />
      {pay ? <div className="notice warn"><span>Showing orders with a JazzCash / Easypaisa / bank payment to check.</span><Link href="/orders" className="btn btn-secondary btn-sm">Show all</Link></div> : null}
      <section className="card">
        <div className="toolbar">
          <Tabs base="/orders" current={tab} extra={keep} items={TABS.map((t) => [t, t === 'all' ? 'All' : ORDER_LABEL[t], cnt(t)] as [string, string, number])} />
          <form className="filters" method="get">
            {tab !== 'all' ? <input type="hidden" name="tab" value={tab} /> : null}
            {pay ? <input type="hidden" name="pay" value={pay} /> : null}
            <label className="search"><span className="sr-only">Search orders</span><Icon name="search" size={16} /><input type="search" name="q" defaultValue={qs} placeholder="Order #, name or phone" /></label>
            <AutoSubmitSelect name="city" defaultValue={city} aria-label="City"><option value="">All cities</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</AutoSubmitSelect>
          </form>
        </div>
        {rows.length ? <OrdersTable rows={rows.slice(0, PER).map((r) => ({ ...r, total: Number(r.total), items: Number(r.items), created_at: new Date(r.created_at).toISOString() }))} />
          : <Empty icon="orders" title="No orders here" text={qs || city ? 'Try a different search or city.' : 'Orders show up here as soon as customers check out.'} />}
        <div className="pager"><span>Page {page}{rows.length ? ` · ${Math.min(rows.length, PER)} orders · ${rs(rows.slice(0, PER).reduce((a, o) => a + Number(o.total), 0))}` : ''}</span>
          <span className="row">{page > 1 ? <Link className="btn btn-secondary btn-sm" href={`/orders?${new URLSearchParams({ ...(tab !== 'all' ? { tab } : {}), ...Object.fromEntries(new URLSearchParams(keep)), page: String(page - 1) })}`}>Previous</Link> : null}
            {more ? <Link className="btn btn-secondary btn-sm" href={`/orders?${new URLSearchParams({ ...(tab !== 'all' ? { tab } : {}), ...Object.fromEntries(new URLSearchParams(keep)), page: String(page + 1) })}`}>Next</Link> : null}</span></div>
      </section>
    </>
  );
}
