'use client';
import { useState } from 'react';
import { ActionForm, ActionButton, Modal, Submit } from './client';
import { setOrderStatusAction } from '@/app/actions/orders';
import { bookShipmentAction } from '@/app/actions/couriers';
import { waLink } from '@/lib/format';

const COURIERS = ['Leopards', 'TCS', 'PostEx', 'M&P', 'Trax', 'Call Courier', 'BlueEx', 'Own rider', 'Other'];

export default function OrderActions({ id, number, status, shipMsg, phone, couriers = [], weight = 0.5 }: { id: number; number: number; status: string; shipMsg: string; phone: string; couriers?: [string, string][]; weight?: number }) {
  const [m, setM] = useState<'' | 'ship' | 'cancel' | 'return'>('');
  const [via, setVia] = useState(couriers[0]?.[0] || 'manual');
  const close = () => setM('');
  return (
    <>
      {status === 'pending' ? <ActionButton action={setOrderStatusAction} fields={{ id, status: 'confirmed' }} className="btn btn-primary">Confirm order</ActionButton> : null}
      {status === 'confirmed' ? <button className="btn btn-primary" onClick={() => setM('ship')}>Mark as shipped</button> : null}
      {status === 'shipped' ? <><ActionButton action={setOrderStatusAction} fields={{ id, status: 'delivered' }} className="btn btn-primary">Mark as delivered</ActionButton><button className="btn btn-secondary" onClick={() => setM('return')}>Returned</button></> : null}
      {status === 'delivered' ? <button className="btn btn-ghost" onClick={() => setM('return')}>Mark returned</button> : null}
      {status === 'pending' || status === 'confirmed' ? <button className="btn btn-danger" onClick={() => setM('cancel')}>Cancel order</button> : null}

      <Modal title={`Ship order #${number}`} open={m === 'ship'} onClose={close}>
        {couriers.length ? <div className="modal-body" style={{ paddingBottom: 0 }}><div className="field"><label htmlFor="via">How are you shipping?</label>
          <select id="via" value={via} onChange={(e) => setVia(e.target.value)}>{couriers.map(([k, l]) => <option key={k} value={k}>Book with {l} (automatic tracking number)</option>)}<option value="manual">Another courier / enter tracking myself</option></select></div></div> : null}
        {via !== 'manual' ? (
          <ActionForm action={bookShipmentAction} onOk={(st) => { close(); const t = String(st?.data?.tracking || ''); const box = document.getElementById('bnotify') as HTMLInputElement | null; if (box?.checked) window.open(waLink(phone, shipMsg.replace('{courier}', couriers.find((c) => c[0] === via)?.[1] || '').replace('{tracking}', t ? ' (tracking ' + t + ')' : '')), '_blank', 'noopener'); }}>
            <input type="hidden" name="id" value={id} /><input type="hidden" name="courier" value={via} />
            <div className="modal-body">
              <div className="form-grid"><div className="field"><label htmlFor="bw">Weight (kg)</label><input id="bw" name="weight" type="number" step="0.1" min="0.1" defaultValue={Math.max(0.5, Math.round(weight * 10) / 10)} /></div>
                <div className="field"><label htmlFor="bp">Pieces</label><input id="bp" name="pieces" type="number" min="1" defaultValue={1} /></div></div>
              <div className="field"><label htmlFor="bn">Instructions for the rider (optional)</label><input id="bn" name="notes" maxLength={250} placeholder="Call before delivery" /></div>
              <label className="check-row"><input type="checkbox" id="bnotify" defaultChecked /><span>Open WhatsApp with the tracking message after booking</span></label>
              <p className="faint small">The COD amount is the order total (Rs 0 if already paid online).</p>
            </div>
            <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={close}>Cancel</button><Submit>Book shipment</Submit></div>
          </ActionForm>
        ) : <ActionForm action={setOrderStatusAction} onOk={close} onSubmit={(form) => {
          const box = form.querySelector('#notify') as HTMLInputElement | null;
          if (!box?.checked) return;
          const courier = (form.querySelector('#courier') as HTMLSelectElement).value, tracking = (form.querySelector('#tracking') as HTMLInputElement).value.trim();
          window.open(waLink(phone, shipMsg.replace('{courier}', courier).replace('{tracking}', tracking ? ' (tracking ' + tracking + ')' : '')), '_blank', 'noopener');
        }}>
          <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="shipped" />
          <div className="modal-body">
            <div className="field"><label htmlFor="courier">Courier</label><select id="courier" name="courier">{COURIERS.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div className="field"><label htmlFor="tracking">Tracking number</label><input id="tracking" name="tracking" placeholder="Optional" maxLength={60} /></div>
            <label className="check-row"><input type="checkbox" id="notify" defaultChecked /><span>Open WhatsApp with the tracking message<small>You press send in WhatsApp</small></span></label>
          </div>
          <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={close}>Cancel</button>
            <Submit>Mark as shipped</Submit></div>
        </ActionForm>}
      </Modal>

      <Modal title={`Cancel order #${number}?`} open={m === 'cancel'} onClose={close}>
        <ActionForm action={setOrderStatusAction} onOk={close}>
          <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="cancelled" />
          <div className="modal-body"><p>Stock goes back to your products.</p>
            <div className="field"><label htmlFor="reason">Reason</label><select id="reason" name="reason"><option>Customer did not confirm</option><option>Customer asked to cancel</option><option>Out of stock</option><option>Fake order</option><option>Payment not received</option><option>Other</option></select></div></div>
          <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={close}>Keep order</button><Submit className="btn btn-danger-solid">Cancel order</Submit></div>
        </ActionForm>
      </Modal>

      <Modal title={`Mark order #${number} as returned?`} open={m === 'return'} onClose={close}>
        <ActionForm action={setOrderStatusAction} onOk={close}>
          <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="returned" />
          <div className="modal-body"><p>Use this when the customer refused the parcel or sent it back. Stock goes back to your products.</p>
            <div className="field"><label htmlFor="rreason">Reason</label><select id="rreason" name="reason"><option>Customer refused the parcel</option><option>Customer not available</option><option>Wrong address</option><option>Exchange / return</option><option>Other</option></select></div></div>
          <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={close}>Back</button><Submit className="btn btn-danger-solid">Mark returned</Submit></div>
        </ActionForm>
      </Modal>
    </>
  );
}
