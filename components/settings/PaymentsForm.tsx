'use client';
import { useState } from 'react';
import { ActionForm, Submit } from '../client';
import { Soon } from '../ui';
import Icon from '../Icon';
import { savePaymentsAction } from '@/app/actions/settings';

type Wallet = { on: boolean; number: string; title: string };
type P = { cod: boolean; codLimit: number; jazzcash: Wallet; easypaisa: Wallet; bank: { on: boolean; bank: string; title: string; iban: string }; note: string };

export default function PaymentsForm({ p }: { p: P }) {
  const [cod, setCod] = useState(p.cod);
  const [jc, setJc] = useState(p.jazzcash.on);
  const [ep, setEp] = useState(p.easypaisa.on);
  const [bk, setBk] = useState(p.bank.on);
  const wallet = (k: 'jazzcash' | 'easypaisa', label: string, color: string, on: boolean, set: (b: boolean) => void, w: Wallet) => (
    <div className={'pay-card' + (on ? ' on' : '')}>
      <div className="row between"><div className="row"><span className="app-icon" style={{ background: color, width: 36, height: 36, borderRadius: 10 }}>{label.charAt(0)}</span><div><b>{label}</b><div className="faint small">Customer sends money to your {label} account</div></div></div>
        <label className="switch"><input type="checkbox" name={k + '_on'} checked={on} onChange={(e) => set(e.target.checked)} aria-label={'Accept ' + label} /></label></div>
      <div className="form-grid" hidden={!on}>
        <div className="field"><label htmlFor={k + 'n'}>{label} account number</label><input id={k + 'n'} name={k + '_number'} defaultValue={w.number} placeholder="03XX XXXXXXX" inputMode="tel" /></div>
        <div className="field"><label htmlFor={k + 't'}>Account title</label><input id={k + 't'} name={k + '_title'} defaultValue={w.title} placeholder="Name on the account" /></div>
      </div>
    </div>
  );
  return (
    <ActionForm action={savePaymentsAction} className="stack">
      <div className="card"><div className="card-head"><div><h2>How customers can pay</h2><p>Turn on the methods you accept. They show at checkout.</p></div></div><div className="card-body col">
        <div className={'pay-card' + (cod ? ' on' : '')}>
          <div className="row between"><div className="row"><span className="app-icon" style={{ background: 'var(--brand)', width: 36, height: 36, borderRadius: 10 }}><Icon name="cash" size={18} /></span><div><b>Cash on Delivery</b><div className="faint small">Customer pays the rider when the parcel arrives</div></div></div>
            <label className="switch"><input type="checkbox" name="cod" checked={cod} onChange={(e) => setCod(e.target.checked)} aria-label="Accept Cash on Delivery" /></label></div>
          <div className="field" hidden={!cod} style={{ maxWidth: 280 }}><label htmlFor="cl">Maximum COD order</label><div className="prefix"><span>Rs</span><input id="cl" name="codLimit" type="number" min={0} defaultValue={p.codLimit || ''} placeholder="0 = no limit" /></div><span className="help">Bigger orders must pay in advance</span></div>
        </div>
        {wallet('jazzcash', 'JazzCash', '#b91c1c', jc, setJc, p.jazzcash)}
        {wallet('easypaisa', 'Easypaisa', '#15803d', ep, setEp, p.easypaisa)}
        <div className={'pay-card' + (bk ? ' on' : '')}>
          <div className="row between"><div className="row"><span className="app-icon" style={{ background: 'var(--info)', width: 36, height: 36, borderRadius: 10 }}><Icon name="card" size={18} /></span><div><b>Bank transfer</b><div className="faint small">Customer transfers to your bank account</div></div></div>
            <label className="switch"><input type="checkbox" name="bank_on" checked={bk} onChange={(e) => setBk(e.target.checked)} aria-label="Accept bank transfer" /></label></div>
          <div className="form-grid" hidden={!bk}>
            <div className="field"><label htmlFor="bb">Bank name</label><input id="bb" name="bank_bank" defaultValue={p.bank.bank} placeholder="e.g. Meezan Bank" /></div>
            <div className="field"><label htmlFor="bt">Account title</label><input id="bt" name="bank_title" defaultValue={p.bank.title} /></div>
            <div className="field full"><label htmlFor="bi">IBAN or account number</label><input id="bi" name="bank_iban" defaultValue={p.bank.iban} placeholder="PK36SCBL0000001123456702" /></div>
          </div>
        </div>
        {jc || ep || bk ? <div className="field"><label htmlFor="pnote">Instructions shown at checkout</label><textarea id="pnote" name="note" rows={2} defaultValue={p.note} maxLength={400} /></div> : <input type="hidden" name="note" value={p.note} />}
      </div></div>
      {jc || ep || bk ? <div className="notice"><span><b>How it works:</b> the customer sends the amount, then enters the transaction ID (TID) and uploads the screenshot at checkout. The order shows “Check payment” until you confirm the money arrived.</span></div> : null}
      <div className="card"><div className="card-head"><div><h2>Automatic online payments</h2><p>JazzCash, Easypaisa and card checkout that confirms payment by itself.</p></div><Soon /></div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Submit>Save</Submit></div>
    </ActionForm>
  );
}
