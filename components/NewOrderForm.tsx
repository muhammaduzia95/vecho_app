'use client';
import { useMemo, useState } from 'react';
import { ActionForm, Submit } from './client';
import { Thumb } from './ui';
import Icon from './Icon';
import { CITIES, rs } from '@/lib/format';
import { createOrderAction } from '@/app/actions/orders';

type V = { id: number; pid: number; name: string; title: string; price: number; stock: number; track: number; image: string | null };
type Zone = { cities: string[]; fee: number };
type Cust = { id: number; name: string; phone: string; city: string; address: string };

export default function NewOrderForm({ variants, zones, freeOver, customers, methods }: { variants: V[]; zones: Zone[]; freeOver: number; customers: Cust[]; methods: [string, string][] }) {
  const [items, setItems] = useState<{ v: V; qty: number }[]>([]);
  const [city, setCity] = useState('Lahore');
  const [ship, setShip] = useState<number | null>(null);
  const [cust, setCust] = useState<Cust | null>(null);
  const [method, setMethod] = useState('cod');
  const [discount, setDiscount] = useState(0);
  const sub = items.reduce((a, x) => a + x.v.price * x.qty, 0);
  const autoShip = useMemo(() => {
    if (freeOver && sub >= freeOver) return 0;
    const z = zones.find((z) => z.cities.some((c) => c.toLowerCase() === city.toLowerCase())) || zones.find((z) => z.cities.includes('*'));
    return z ? z.fee : 0;
  }, [city, sub, zones, freeOver]);
  const shipping = ship ?? autoShip;
  const add = (id: number) => {
    const v = variants.find((x) => x.id === id); if (!v) return;
    setItems((l) => { const e = l.find((x) => x.v.id === id); if (e) return l.map((x) => x.v.id === id ? { ...x, qty: Math.min(x.qty + 1, v.track ? v.stock : 999) } : x); return [...l, { v, qty: 1 }]; });
  };
  return (
    <ActionForm action={createOrderAction} className="split">
      <input type="hidden" name="items" value={JSON.stringify(items.map((x) => ({ variantId: x.v.id, qty: x.qty })))} />
      <input type="hidden" name="shipping" value={shipping} />
      <div className="stack">
        <div className="card"><div className="card-head"><h2>Products</h2></div><div className="card-body col">
          <div className="field"><label htmlFor="addp">Add a product</label>
            <select id="addp" value="" onChange={(e) => add(Number(e.target.value))}><option value="">Choose a product…</option>
              {variants.map((v) => { const out = !!v.track && v.stock <= 0; return <option key={v.id} value={v.id} disabled={out}>{v.name}{v.title !== 'Default' ? ' · ' + v.title : ''} · {rs(v.price)}{v.track ? (out ? ' (sold out)' : ` · ${v.stock} left`) : ''}</option>; })}</select></div>
          {items.length ? items.map((x, i) => (
            <div key={x.v.id} className="line-item" style={{ padding: '10px 0' }}><Thumb url={x.v.image} name={x.v.name} />
              <div><b>{x.v.name}</b>{x.v.title !== 'Default' ? <span className="muted small" style={{ display: 'block' }}>{x.v.title}</span> : null}<span className="muted small">{rs(x.v.price)} each</span></div>
              <input type="number" min={1} max={x.v.track ? x.v.stock : 999} value={x.qty} aria-label="Quantity" style={{ width: 70, height: 34, border: '1px solid var(--border-strong)', borderRadius: 6, padding: '0 8px' }}
                onChange={(e) => { const n = Math.max(1, Math.min(x.v.track ? x.v.stock : 999, Number(e.target.value) || 1)); setItems((l) => l.map((y, j) => j === i ? { ...y, qty: n } : y)); }} />
              <button type="button" className="icon-btn" aria-label={'Remove ' + x.v.name} onClick={() => setItems((l) => l.filter((_, j) => j !== i))}><Icon name="trash" size={16} /></button></div>
          )) : <p className="faint small">No products added yet.</p>}
        </div></div>
        <div className="card"><div className="card-head"><h2>Customer</h2></div><div className="card-body form-grid">
          <div className="field full"><label htmlFor="cu">Existing customer</label><select id="cu" onChange={(e) => { const c = customers.find((x) => x.id === Number(e.target.value)) || null; setCust(c); if (c?.city) setCity(c.city); }}><option value="">New customer</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}</select></div>
          <div className="field"><label htmlFor="nname">Name</label><input id="nname" name="name" key={'n' + cust?.id} defaultValue={cust?.name} required /></div>
          <div className="field"><label htmlFor="nphone">Phone (WhatsApp)</label><input id="nphone" name="phone" key={'p' + cust?.id} defaultValue={cust?.phone} placeholder="03XX XXXXXXX" inputMode="tel" required /></div>
          <div className="field full"><label htmlFor="naddr">Address</label><input id="naddr" name="address" key={'a' + cust?.id} defaultValue={cust?.address} placeholder="House, street, area" required /></div>
          <div className="field"><label htmlFor="ncity">City</label><input id="ncity" name="city" value={city} onChange={(e) => setCity(e.target.value)} list="ncities" required /><datalist id="ncities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist></div>
          <div className="field"><label htmlFor="nsrc">Order came from</label><select id="nsrc" name="source"><option>WhatsApp</option><option>Instagram</option><option>Facebook</option><option>TikTok</option><option>Phone call</option><option>Walk-in</option></select></div>
          <div className="field full"><label htmlFor="nnote">Note (optional)</label><input id="nnote" name="note" maxLength={500} /></div>
        </div></div>
      </div>
      <div className="stack"><div className="card"><div className="card-head"><h2>Summary</h2></div>
        <div className="totals"><div><span className="muted">Subtotal</span><span>{rs(sub)}</span></div>{discount ? <div><span className="muted">Discount</span><span>−{rs(Math.min(discount, sub))}</span></div> : null}<div><span className="muted">Delivery</span><span>{shipping ? rs(shipping) : 'Free'}</span></div><div className="grand"><span>Total</span><span>{rs(sub + shipping - Math.min(discount, sub))}</span></div></div>
        <div className="card-body col" style={{ paddingTop: 0, gap: 12 }}>
          <div className="field"><label htmlFor="nship">Delivery charge</label><div className="prefix"><span>Rs</span><input id="nship" type="number" min={0} value={shipping} onChange={(e) => setShip(Math.max(0, Number(e.target.value) || 0))} /></div><span className="help">{ship == null ? 'From your delivery settings' : <button type="button" className="link-btn" onClick={() => setShip(null)}>Use delivery settings</button>}</span></div>
          <div className="field"><label htmlFor="ndisc">Discount</label><div className="prefix"><span>Rs</span><input id="ndisc" name="discount" type="number" min={0} value={discount} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))} /></div></div>
          <div className="field"><label htmlFor="npay">Payment</label><select id="npay" name="payment" value={method} onChange={(e) => setMethod(e.target.value)}>{methods.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          {method !== 'cod' ? <label className="check-row"><input type="checkbox" name="paid" value="1" /><span>Payment already received</span></label> : null}
          <Submit className="btn btn-primary btn-lg">Create order</Submit>
        </div></div></div>
    </ActionForm>
  );
}
