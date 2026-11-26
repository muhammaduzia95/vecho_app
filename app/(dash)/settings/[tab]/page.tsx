import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStore, type Store } from '@/lib/auth';
import { q } from '@/lib/db';
import { plansList } from '@/lib/data';
import { getAllSettings, POLICY_TEMPLATES, type Settings } from '@/lib/settings';
import { CITIES, fmtDate, rel, rs } from '@/lib/format';
import { Badge, Soon } from '@/components/ui';
import { ActionButton, ActionForm, CopyButton, FormModal, Submit } from '@/components/client';
import Icon from '@/components/Icon';
import WhatsappForm from '@/components/settings/WhatsappForm';
import PaymentsForm from '@/components/settings/PaymentsForm';
import CheckoutForm from '@/components/settings/CheckoutForm';
import RenewForm from '@/components/settings/RenewForm';
import {
  checkDomainAction, connectDomainAction, deleteZoneAction, removeDomainAction, saveDeliveryAction, saveGeneralAction,
  saveContactAction, saveNotificationsAction, savePolicyAction, saveZoneAction,
} from '@/app/actions/settings';
import { disconnectCourierAction, saveCourierAction } from '@/app/actions/couriers';
import { getAccount, type LeopardsCreds, type TcsCreds } from '@/lib/couriers';
import { secretReady } from '@/lib/secret';

const TITLES: Record<string, string> = { couriers: 'Couriers', contact: 'Contact page', general: 'Store details', whatsapp: 'WhatsApp', payments: 'Payments', checkout: 'Checkout', delivery: 'Delivery', policies: 'Policies', domains: 'Domains', notifications: 'Notifications', staff: 'Staff', billing: 'Plan & billing' };
export async function generateMetadata({ params }: { params: Promise<{ tab: string }> }) { return { title: TITLES[(await params).tab] || 'Settings' }; }

export default async function SettingsTab({ params }: { params: Promise<{ tab: string }> }) {
  const tab = (await params).tab;
  if (!TITLES[tab]) notFound();
  const s = await requireStore();
  const st = await getAllSettings(s.id);
  switch (tab) {
    case 'general': return <General st={st} />;
    case 'whatsapp': return <WhatsappForm w={st.whatsapp} store={s.name} url={s.url} />;
    case 'payments': return <PaymentsForm p={st.payments} />;
    case 'checkout': return <CheckoutForm c={st.checkout} store={s.name} hasWa={!!st.whatsapp.number} />;
    case 'delivery': return <Delivery s={s} st={st} />;
    case 'couriers': return <Couriers s={s} />;
    case 'contact': return <Contact st={st} url={s.url} />;
    case 'policies': return <Policies s={s} />;
    case 'domains': return <Domains s={s} st={st} />;
    case 'notifications': return <Notifications st={st} />;
    case 'staff': return <Staff s={s} />;
    default: return <Billing s={s} />;
  }
}

function General({ st }: { st: Settings }) {
  const g = st.general;
  return (
    <ActionForm action={saveGeneralAction} className="stack">
      <div className="card"><div className="card-head"><h2>Store details</h2></div><div className="card-body form-grid">
        <div className="field"><label htmlFor="g1">Store name</label><input id="g1" name="name" defaultValue={g.name} maxLength={60} required /></div>
        <div className="field"><label htmlFor="g3">Contact email</label><input id="g3" name="email" type="email" defaultValue={g.email} /><span className="help">Shown to customers and used for order emails</span></div>
        <div className="field"><label htmlFor="g4">Phone</label><input id="g4" name="phone" defaultValue={g.phone} inputMode="tel" placeholder="0300 1234567" /></div>
        <div className="field"><label htmlFor="g6">City</label><input id="g6" name="city" defaultValue={g.city} list="gcities" /><datalist id="gcities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist></div>
        <div className="field full"><label htmlFor="g7">Business address</label><input id="g7" name="address" defaultValue={g.address} /><span className="help">Used on packing slips and return labels</span></div>
      </div></div>
      <div className="card"><div className="card-head"><h2>Store defaults</h2></div><div className="card-body form-grid">
        <div className="field"><label htmlFor="g8">Currency</label><select id="g8" disabled><option>PKR (Rs)</option></select></div>
        <div className="field"><label htmlFor="g9">Order number prefix</label><input id="g9" name="orderPrefix" defaultValue={g.orderPrefix} maxLength={6} /><span className="help">e.g. #1042 or AKS-1042</span></div>
      </div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Submit>Save</Submit></div>
    </ActionForm>
  );
}

async function Delivery({ s, st }: { s: Store; st: Settings }) {
  const zones = await q<{ id: number; name: string; cities: string; fee: number; days: string }>('SELECT * FROM delivery_zones WHERE merchant_id = ? ORDER BY sort, id', [s.id]);
  const Zone = ({ z }: { z?: (typeof zones)[0] }) => { const c: string[] = z ? JSON.parse(z.cities) : []; const rest = c.includes('*'); const k = z?.id || 0; return <div className="form-grid">
    {z ? <input type="hidden" name="id" value={z.id} /> : null}
    <div className="field full"><label htmlFor={'z1' + k}>Zone name</label><input id={'z1' + k} name="name" defaultValue={z?.name} placeholder="e.g. Punjab" required /></div>
    <div className="field full"><label htmlFor={'z2' + k}>Cities, separated by commas</label><input id={'z2' + k} name="cities" defaultValue={rest ? '' : c.join(', ')} placeholder="Lahore, Gujranwala, Sialkot" /></div>
    <label className="check-row full"><input type="checkbox" name="rest" defaultChecked={rest} /><span>All other cities<small>Used when the customer’s city isn’t in another zone</small></span></label>
    <div className="field"><label htmlFor={'z3' + k}>Charge (Rs)</label><input id={'z3' + k} name="fee" type="number" min={0} defaultValue={z?.fee ?? 200} /></div>
    <div className="field"><label htmlFor={'z4' + k}>Delivery time</label><input id={'z4' + k} name="days" defaultValue={z?.days || '2–4 days'} /></div></div>; };
  return (
    <>
      <ActionForm action={saveDeliveryAction} className="card"><div className="card-head"><h2>Delivery rules</h2><Submit className="btn btn-primary btn-sm">Save</Submit></div><div className="card-body form-grid">
        <div className="field"><label htmlFor="d1">Free delivery on orders over</label><div className="prefix"><span>Rs</span><input id="d1" name="freeOver" type="number" min={0} defaultValue={st.delivery.freeOver} /></div><span className="help">0 = never free</span></div>
        <div className="field"><label htmlFor="d2">Delivery time shown to customers</label><input id="d2" name="days" defaultValue={st.delivery.days} /></div></div></ActionForm>
      <div className="card"><div className="card-head"><div><h2>Delivery charges by city</h2><p>The zone that lists the customer’s city is used, otherwise “All other cities”.</p></div>
        <FormModal button={<><Icon name="plus" size={14} />Add zone</>} buttonClass="btn btn-secondary btn-sm" title="Add zone" action={saveZoneAction}><Zone /></FormModal></div>
        <div className="table-wrap"><table><thead><tr><th>Zone</th><th>Cities</th><th>Time</th><th className="num">Charge</th><th className="num">Actions</th></tr></thead><tbody>
          {zones.map((z) => { const c: string[] = JSON.parse(z.cities); return <tr key={z.id}><td className="strong">{z.name}</td><td className="small">{c.includes('*') ? 'All other cities' : c.join(', ')}</td><td className="nowrap">{z.days}</td><td className="num">{rs(z.fee)}</td>
            <td className="num nowrap"><FormModal button={<Icon name="edit" size={16} />} buttonClass="icon-btn" buttonLabel={'Edit ' + z.name} title={'Edit ' + z.name} action={saveZoneAction} resetOnOk={false}><Zone z={z} /></FormModal>
              <ActionButton action={deleteZoneAction} fields={{ id: z.id }} className="icon-btn" label={'Delete ' + z.name} confirm={`Delete ${z.name}?`}><Icon name="trash" size={16} /></ActionButton></td></tr>; })}
        </tbody></table></div></div>
      <div className="card"><div className="card-head"><div><h2>Book couriers from Vecho</h2><p>Leopards, TCS, PostEx and more, with airway bills.</p></div><Soon /></div></div>
    </>
  );
}

async function Policies({ s }: { s: Store }) {
  const rows = await q<{ slug: string; title: string; body: string | null; visible: number; updated_at: Date }>("SELECT slug, title, body, visible, updated_at FROM store_pages WHERE merchant_id = ? AND kind = 'policy'", [s.id]);
  return (
    <>
      <div className="notice"><span>These pages are linked in your store footer and at checkout. Start from our template and change it to fit your store.</span></div>
      {Object.entries(POLICY_TEMPLATES).map(([slug, t]) => {
        const p = rows.find((r) => r.slug === slug) || { title: t.title, body: t.body, visible: 1, updated_at: null };
        return (
          <ActionForm key={slug} action={savePolicyAction} className="card" id={slug.replace('/', '-')}>
            <input type="hidden" name="slug" value={slug} />
            <div className="card-head"><div><h2>{p.title}</h2><p className="faint small">{s.url.replace('https://', '')}/{slug}{p.updated_at ? ' · updated ' + rel(p.updated_at) : ''}</p></div>
              <a className="btn btn-ghost btn-sm" href={s.url + '/' + slug} target="_blank" rel="noopener"><Icon name="eye" size={14} />View</a></div>
            <div className="card-body col">
              <div className="field"><label htmlFor={slug + 't'}>Title</label><input id={slug + 't'} name="title" defaultValue={p.title} maxLength={120} required /></div>
              <div className="field"><label htmlFor={slug + 'b'}>Policy text</label><textarea id={slug + 'b'} name="body" rows={9} defaultValue={p.body || ''} /><span className="help">Plain text. Start lines with • for bullet points.</span></div>
              <label className="switch"><input type="checkbox" name="visible" defaultChecked={!!p.visible} />Show in store footer</label>
            </div>
            <div className="card-foot"><Submit className="btn btn-ghost btn-sm" name="reset" value="1">Reset to template</Submit><Submit className="btn btn-primary btn-sm">Save</Submit></div>
          </ActionForm>
        );
      })}
    </>
  );
}

function Domains({ s, st }: { s: Store; st: Settings }) {
  const d = st.domain, base = process.env.STORE_BASE_DOMAIN || 'vecho.pk';
  const ip = process.env.STORE_IP || '76.76.21.21', target = process.env.STORE_CNAME_TARGET || 'cname.vercel-dns.com';
  return (
    <>
      <div className="card"><div className="card-head"><div><h2>Vecho address</h2><p>Always works, free with every plan</p></div><Badge s="connected">Connected</Badge></div>
        <div className="card-body row between"><b style={{ overflowWrap: 'anywhere' }}>{s.slug}.{base}</b><div className="row">{d.status !== 'connected' ? <span className="chip">Primary</span> : null}<CopyButton text={`https://${s.slug}.${base}`} /></div></div></div>
      <div className="card"><div className="card-head"><div><h2>Your own domain</h2><p>Use a domain like {s.slug}.pk. Buy it from any .pk or global registrar first.</p></div>{d.status === 'connected' ? <Badge s="connected">Connected</Badge> : d.status === 'pending' ? <Badge s="pending">Waiting for DNS</Badge> : null}</div>
        <div className="card-body col">
          {s.plan === 'launch' ? <div className="notice"><span>Custom domains are on the Grow and Scale plans.</span><Link className="btn btn-primary btn-sm" href="/settings/billing">Upgrade</Link></div>
            : d.status === 'none' ? <ActionForm action={connectDomainAction} className="field"><label htmlFor="dom">Domain</label><div className="row"><input id="dom" name="domain" placeholder="yourstore.pk" style={{ flex: 1, minWidth: 200 }} autoCapitalize="off" spellCheck={false} required /><Submit>Connect domain</Submit></div></ActionForm>
            : <>
              <div className="row between"><b style={{ overflowWrap: 'anywhere' }}>{d.custom}</b><div className="row">{d.status === 'pending' ? <ActionButton action={checkDomainAction} fields={{}} className="btn btn-primary btn-sm">Check now</ActionButton> : null}
                <ActionButton action={removeDomainAction} fields={{}} className="btn btn-danger btn-sm" confirm={`Remove ${d.custom}? Your store goes back to ${s.slug}.${base}.`}>Remove</ActionButton></div></div>
              {d.status === 'pending' ? <>
                <p className="muted">Log in where you bought the domain (e.g. your .pk registrar, Namecheap, GoDaddy) and add these DNS records. Changes can take up to 24 hours.</p>
                <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 8 }}><table className="dns"><thead><tr><th>Type</th><th>Name</th><th>Value</th><th /></tr></thead><tbody>
                  {ip ? <tr><td>A</td><td>@</td><td>{ip}</td><td><CopyButton text={ip} className="link-btn copy" /></td></tr> : null}
                  <tr><td>CNAME</td><td>www</td><td>{target}</td><td><CopyButton text={target} className="link-btn copy" /></td></tr></tbody></table></div>
                {d.checkedAt ? <p className="faint small">Last checked {rel(d.checkedAt)}.</p> : null}
              </> : <p className="muted">Customers visiting {d.custom} see your store.</p>}
            </>}
        </div></div>
    </>
  );
}

function Notifications({ st }: { st: Settings }) {
  const n = st.notifications;
  return (
    <ActionForm action={saveNotificationsAction} className="stack">
      <div className="card"><div className="card-head"><div><h2>Alerts for you</h2><p>Shown in the bell at the top. Emails go to your contact email.</p></div></div><div className="card-body col">
        <div className="field" style={{ maxWidth: 240 }}><label htmlFor="nl">Low stock level</label><input id="nl" name="lowStockAt" type="number" min={0} defaultValue={n.lowStockAt} /><span className="help">Products with this many or fewer are “low”</span></div>
        <label className="switch"><input type="checkbox" name="newOrderEmail" defaultChecked={n.newOrderEmail} />Email me for each new order <Soon /></label>
        <label className="switch"><input type="checkbox" name="lowStockEmail" defaultChecked={n.lowStockEmail} />Email me when stock is low <Soon /></label>
        <label className="switch"><input type="checkbox" name="dailySummary" defaultChecked={n.dailySummary} />Daily summary email <Soon /></label>
      </div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Submit>Save</Submit></div>
    </ActionForm>
  );
}

function Staff({ s }: { s: Store }) {
  return (
    <>
      <div className="card"><div className="card-head"><div><h2>Staff</h2><p>Your {s.planName} plan includes {s.staffLimit} account{s.staffLimit === 1 ? '' : 's'}.</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Access</th></tr></thead><tbody><tr><td><span className="strong">{s.owner}</span><span className="sub">{s.email}</span></td><td>Owner</td><td className="small">Everything</td></tr></tbody></table></div></div>
      <div className="card"><div className="card-head"><div><h2>Invite staff</h2><p>Give your team their own login with access to only orders, products or customers.</p></div><Soon /></div></div>
    </>
  );
}

async function Billing({ s }: { s: Store }) {
  const plans = await plansList();
  const hist = await q<{ id: number; submitted_at: Date; plan_id: string; cycle: string; amount: number; method: string; tid: string; status: string; reason: string | null }>('SELECT id, submitted_at, plan_id, cycle, amount, method, tid, status, reason FROM payments WHERE merchant_id = ? ORDER BY submitted_at DESC LIMIT 24', [s.id]);
  const set = await q<{ k: string; v: string }>("SELECT k, v FROM settings WHERE k IN ('bankName','accountTitle','accountNumber','iban','jazzcashNumber','jazzcashName')");
  const pay: Record<string, string> = {}; set.forEach((x) => { try { pay[x.k] = String(JSON.parse(x.v) ?? ''); } catch { pay[x.k] = x.v; } });
  const pending = hist.find((h) => h.status === 'pending');
  const d = s.daysLeft;
  return (
    <>
      <div className="card"><div className="card-head"><h2>Current plan</h2><Badge s={d == null || d > 0 ? 'active' : 'expired'}>{d == null || d > 0 ? 'Active' : 'Expired'}</Badge></div>
        <div className="card-body row between"><div><div style={{ fontSize: 24, fontWeight: 700 }}>{s.planName} <span className="muted" style={{ fontSize: 15, fontWeight: 500 }}>{s.cycle === 'yearly' ? 'Yearly' : 'Monthly'}</span></div>
          <p className="muted">{s.expiresAt ? (d! > 0 ? `Renews on ${fmtDate(s.expiresAt)} · ${d} day${d === 1 ? '' : 's'} left` : `Expired on ${fmtDate(s.expiresAt)}`) : 'Active'}</p></div></div>
        {pending ? <div className="card-foot" style={{ justifyContent: 'flex-start' }}><span className="small"><Icon name="clock" size={14} /> Payment of {rs(pending.amount)} sent {rel(pending.submitted_at)}. We’re checking it, usually within a few hours.</span></div> : null}</div>
      {!pending ? <RenewForm plans={plans.map((p) => ({ id: p.id, name: p.name, monthly: p.monthly, yearly: p.yearly, staff: p.staff_accounts }))} current={s.plan} cycle={s.cycle} pay={pay} /> : null}
      <div className="card"><div className="card-head"><h2>Billing history</h2></div>
        {hist.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Plan</th><th>Method</th><th className="num">Amount</th><th>Status</th></tr></thead><tbody>
          {hist.map((b) => <tr key={b.id}><td>{fmtDate(b.submitted_at)}</td><td>{(plans.find((p) => p.id === b.plan_id)?.name || b.plan_id)} · {b.cycle === 'yearly' ? 'Yearly' : 'Monthly'}</td><td>{b.method}{b.tid ? <span className="sub">TID {b.tid}</span> : null}</td><td className="num strong">{rs(b.amount)}</td>
            <td>{b.status === 'approved' ? <Badge s="paid">Approved</Badge> : b.status === 'pending' ? <Badge s="pending">Under review</Badge> : <><Badge s="failed">Rejected</Badge>{b.reason ? <span className="sub">{b.reason}</span> : null}</>}</td></tr>)}
        </tbody></table></div> : <div className="card-body muted">No payments yet.</div>}</div>
    </>
  );
}

async function Couriers({ s }: { s: Store }) {
  const lcs = await getAccount<LeopardsCreds>(s.id, 'leopards');
  const tcs = await getAccount<TcsCreds>(s.id, 'tcs');
  const hint = (v?: string) => (v ? 'Saved (…' + v.slice(-4) + '). Leave empty to keep it' : '');
  const Head = ({ name, color, on, test, desc }: { name: string; color: string; on: boolean; test?: boolean; desc: string }) => (
    <div className="card-head"><div className="row"><span className="app-icon" style={{ background: color, width: 40, height: 40, borderRadius: 10 }}>{name.charAt(0)}</span><div><h2>{name}</h2><p>{desc}</p></div></div>
      {on ? <Badge s="connected">{test ? 'Connected · test mode' : 'Connected'}</Badge> : <Badge s="off">Not connected</Badge>}</div>);
  return (
    <>
      {!secretReady() ? <div className="notice warn"><span>Courier linking isn’t switched on for this server yet (APP_SECRET missing). Please contact Vecho support.</span></div> : null}
      <div className="notice"><span>Link your own courier account to book parcels, print airway bills and track deliveries from each order. Your API details come from your courier account manager. Use <b>test mode</b> with the courier’s test (staging) details first.</span></div>
      <ActionForm action={saveCourierAction} className="card">
        <input type="hidden" name="courier" value="leopards" />
        <Head name="Leopards" color="#c2410c" on={!!lcs} test={lcs?.settings.test} desc="Book with Leopards COD and get the tracking number and slip instantly." />
        <div className="card-body form-grid">
          <div className="field"><label htmlFor="lk">API key</label><input id="lk" name="apiKey" autoComplete="off" placeholder={hint(lcs?.creds.apiKey)} /></div>
          <div className="field"><label htmlFor="lp">API password</label><input id="lp" name="apiPassword" type="password" autoComplete="off" placeholder={hint(lcs?.creds.apiPassword)} /></div>
          <div className="field"><label htmlFor="lo">Pickup (origin) city</label><input id="lo" name="originCity" defaultValue={lcs?.settings.originCity} placeholder="Lahore" /><span className="help">Leave empty to use the city on your Leopards account</span></div>
          <label className="switch" style={{ alignSelf: 'end' }}><input type="checkbox" name="test" defaultChecked={lcs?.settings.test} />Test mode (Leopards staging)</label>
        </div>
        <div className="card-foot">{lcs ? <ActionButton action={disconnectCourierAction} fields={{ courier: 'leopards' }} className="btn btn-ghost btn-sm" confirm="Disconnect Leopards?">Disconnect</ActionButton> : null}<Submit>{lcs ? 'Save & test' : 'Connect Leopards'}</Submit></div>
      </ActionForm>
      <ActionForm action={saveCourierAction} className="card">
        <input type="hidden" name="courier" value="tcs" />
        <Head name="TCS" color="#b91c1c" on={!!tcs} test={tcs?.settings.test} desc="Book TCS COD shipments, print labels and track parcels." />
        <div className="card-body form-grid">
          <div className="field"><label htmlFor="tu">API username</label><input id="tu" name="username" autoComplete="off" placeholder={hint(tcs?.creds.username)} /></div>
          <div className="field"><label htmlFor="tp">API password</label><input id="tp" name="password" type="password" autoComplete="off" placeholder={hint(tcs?.creds.password)} /></div>
          <div className="field"><label htmlFor="ta">TCS account number</label><input id="ta" name="account" autoComplete="off" placeholder={hint(tcs?.creds.account)} /></div>
          <div className="field"><label htmlFor="tc">Cost center code</label><input id="tc" name="costCenter" autoComplete="off" placeholder={hint(tcs?.creds.costCenter)} /><span className="help">From TCS envio → Cost center setup</span></div>
          <div className="field"><label htmlFor="ts">Service code</label><input id="ts" name="serviceCode" defaultValue={tcs?.settings.serviceCode || 'O'} maxLength={6} /><span className="help">From your TCS account manager (e.g. O for Overnight)</span></div>
          <div className="field"><label htmlFor="to">Pickup city</label><input id="to" name="originCity" defaultValue={tcs?.settings.originCity} placeholder="Lahore" /></div>
          <div className="field"><label htmlFor="tn">Shipper name</label><input id="tn" name="shipperName" defaultValue={tcs?.settings.shipperName || s.name} maxLength={50} /></div>
          <div className="field"><label htmlFor="tm">Shipper mobile</label><input id="tm" name="shipperMobile" defaultValue={tcs?.settings.shipperMobile || s.phone} inputMode="tel" /></div>
          <div className="field full"><label htmlFor="tad">Pickup address</label><input id="tad" name="shipperAddress" defaultValue={tcs?.settings.shipperAddress} maxLength={120} /></div>
          <label className="switch full"><input type="checkbox" name="test" defaultChecked={tcs?.settings.test} />Test mode (TCS sandbox)</label>
        </div>
        <div className="card-foot">{tcs ? <ActionButton action={disconnectCourierAction} fields={{ courier: 'tcs' }} className="btn btn-ghost btn-sm" confirm="Disconnect TCS?">Disconnect</ActionButton> : null}<Submit>{tcs ? 'Save & test' : 'Connect TCS'}</Submit></div>
      </ActionForm>
      <div className="card"><div className="card-head"><div><h2>More couriers</h2><p>PostEx, M&amp;P, Trax and others.</p></div><Soon /></div></div>
    </>
  );
}

function Contact({ st, url }: { st: Settings; url: string }) {
  const c = st.contact;
  const row = (k: 'email' | 'phone' | 'subject', label: string) => (
    <tr><td className="strong">{label}</td><td><label className="switch"><input type="checkbox" name={k + '_show'} defaultChecked={c.fields[k].show} aria-label={'Show ' + label} /></label></td><td><label className="switch"><input type="checkbox" name={k + '_req'} defaultChecked={c.fields[k].required} aria-label={label + ' required'} /></label></td></tr>);
  return (
    <ActionForm action={saveContactAction} className="stack">
      <div className="card"><div className="card-head"><div><h2>Contact page</h2><p>{url.replace('https://', '')}/contact · messages arrive in <a href="/messages">Messages</a></p></div><a className="btn btn-ghost btn-sm" href={url + '/contact'} target="_blank" rel="noopener"><Icon name="eye" size={14} />View</a></div>
        <div className="card-body col">
          <div className="field"><label htmlFor="ch">Heading</label><input id="ch" name="heading" defaultValue={c.heading} maxLength={80} /></div>
          <div className="field"><label htmlFor="ct">Text</label><textarea id="ct" name="text" rows={3} defaultValue={c.text} maxLength={600} /></div>
          <label className="switch"><input type="checkbox" name="showWhatsapp" defaultChecked={c.showWhatsapp} />Show WhatsApp, phone and email cards</label>
        </div></div>
      <div className="card"><div className="card-head"><div><h2>Form fields</h2><p>Name and Message are always shown and required.</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>Field</th><th>Show</th><th>Required</th></tr></thead><tbody>{row('phone', 'Phone number')}{row('email', 'Email')}{row('subject', 'Subject')}</tbody></table></div></div>
      <div className="card"><div className="card-head"><div><h2>Map</h2><p>A full-width Google Map at the bottom of the contact page.</p></div></div>
        <div className="card-body col">
          <label className="switch"><input type="checkbox" name="showMap" defaultChecked={c.showMap} />Show map</label>
          <div className="field"><label htmlFor="mq">Shop address or area</label><input id="mq" name="mapQuery" defaultValue={c.mapQuery || st.general.address} maxLength={200} placeholder="Shop 12, Liberty Market, Lahore" /></div>
          {c.showMap && c.mapQuery ? <div className="video-frame wide" style={{ maxWidth: 520 }}><iframe title="Map preview" loading="lazy" src={'https://www.google.com/maps?output=embed&q=' + encodeURIComponent(c.mapQuery)} /></div> : null}
        </div></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Submit>Save</Submit></div>
    </ActionForm>
  );
}
