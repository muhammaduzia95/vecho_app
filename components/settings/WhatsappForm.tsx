'use client';
import { useState } from 'react';
import { ActionForm, Submit } from '../client';
import { Soon } from '../ui';
import Icon from '../Icon';
import { fillTemplate } from '@/lib/format';
import { saveWhatsappAction } from '@/app/actions/settings';

type W = { number: string; floating: boolean; floatingText: string; productButton: boolean; productMessage: string; confirmTemplate: string; shippedTemplate: string };
const SAMPLE = { name: 'Ayesha', order: '#1042', total: 'Rs 4,700', store: '', courier: 'Leopards', tracking: ' (tracking LE123456789)', product: 'Lawn 3-piece suit', price: 'Rs 4,500', link: '' };

export default function WhatsappForm({ w, store, url }: { w: W; store: string; url: string }) {
  const [v, setV] = useState(w);
  const set = (k: keyof W, x: string | boolean) => setV({ ...v, [k]: x });
  const vars = { ...SAMPLE, store, link: url + '/products/lawn-3-piece-suit' };
  const Vars = ({ list }: { list: string[] }) => <span className="help">You can use: {list.map((x) => <code key={x} style={{ marginRight: 6 }}>{'{' + x + '}'}</code>)}</span>;
  return (
    <ActionForm action={saveWhatsappAction} className="stack">
      <div className="card"><div className="card-head"><div><h2>Your WhatsApp number</h2><p>Customers chat with you and send order confirmations here.</p></div></div>
        <div className="card-body form-grid"><div className="field"><label htmlFor="wn">WhatsApp number</label><input id="wn" name="number" value={v.number} onChange={(e) => set('number', e.target.value)} placeholder="0300 1234567" inputMode="tel" /></div></div></div>

      <div className="card"><div className="card-head"><div><h2>On your store</h2><p>WhatsApp buttons customers see.</p></div></div><div className="card-body col">
        <label className="switch"><input type="checkbox" name="floating" checked={v.floating} onChange={(e) => set('floating', e.target.checked)} />Floating chat button on every page</label>
        {v.floating ? <div className="field" style={{ maxWidth: 320 }}><label htmlFor="wft">Button text</label><input id="wft" name="floatingText" value={v.floatingText} maxLength={40} onChange={(e) => set('floatingText', e.target.value)} /></div> : <input type="hidden" name="floatingText" value={v.floatingText} />}
        <label className="switch"><input type="checkbox" name="productButton" checked={v.productButton} onChange={(e) => set('productButton', e.target.checked)} />“Order on WhatsApp” button on product pages</label>
        <div className="field"><label htmlFor="wpm">Message when a customer taps it</label><textarea id="wpm" name="productMessage" rows={2} value={v.productMessage} maxLength={600} onChange={(e) => set('productMessage', e.target.value)} /><Vars list={['product', 'price', 'link', 'store']} /></div>
        <div className="wa-preview">{fillTemplate(v.productMessage, vars)}</div>
        <p className="small muted">The “Confirm on WhatsApp” button after checkout is in <a href="/settings/checkout">Checkout</a>.</p>
      </div></div>

      <div className="card"><div className="card-head"><div><h2>Order messages</h2><p>Ready-made messages for the WhatsApp buttons on each order. You press send in WhatsApp.</p></div></div><div className="card-body col">
        <div className="field"><label htmlFor="wct">Order confirmation</label><textarea id="wct" name="confirmTemplate" rows={3} value={v.confirmTemplate} maxLength={600} onChange={(e) => set('confirmTemplate', e.target.value)} /><Vars list={['name', 'order', 'total', 'store']} /></div>
        <div className="wa-preview">{fillTemplate(v.confirmTemplate, vars)}</div>
        <div className="field"><label htmlFor="wst">Order shipped</label><textarea id="wst" name="shippedTemplate" rows={3} value={v.shippedTemplate} maxLength={600} onChange={(e) => set('shippedTemplate', e.target.value)} /><Vars list={['name', 'order', 'total', 'store', 'courier', 'tracking']} /></div>
        <div className="wa-preview">{fillTemplate(v.shippedTemplate, vars)}</div>
      </div></div>

      <div className="card"><div className="card-head"><div><h2>Automatic WhatsApp messages</h2><p>Send confirmations and tracking automatically from your business number (WhatsApp Business API).</p></div><Soon /></div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>{v.number ? <a className="btn btn-wa" href={'https://wa.me/' + v.number.replace(/\D/g, '').replace(/^0/, '92')} target="_blank" rel="noopener"><Icon name="wa" size={16} />Test chat</a> : null}<Submit>Save</Submit></div>
    </ActionForm>
  );
}
