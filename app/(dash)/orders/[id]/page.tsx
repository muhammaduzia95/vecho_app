import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStore } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { cap, CITIES, fillTemplate, fmtTime, PAY_LABEL, prettyPhone, rs, waLink } from '@/lib/format';
import { Badge, PageHead, Thumb } from '@/components/ui';
import { ActionButton, ActionForm, FormModal, Submit } from '@/components/client';
import OrderActions from '@/components/OrderActions';
import Icon from '@/components/Icon';
import { saveOrderNoteAction, setPaymentAction, updateOrderContactAction } from '@/app/actions/orders';
import { cancelShipmentAction, refreshTrackingAction } from '@/app/actions/couriers';
import { connectedCouriers, COURIER_NAME } from '@/lib/couriers';

type O = { shipment_status: string; shipment_label: string | null; shipment_checked_at: Date | null; id: number; number: number; customer_id: number | null; name: string; phone: string; email: string; address: string; city: string; landmark: string; customer_note: string; internal_note: string | null; subtotal: number; shipping: number; discount: number; total: number; discount_code: string; payment_method: string; payment_status: string; payment_tid: string; payment_proof: string | null; status: string; courier: string; tracking: string; source: string; created_at: Date };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { return { title: 'Order ' + (await params).id }; }

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStore();
  const id = Number((await params).id);
  const o = await one<O>('SELECT * FROM orders WHERE id = ? AND merchant_id = ?', [id, s.id]);
  if (!o) notFound();
  const items = await q<{ id: number; product_id: number | null; name: string; variant: string; price: number; qty: number; image_url: string | null }>('SELECT * FROM order_items WHERE order_id = ?', [id]);
  const events = await q<{ status: string; note: string; created_at: Date }>('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY created_at, id', [id]);
  const cust = o.customer_id ? await one<{ n: number; spent: number; bad: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(IF(status='delivered', total, 0)),0) AS spent, SUM(status IN ('returned','cancelled')) AS bad FROM orders WHERE customer_id = ? AND merchant_id = ?", [o.customer_id, s.id]) : null;
  const wa = await getSettings(s.id, 'whatsapp');
  const couriers = (await connectedCouriers(s.id)).map((c) => [c, COURIER_NAME[c]] as [string, string]);
  const weight = Number((await one<{ w: number }>('SELECT COALESCE(SUM(COALESCE(p.weight, 0.5) * oi.qty), 0.5) AS w FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?', [id]))?.w || 0.5);
  const linked = /^(leopards|tcs)$/i.test(o.courier) && !!o.tracking;
  const vars = { name: o.name.split(' ')[0], order: '#' + o.number, total: rs(o.total), store: s.name, courier: o.courier || '{courier}', tracking: o.tracking ? ' (tracking ' + o.tracking + ')' : '' };
  const confirmMsg = fillTemplate(wa.confirmTemplate, vars);
  const shipMsg = fillTemplate(wa.shippedTemplate, { ...vars, courier: '{courier}', tracking: '{tracking}' });
  const shippedMsg = fillTemplate(wa.shippedTemplate, vars);
  const STEPS = ['pending', 'confirmed', 'shipped', 'delivered'];
  const qty = items.reduce((a, i) => a + i.qty, 0);
  const editable = ['pending', 'confirmed'].includes(o.status);
  return (
    <>
      <PageHead back={{ href: '/orders', label: 'Orders' }} title={<>Order #{o.number} <Badge s={o.status} /></>} sub={fmtTime(o.created_at) + ' · ' + o.source}
        actions={<><OrderActions id={o.id} number={o.number} status={o.status} shipMsg={shipMsg} phone={o.phone} couriers={couriers} weight={weight} /><a className="btn btn-secondary" href={'/print/orders?ids=' + o.id} target="_blank" rel="noopener"><Icon name="print" size={16} />Packing slip</a></>} />
      {o.status === 'pending' ? <div className="notice"><span><Icon name="phone" size={16} /> Confirm the order with the customer before shipping. It cuts returns a lot.</span><a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(o.phone, confirmMsg)}><Icon name="wa" size={14} />Send confirmation on WhatsApp</a></div> : null}
      {o.payment_status === 'awaiting' && o.status !== 'cancelled' ? <div className="notice warn"><span><Icon name="wallet" size={16} /> Check your {PAY_LABEL[o.payment_method]} account for <b>{rs(o.total)}</b>{o.payment_tid ? <> · TID <b>{o.payment_tid}</b></> : null} before shipping.</span></div> : null}
      <div className="split">
        <div className="stack">
          <div className="card"><div className="card-head"><h2>Items</h2><span className="muted small">{qty} item{qty === 1 ? '' : 's'}</span></div>
            {items.map((it) => <div key={it.id} className="line-item"><Thumb url={it.image_url} name={it.name} size={48} /><div>{it.product_id ? <Link href={'/products/' + it.product_id} style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none' }}>{it.name}</Link> : <b>{it.name}</b>}{it.variant !== 'Default' ? <span className="muted small" style={{ display: 'block' }}>{it.variant}</span> : null}</div><span className="li-price muted">{rs(it.price)} × {it.qty}</span><b>{rs(it.price * it.qty)}</b></div>)}
            <div className="totals" style={{ borderTop: '1px solid var(--border)' }}>
              <div><span className="muted">Subtotal</span><span>{rs(o.subtotal)}</span></div>
              {o.discount ? <div><span className="muted">Discount{o.discount_code ? ' (' + o.discount_code + ')' : ''}</span><span>−{rs(o.discount)}</span></div> : null}
              <div><span className="muted">Delivery</span><span>{o.shipping ? rs(o.shipping) : 'Free'}</span></div>
              <div className="grand"><span>Total ({PAY_LABEL[o.payment_method]})</span><span>{rs(o.total)}</span></div>
            </div></div>
          <div className="card"><div className="card-head"><h2>Payment</h2>{o.payment_status === 'paid' ? <Badge s="paid">{o.payment_method === 'cod' ? 'Cash collected' : 'Received'}</Badge> : o.payment_status === 'awaiting' ? <Badge s="pending">To check</Badge> : o.payment_status === 'failed' ? <Badge s="failed">Not received</Badge> : <Badge s="unpaid">{o.payment_method === 'cod' ? 'Collect on delivery' : 'Unpaid'}</Badge>}</div>
            <div className="card-body col">
              <dl className="kv"><div><dt>Method</dt><dd>{PAY_LABEL[o.payment_method]}</dd></div>{o.payment_tid ? <div><dt>Transaction ID</dt><dd>{o.payment_tid}</dd></div> : null}</dl>
              {o.payment_proof ? (/\.pdf$/i.test(o.payment_proof) ? <a className="btn btn-secondary btn-sm" href={o.payment_proof} target="_blank" rel="noopener">Open payment screenshot (PDF)</a> : <a href={o.payment_proof} target="_blank" rel="noopener"><img src={o.payment_proof} alt="Payment screenshot" style={{ maxWidth: 240, maxHeight: 320, borderRadius: 8, border: '1px solid var(--border)' }} /></a>) : null}
              {o.payment_method !== 'cod' && o.status !== 'cancelled' ? <div className="row">
                {o.payment_status !== 'paid' ? <ActionButton action={setPaymentAction} fields={{ id: o.id, pay: 'paid' }} className="btn btn-primary btn-sm">Mark as received</ActionButton> : null}
                {o.payment_status !== 'failed' && o.payment_status !== 'paid' ? <ActionButton action={setPaymentAction} fields={{ id: o.id, pay: 'failed' }} className="btn btn-danger btn-sm">Not received</ActionButton> : null}
                {o.payment_status === 'paid' || o.payment_status === 'failed' ? <ActionButton action={setPaymentAction} fields={{ id: o.id, pay: 'unpaid' }} className="btn btn-ghost btn-sm" confirm="Undo the payment status?">Undo</ActionButton> : null}
              </div> : null}
            </div></div>
          <div className="card"><div className="card-head"><h2>Delivery</h2>{o.status === 'shipped' ? <a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(o.phone, shippedMsg)}><Icon name="wa" size={14} />Send tracking</a> : null}</div>
            <div className="card-body col"><dl className="kv"><div><dt>Courier</dt><dd>{o.courier || <span className="faint">Not booked yet</span>}</dd></div><div><dt>Tracking number</dt><dd>{o.tracking || '–'}</dd></div>
              {o.shipment_status ? <div><dt>Courier status</dt><dd>{o.shipment_status}{o.shipment_checked_at ? <span className="faint small"> · {fmtTime(o.shipment_checked_at)}</span> : null}</dd></div> : null}</dl>
              {linked ? <div className="row"><ActionButton action={refreshTrackingAction} fields={{ id: o.id }}>Refresh tracking</ActionButton><a className="btn btn-secondary btn-sm" href={'/label/' + o.id} target="_blank" rel="noopener"><Icon name="print" size={14} />Airway bill</a>
                {o.status === 'shipped' ? <ActionButton action={cancelShipmentAction} fields={{ id: o.id }} className="btn btn-ghost btn-sm" confirm={`Cancel the ${o.courier} booking ${o.tracking}?`}>Cancel booking</ActionButton> : null}</div>
                : !couriers.length && ['pending', 'confirmed'].includes(o.status) ? <p className="small muted">Link Leopards or TCS in <Link href="/settings/couriers">Settings → Couriers</Link> to book from here.</p> : null}
            </div></div>
          <div className="card"><div className="card-head"><h2>Timeline</h2></div><div className="card-body"><ol className="timeline">
            {STEPS.map((st, i) => { const h = events.find((e) => e.status === st); const idx = STEPS.indexOf(o.status); return <li key={st} className={h ? 'done' : i === idx + 1 && idx >= 0 ? 'now' : ''}><span className="d">{h ? <Icon name="check" size={12} /> : null}</span><div><b>{cap(st === 'pending' ? 'placed' : st)}</b><small>{h ? fmtTime(h.created_at) + ' · ' + h.note : 'Not yet'}</small></div></li>; })}
            {events.filter((e) => !STEPS.includes(e.status)).map((e, i) => <li key={i} className="done"><span className="d" style={e.status === 'payment' ? undefined : { background: 'var(--danger)', borderColor: 'var(--danger)' }}>{e.status === 'payment' ? <Icon name="wallet" size={12} /> : <Icon name="x" size={12} />}</span><div><b>{cap(e.status)}</b><small>{fmtTime(e.created_at)} · {e.note}</small></div></li>)}
          </ol></div></div>
        </div>
        <div className="stack">
          <div className="card"><div className="card-head"><h2>Customer</h2>{o.customer_id ? <Link className="link-btn" href={'/customers/' + o.customer_id}>View</Link> : null}</div>
            <div className="card-body col" style={{ gap: 12 }}>
              <div><b>{o.name}</b>{cust ? <div className="muted small">{Number(cust.n)} order{Number(cust.n) === 1 ? '' : 's'} · {rs(cust.spent)} spent{Number(cust.bad) ? <> · <span style={{ color: 'var(--danger)' }}>{Number(cust.bad)} returned/cancelled</span></> : null}</div> : null}</div>
              <div className="row"><a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(o.phone)}><Icon name="wa" size={14} />WhatsApp</a><a className="btn btn-secondary btn-sm" href={'tel:' + o.phone}><Icon name="phone" size={14} />Call</a></div>
              <dl className="kv"><div><dt>Phone</dt><dd>{prettyPhone(o.phone)}</dd></div>{o.email ? <div><dt>Email</dt><dd>{o.email}</dd></div> : null}<div><dt>Address</dt><dd>{o.address}</dd></div>{o.landmark ? <div><dt>Landmark</dt><dd>{o.landmark}</dd></div> : null}<div><dt>City</dt><dd>{o.city}</dd></div></dl>
              {o.customer_note ? <div className="notice warn" style={{ fontSize: 13 }}><span><b>Customer note:</b> {o.customer_note}</span></div> : null}
              {editable ? <FormModal button="Edit delivery details" buttonClass="btn btn-secondary btn-sm" title="Edit delivery details" action={updateOrderContactAction} resetOnOk={false}>
                <input type="hidden" name="id" value={o.id} />
                <div className="form-grid"><div className="field"><label htmlFor="en">Name</label><input id="en" name="name" defaultValue={o.name} required /></div><div className="field"><label htmlFor="ep">Phone</label><input id="ep" name="phone" defaultValue={o.phone} required /></div>
                  <div className="field full"><label htmlFor="ea">Address</label><input id="ea" name="address" defaultValue={o.address} /></div><div className="field"><label htmlFor="el">Landmark</label><input id="el" name="landmark" defaultValue={o.landmark} /></div>
                  <div className="field"><label htmlFor="ec">City</label><input id="ec" name="city" defaultValue={o.city} list="cities" /><datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist></div></div>
              </FormModal> : null}
            </div></div>
          <div className="card"><div className="card-head"><h2>Internal note</h2></div>
            <ActionForm action={saveOrderNoteAction} className="card-body col" style={{ gap: 10 }}><input type="hidden" name="id" value={o.id} />
              <div className="field"><label className="sr-only" htmlFor="inote">Note</label><textarea id="inote" name="note" rows={3} placeholder="Only your team sees this" defaultValue={o.internal_note || ''} /></div>
              <Submit className="btn btn-secondary btn-sm">Save note</Submit></ActionForm></div>
        </div>
      </div>
    </>
  );
}
