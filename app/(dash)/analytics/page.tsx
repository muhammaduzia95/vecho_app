import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { salesByDay, topProducts } from '@/lib/data';
import { cap, PAY_LABEL, plural, rs } from '@/lib/format';
import { HBars, LineChart, PageHead, Soon, Tabs, Thumb } from '@/components/ui';
import { RowLink } from '@/components/client';

export const metadata = { title: 'Analytics' };

export default async function Analytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const s = await requireStore();
  const days = [7, 30, 90, 365].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const W = 'merchant_id = ? AND created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)';
  const t = await one<{ n: number; sales: number; sub: number; del: number; ret: number; can: number }>(
    `SELECT SUM(status <> 'cancelled') AS n, COALESCE(SUM(IF(status <> 'cancelled', total, 0)),0) AS sales, COALESCE(SUM(IF(status <> 'cancelled', subtotal, 0)),0) AS sub,
            SUM(status = 'delivered') AS del, SUM(status = 'returned') AS ret, SUM(status = 'cancelled') AS can FROM orders WHERE ${W}`, [s.id, days]);
  const cost = await one<{ c: number }>(`SELECT COALESCE(SUM(oi.qty * p.cost),0) AS c FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id WHERE o.merchant_id = ? AND o.status <> 'cancelled' AND o.created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? DAY)`, [s.id, days]);
  const group = (col: string) => q<{ k: string; n: number }>(`SELECT ${col} AS k, COUNT(*) AS n FROM orders WHERE ${W} GROUP BY k ORDER BY n DESC LIMIT 8`, [s.id, days]);
  const [cities, outcomes, sources, pays] = await Promise.all([group('city'), group('status'), group('source'), group('payment_method')]);
  const rows = await salesByDay(s.id, Math.min(days, 90));
  const top = await topProducts(s.id, days, 8);
  const n = Number(t?.n || 0), sales = Number(t?.sales || 0), del = Number(t?.del || 0), ret = Number(t?.ret || 0);
  const rate = del + ret ? Math.round((del / (del + ret)) * 100) : 0;
  return (
    <>
      <PageHead title="Analytics" sub="How your store is doing. Cancelled orders are left out of sales." />
      <Tabs base="/analytics" param="days" current={days === 30 ? 'all' : String(days)} items={[['7', 'Last 7 days'], ['all', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months']]} />
      <section className="stats">
        <div className="card stat"><span className="label">Sales</span><span className="value">{rs(sales)}</span><span className="sub">{plural(n, 'order')}</span></div>
        <div className="card stat"><span className="label">Average order</span><span className="value">{rs(n ? sales / n : 0)}</span></div>
        <div className="card stat"><span className="label">Delivery success</span><span className="value">{rate}%</span><span className="sub">{del} delivered · {ret} returned</span></div>
        <div className="card stat"><span className="label">Gross profit</span><span className="value">{rs(Number(t?.sub || 0) - Number(cost?.c || 0))}</span><span className="sub">Price minus product cost</span></div>
      </section>
      <section className="card"><div className="card-head"><div><h2>Sales over time</h2><p>{days > 90 ? 'Last 90 days shown' : `Last ${days} days`}</p></div></div><LineChart rows={rows} label="Sales per day" fmt={rs} /></section>
      <section className="grid-2">
        <div className="card"><div className="card-head"><h2>Top products</h2></div>{top.length ? <div className="table-wrap"><table><thead><tr><th>Product</th><th className="num">Sold</th><th className="num">Sales</th></tr></thead><tbody>
          {top.map((x) => <RowLink key={x.id} href={'/products/' + x.id}><td><div className="cell-prod"><Thumb url={x.image} name={x.name} /><Link className="strong" style={{ color: 'var(--ink)', textDecoration: 'none' }} href={'/products/' + x.id}>{x.name}</Link></div></td><td className="num">{Number(x.qty)}</td><td className="num strong">{rs(x.rev)}</td></RowLink>)}</tbody></table></div> : <div className="card-body muted">No sales in this period.</div>}</div>
        <div className="stack">
          <div className="card"><div className="card-head"><h2>Orders by city</h2></div><div className="card-body"><HBars rows={cities.map((r) => [r.k || 'Unknown', Number(r.n)])} /></div></div>
          <div className="card"><div className="card-head"><h2>Order outcomes</h2></div><div className="card-body"><HBars rows={outcomes.map((r) => [cap(r.k), Number(r.n)])} /><p className="faint small" style={{ marginTop: 8 }}>{Number(t?.can || 0)} cancelled. Confirming orders on WhatsApp keeps returns low.</p></div></div>
          <div className="card"><div className="card-head"><h2>Where orders came from</h2></div><div className="card-body"><HBars rows={sources.map((r) => [r.k, Number(r.n)])} /></div></div>
          <div className="card"><div className="card-head"><h2>Payment methods</h2></div><div className="card-body"><HBars rows={pays.map((r) => [PAY_LABEL[r.k] || r.k, Number(r.n)])} /></div></div>
        </div>
      </section>
      <section className="card"><div className="card-head"><div><h2>Store visits &amp; conversion</h2><p>Visitors, add-to-carts and checkout drop-off</p></div><Soon /></div></section>
    </>
  );
}
