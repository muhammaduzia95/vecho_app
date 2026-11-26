'use client';
import { useState } from 'react';
import { ActionForm, Submit } from '../client';
import { rs } from '@/lib/format';
import { renewPlanAction } from '@/app/actions/settings';

type Plan = { id: string; name: string; monthly: number; yearly: number; staff: number };

export default function RenewForm({ plans, current, cycle, pay }: { plans: Plan[]; current: string; cycle: string; pay: Record<string, string> }) {
  const [plan, setPlan] = useState(current);
  const [cyc, setCyc] = useState(cycle);
  const p = plans.find((x) => x.id === plan) || plans[0];
  const amount = p ? (cyc === 'yearly' ? p.yearly : p.monthly) : 0;
  const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const has = (k: string) => pay[k] && !/^\[/.test(pay[k]);
  return (
    <ActionForm action={renewPlanAction} className="card">
      <div className="card-head"><div><h2>Renew or change plan</h2><p>Pay by bank transfer, JazzCash or Easypaisa, then upload the screenshot. We confirm within a few hours.</p></div></div>
      <div className="card-body col">
        <div className="tabs" role="tablist"><button type="button" role="tab" aria-selected={cyc === 'monthly'} onClick={() => setCyc('monthly')}>Monthly</button><button type="button" role="tab" aria-selected={cyc === 'yearly'} onClick={() => setCyc('yearly')}>Yearly · save more</button></div>
        <input type="hidden" name="cycle" value={cyc} />
        <div className="grid-3">{plans.map((x) => (
          <label key={x.id} className={'pay-card' + (plan === x.id ? ' on' : '')} style={{ cursor: 'pointer' }}>
            <span className="row between"><b>{x.name}</b><input type="radio" name="plan" value={x.id} checked={plan === x.id} onChange={() => setPlan(x.id)} /></span>
            <span style={{ fontSize: 20, fontWeight: 700 }}>{rs(cyc === 'yearly' ? x.yearly : x.monthly)}<span className="muted small" style={{ fontWeight: 400 }}> / {cyc === 'yearly' ? 'year' : 'month'}</span></span>
            <span className="muted small">{x.staff} staff account{x.staff === 1 ? '' : 's'}{x.id === current ? ' · current plan' : ''}</span>
          </label>))}</div>
        <div className="notice"><span>Send <b>{rs(amount)}</b> to:</span></div>
        <div className="grid-2">
          <div className="pay-card small"><b>Bank transfer</b><dl className="kv"><div><dt>Bank</dt><dd>{has('bankName') ? pay.bankName : '–'}</dd></div><div><dt>Title</dt><dd>{has('accountTitle') ? pay.accountTitle : '–'}</dd></div><div><dt>Account</dt><dd>{has('accountNumber') ? pay.accountNumber : '–'}</dd></div><div><dt>IBAN</dt><dd>{has('iban') ? pay.iban : '–'}</dd></div></dl></div>
          <div className="pay-card small"><b>JazzCash</b><dl className="kv"><div><dt>Number</dt><dd>{has('jazzcashNumber') ? pay.jazzcashNumber : '–'}</dd></div><div><dt>Name</dt><dd>{has('jazzcashName') ? pay.jazzcashName : '–'}</dd></div></dl></div>
        </div>
        <div className="form-grid">
          <div className="field"><label htmlFor="bm">Paid with</label><select id="bm" name="method"><option>Bank transfer</option><option>JazzCash</option><option>Easypaisa</option></select></div>
          <div className="field"><label htmlFor="bt">Transaction ID (TID)</label><input id="bt" name="tid" maxLength={80} required /></div>
          <div className="field"><label htmlFor="bd">Payment date</label><input id="bd" name="date" type="date" defaultValue={today} max={today} required /></div>
          <div className="field"><label htmlFor="bf">Payment screenshot</label><input id="bf" name="proof" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" required /><span className="help">JPG, PNG, WebP or PDF, up to 5 MB</span></div>
        </div>
      </div>
      <div className="card-foot"><Submit>Submit payment of {rs(amount)}</Submit></div>
    </ActionForm>
  );
}
