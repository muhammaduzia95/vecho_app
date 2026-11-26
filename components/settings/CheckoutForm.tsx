'use client';
import { useState } from 'react';
import { ActionForm, Submit } from '../client';
import Icon from '../Icon';
import { fillTemplate } from '@/lib/format';
import { saveCheckoutAction } from '@/app/actions/settings';

type C = { requireEmail: boolean; landmark: boolean; notes: boolean; minOrder: number; thankYouWhatsapp: boolean; thankYouText: string; thankYouMessage: string };

export default function CheckoutForm({ c, store, hasWa }: { c: C; store: string; hasWa: boolean }) {
  const [on, setOn] = useState(c.thankYouWhatsapp);
  const [text, setText] = useState(c.thankYouText);
  const [msg, setMsg] = useState(c.thankYouMessage);
  return (
    <ActionForm action={saveCheckoutAction} className="stack">
      <div className="card"><div className="card-head"><h2>Customer details at checkout</h2></div><div className="card-body col">
        <label className="switch"><input type="checkbox" name="requireEmail" defaultChecked={c.requireEmail} />Ask for email (most COD customers skip it)</label>
        <label className="switch"><input type="checkbox" name="landmark" defaultChecked={c.landmark} />Ask for a nearby landmark</label>
        <label className="switch"><input type="checkbox" name="notes" defaultChecked={c.notes} />Let customers add an order note</label>
        <div className="field" style={{ maxWidth: 280 }}><label htmlFor="mo">Minimum order amount</label><div className="prefix"><span>Rs</span><input id="mo" name="minOrder" type="number" min={0} defaultValue={c.minOrder || ''} placeholder="0 = no minimum" /></div></div>
      </div></div>
      <div className="card"><div className="card-head"><div><h2>WhatsApp button on the thank-you page</h2><p>After placing an order, the customer can message you on WhatsApp with one tap. It confirms the order faster and cuts fake orders.</p></div></div>
        <div className="card-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20, alignItems: 'start' }}>
          <div className="col">
            <label className="switch"><input type="checkbox" name="thankYouWhatsapp" checked={on} onChange={(e) => setOn(e.target.checked)} />Show the WhatsApp button</label>
            {!hasWa ? <div className="notice warn"><span>Add your WhatsApp number in <a href="/settings/whatsapp">Settings → WhatsApp</a> first.</span></div> : null}
            <div className="field"><label htmlFor="tyt">Button text</label><input id="tyt" name="thankYouText" value={text} maxLength={40} onChange={(e) => setText(e.target.value)} /></div>
            <div className="field"><label htmlFor="tym">Message the customer sends</label><textarea id="tym" name="thankYouMessage" rows={3} value={msg} maxLength={500} onChange={(e) => setMsg(e.target.value)} /><span className="help">You can use: <code>{'{order}'}</code> <code>{'{total}'}</code> <code>{'{name}'}</code> <code>{'{store}'}</code></span></div>
          </div>
          <div className="thanks-preview" aria-label="Preview of the thank-you page" style={{ opacity: on ? 1 : 0.5 }}>
            <span className="tick" style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--success-tint)', color: 'var(--success)', display: 'grid', placeItems: 'center' }}><Icon name="check" size={22} /></span>
            <b style={{ fontSize: 18 }}>Thank you, Ayesha!</b><span className="muted small">Your order #1042 is placed. Total Rs 4,700, Cash on Delivery.</span>
            {on ? <span className="btn btn-wa" style={{ pointerEvents: 'none' }}><Icon name="wa" size={16} />{text || 'Confirm my order on WhatsApp'}</span> : <span className="faint small">WhatsApp button is off</span>}
            {on ? <div className="wa-preview" style={{ textAlign: 'left' }}>{fillTemplate(msg, { order: '#1042', total: 'Rs 4,700', name: 'Ayesha', store })}</div> : null}
          </div>
        </div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Submit>Save</Submit></div>
    </ActionForm>
  );
}
