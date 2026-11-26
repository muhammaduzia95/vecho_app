import { redirect } from 'next/navigation';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtDate, PAY_LABEL, prettyPhone, rs } from '@/lib/format';
import PrintNow from './PrintNow';

export const metadata = { title: 'Packing slips' };

export default async function Slips({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const s = await requireStore();
  const list = String((await searchParams).ids || '').split(',').map(Number).filter((n) => n > 0).slice(0, 100);
  if (!list.length) redirect('/orders');
  const orders = await q<{ id: number; number: number; name: string; phone: string; address: string; landmark: string; city: string; subtotal: number; shipping: number; discount: number; total: number; payment_method: string; payment_status: string; created_at: Date; customer_note: string }>(
    'SELECT * FROM orders WHERE merchant_id = ? AND id IN (?) ORDER BY number', [s.id, list]);
  const items = await q<{ order_id: number; name: string; variant: string; price: number; qty: number }>('SELECT order_id, name, variant, price, qty FROM order_items WHERE order_id IN (?)', [orders.map((o) => o.id).concat(0)]);
  return (
    <div style={{ fontFamily: 'Arial, sans-serif', fontSize: 14, background: '#fff', color: '#000' }}>
      <style>{`.slip{padding:24px;max-width:480px;margin:0 auto;page-break-after:always}.slip h1{font-size:18px;margin:0}.slip table{width:100%;border-collapse:collapse;margin:12px 0}.slip td{padding:6px 0;border-bottom:1px solid #ddd}.big{font-size:24px;font-weight:700}@media print{.noprint{display:none}}`}</style>
      <PrintNow />
      {orders.map((o) => {
        const collect = o.payment_status === 'paid' ? 0 : o.total;
        return (
          <div className="slip" key={o.id}>
            <h1>{s.name}</h1><div>{s.url.replace('https://', '')}</div><hr />
            <p><b>Order #{o.number}</b> · {fmtDate(o.created_at)}</p>
            <p><b>Ship to:</b><br />{o.name}<br />{o.address}{o.landmark ? <><br />Near {o.landmark}</> : null}<br />{o.city}<br />{prettyPhone(o.phone)}</p>
            <table><tbody>{items.filter((i) => i.order_id === o.id).map((i, k) => <tr key={k}><td>{i.qty} × {i.name}{i.variant !== 'Default' ? ' (' + i.variant + ')' : ''}</td><td style={{ textAlign: 'right' }}>{rs(i.qty * i.price)}</td></tr>)}
              <tr><td>Delivery</td><td style={{ textAlign: 'right' }}>{rs(o.shipping)}</td></tr>{o.discount ? <tr><td>Discount</td><td style={{ textAlign: 'right' }}>−{rs(o.discount)}</td></tr> : null}</tbody></table>
            {o.customer_note ? <p><b>Note:</b> {o.customer_note}</p> : null}
            <p>{collect ? 'Collect cash on delivery:' : 'Paid by ' + PAY_LABEL[o.payment_method] + '. Collect:'}</p>
            <p className="big">{rs(collect)}</p>
          </div>
        );
      })}
    </div>
  );
}
