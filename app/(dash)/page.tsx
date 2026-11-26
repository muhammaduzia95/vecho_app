import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { ORDER_LIST_SQL, salesByDay, topProducts, type OrderRow } from '@/lib/data';
import { getAllSettings } from '@/lib/settings';
import { fmtDate, plural, rel, rs } from '@/lib/format';
import { Badge, LineChart, Thumb } from '@/components/ui';
import { ActionButton, CopyButton } from '@/components/client';
import Icon from '@/components/Icon';
import { hideSetupAction, markSharedAction } from '../actions/home';

export const metadata = { title: 'Home' };

export default async function Home() {
  const s = await requireStore();
  const st = await getAllSettings(s.id);
  const c = await one<Record<string, number>>(
    `SELECT (SELECT COUNT(*) FROM products WHERE merchant_id = ?) AS products,
            (SELECT COUNT(*) FROM orders WHERE merchant_id = ?) AS orders,
            (SELECT COUNT(*) FROM orders WHERE merchant_id = ? AND status = 'pending') AS pending,
            (SELECT COUNT(*) FROM orders WHERE merchant_id = ? AND status = 'confirmed') AS toship,
            (SELECT COUNT(*) FROM orders WHERE merchant_id = ? AND status = 'shipped') AS shipped,
            (SELECT COALESCE(SUM(total),0) FROM orders WHERE merchant_id = ? AND status = 'shipped' AND payment_method = 'cod') AS cod,
            (SELECT COUNT(*) FROM orders WHERE merchant_id = ? AND payment_status = 'awaiting' AND status NOT IN ('cancelled','returned')) AS awaiting,
            (SELECT COUNT(*) FROM reviews WHERE merchant_id = ? AND status = 'pending') AS reviews,
            (SELECT COUNT(*) FROM products p WHERE p.merchant_id = ? AND p.status = 'active' AND p.track_stock = 1 AND (SELECT COALESCE(SUM(stock),0) FROM product_variants v WHERE v.product_id = p.id) <= ?) AS low,
            (SELECT COUNT(*) FROM social_videos WHERE merchant_id = ?) AS videos`,
    [s.id, s.id, s.id, s.id, s.id, s.id, s.id, s.id, s.id, st.notifications.lowStockAt, s.id]);
  const n = (k: string) => Number(c?.[k] || 0);
  const rows = await salesByDay(s.id, 30), last7 = rows.slice(-7), prev7 = rows.slice(-14, -7);
  const sum = (r: typeof rows) => r.reduce((a, x) => a + x.v, 0), cnt = (r: typeof rows) => r.reduce((a, x) => a + x.n, 0);
  const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : 0);
  const sales7 = sum(last7), orders7 = cnt(last7);
  const recent = await q<OrderRow>(ORDER_LIST_SQL + ' WHERE o.merchant_id = ? ORDER BY o.created_at DESC LIMIT 6', [s.id]);
  const best = await topProducts(s.id, 30, 5);
  const STEPS: [boolean, string, string, string][] = [
    [n('products') > 0, 'Add your first product', 'Photos, price and stock', '/products/new'],
    [!!st.whatsapp.number, 'Add your WhatsApp number', 'Customers can chat and confirm orders', '/settings/whatsapp'],
    [st.theme.logo !== '' || st.theme.color !== '#0f766e', 'Design your store', 'Logo, colours and homepage', '/store'],
    [st.payments.jazzcash.on || st.payments.easypaisa.on, 'Add JazzCash or Easypaisa', 'Optional: take advance payments', '/settings/payments'],
    [n('videos') > 0, 'Add your social videos', 'Show reels and TikToks on your store', '/videos'],
    [!!s.customDomain, 'Connect your own domain', 'Optional: use yourname.pk', '/settings/domains'],
    [st.setup.shared, 'Share your store link', 'Add it to your Instagram and WhatsApp bio', '#share'],
    [n('orders') > 0, 'Get your first order', 'Share your link and start selling', '/orders'],
  ];
  const done = STEPS.filter((x) => x[0]).length;
  const trend = (v: number) => <><span className={v >= 0 ? 'up' : 'down'}>{v >= 0 ? '↑ ' : '↓ '}{Math.abs(v)}%</span> vs previous 7 days</>;
  const hour = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Karachi' }));
  const hi = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const r = Math.PI * 2 * 52;
  return (
    <>
      <div className="page-head"><div><h1>{hi}, {s.owner.split(' ')[0]}</h1><p>Here’s what’s happening at {s.name} today.</p></div>
        <div className="actions"><Link className="btn btn-secondary" href="/products/new"><Icon name="plus" size={16} />Add product</Link><Link className="btn btn-primary" href="/orders/new"><Icon name="plus" size={16} />Create order</Link></div></div>
      {s.daysLeft != null && s.daysLeft <= 7 ? <div className="notice warn"><span><Icon name="clock" size={16} /> Your <b>{s.planName}</b> plan {s.daysLeft > 0 ? <>renews in <b>{plural(s.daysLeft, 'day')}</b> ({fmtDate(s.expiresAt)})</> : 'has expired'}. Pay early to keep your store online.</span><Link className="btn btn-primary btn-sm" href="/settings/billing">Renew plan</Link></div> : null}
      {!st.setup.hidden && done < STEPS.length ? (
        <section className="card"><div className="card-head"><div><h2>Finish setting up your store</h2><p>{done} of {STEPS.length} done</p></div><ActionButton action={hideSetupAction} fields={{}} className="btn btn-ghost btn-sm">Hide</ActionButton></div>
          <div className="setup"><div className="ring"><svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="none" stroke="#e5e7eb" strokeWidth="10" /><circle cx="60" cy="60" r="52" fill="none" stroke="#0f766e" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(r * done) / STEPS.length} ${r}`} transform="rotate(-90 60 60)" /></svg><b>{Math.round((done / STEPS.length) * 100)}%</b></div>
            <ul className="steps">{STEPS.map(([d, t, sub, href]) => <li key={t} className={d ? 'done' : ''}><span className="tick">{d ? <Icon name="check" size={14} /> : null}</span><span className="t">{t}<small>{sub}</small></span>{d ? null : href === '#share' ? <ActionButton action={markSharedAction} fields={{}}>Done</ActionButton> : <Link className="btn btn-secondary btn-sm" href={href}>Start</Link>}</li>)}</ul></div></section>
      ) : null}
      <section className="stats">
        <div className="card stat"><span className="label">Sales, last 7 days</span><span className="value">{rs(sales7)}</span><span className="sub">{trend(pct(sales7, sum(prev7)))}</span></div>
        <div className="card stat"><span className="label">Orders, last 7 days</span><span className="value">{orders7}</span><span className="sub">{trend(pct(orders7, cnt(prev7)))}</span></div>
        <div className="card stat"><span className="label">Average order</span><span className="value">{rs(orders7 ? sales7 / orders7 : 0)}</span><span className="sub">Last 7 days</span></div>
        <div className="card stat"><span className="label">Cash to collect</span><span className="value">{rs(n('cod'))}</span><span className="sub">{plural(n('shipped'), 'parcel')} on the way</span></div>
      </section>
      <section className="split">
        <div className="card"><div className="card-head"><div><h2>Sales</h2><p>Last 30 days, without cancelled orders</p></div><Link className="link-btn" href="/analytics">Analytics</Link></div><LineChart rows={rows} label="Sales per day, last 30 days" fmt={rs} /></div>
        <div className="stack">
          <div className="card"><div className="card-head"><h2>To do</h2></div><ul className="list">
            <li><div className="who"><b>{plural(n('pending'), 'order')} to confirm</b><span>Call or WhatsApp the customer first</span></div><Link className="btn btn-secondary btn-sm" href="/orders?tab=pending">Review</Link></li>
            <li><div className="who"><b>{plural(n('toship'), 'order')} to ship</b><span>Book with your courier</span></div><Link className="btn btn-secondary btn-sm" href="/orders?tab=confirmed">Ship</Link></li>
            {n('awaiting') ? <li><div className="who"><b>{plural(n('awaiting'), 'payment')} to check</b><span>JazzCash / Easypaisa screenshots</span></div><Link className="btn btn-secondary btn-sm" href="/orders?pay=awaiting">Check</Link></li> : null}
            {n('reviews') ? <li><div className="who"><b>{plural(n('reviews'), 'review')} to approve</b><span>New customer reviews</span></div><Link className="btn btn-secondary btn-sm" href="/reviews">Review</Link></li> : null}
            <li><div className="who"><b>{plural(n('low'), 'product')} low on stock</b><span>{st.notifications.lowStockAt} or fewer left</span></div><Link className="btn btn-secondary btn-sm" href="/inventory?filter=low">Restock</Link></li>
          </ul></div>
          <div className="card" id="share"><div className="card-head"><h2>Your store</h2></div><div className="card-body col" style={{ gap: 10 }}>
            <div className="row"><Icon name="globe" size={18} /><b style={{ overflowWrap: 'anywhere' }}>{s.url.replace('https://', '')}</b></div>
            <div className="row"><CopyButton text={s.url} label="Copy link" /><a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={'https://wa.me/?text=' + encodeURIComponent('Shop at ' + s.name + ': ' + s.url)}><Icon name="wa" size={14} />Share on WhatsApp</a></div>
          </div></div>
        </div>
      </section>
      <section className="grid-2">
        <div className="card"><div className="card-head"><h2>Recent orders</h2><Link className="link-btn" href="/orders">All orders</Link></div>
          {recent.length ? <div className="table-wrap"><table><tbody>{recent.map((o) => <tr key={o.id}><td><Link className="strong" href={'/orders/' + o.id}>#{o.number}</Link><span className="sub">{rel(o.created_at)}</span></td><td>{o.name}<span className="sub">{o.city}</span></td><td><Badge s={o.status} /></td><td className="num strong">{rs(o.total)}</td></tr>)}</tbody></table></div>
            : <div className="card-body muted">No orders yet. Share your store link to get the first one.</div>}</div>
        <div className="card"><div className="card-head"><h2>Best sellers</h2><span className="muted small">Last 30 days</span></div>
          {best.length ? <ul className="list">{best.map((t) => <li key={t.id}><div className="cell-prod"><Thumb url={t.image} name={t.name} /><div className="who"><b>{t.name}</b><span>{Number(t.qty)} sold</span></div></div><span className="strong">{rs(t.rev)}</span></li>)}</ul> : <div className="card-body muted">Your best sellers show up here.</div>}</div>
      </section>
    </>
  );
}
