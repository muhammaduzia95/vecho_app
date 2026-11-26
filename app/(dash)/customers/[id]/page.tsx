import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStore } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { fmtDate, prettyPhone, rs, waLink } from '@/lib/format';
import { Badge, PageHead } from '@/components/ui';
import { ActionForm, FormModal, RowLink, Submit } from '@/components/client';
import Icon from '@/components/Icon';
import { customerNoteAction, saveCustomerAction } from '@/app/actions/catalog';
import CustomerFields from '@/components/CustomerFields';

export const metadata = { title: 'Customer' };

export default async function Customer({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStore();
  const c = await one<{ id: number; name: string; phone: string; email: string; city: string; address: string; notes: string | null; created_at: Date }>('SELECT * FROM customers WHERE id = ? AND merchant_id = ?', [Number((await params).id), s.id]);
  if (!c) notFound();
  const os = await q<{ id: number; number: number; created_at: Date; status: string; total: number }>('SELECT id, number, created_at, status, total FROM orders WHERE customer_id = ? AND merchant_id = ? ORDER BY created_at DESC', [c.id, s.id]);
  const del = os.filter((o) => o.status === 'delivered');
  return (
    <>
      <PageHead back={{ href: '/customers', label: 'Customers' }} title={c.name} sub={'Customer since ' + fmtDate(c.created_at)}
        actions={<><a className="btn btn-wa" target="_blank" rel="noopener" href={waLink(c.phone)}><Icon name="wa" size={16} />WhatsApp</a><Link className="btn btn-secondary" href="/orders/new">Create order</Link></>} />
      <section className="stats">
        <div className="card stat"><span className="label">Orders</span><span className="value">{os.length}</span></div>
        <div className="card stat"><span className="label">Spent</span><span className="value">{rs(del.reduce((a, o) => a + o.total, 0))}</span><span className="sub">Delivered orders</span></div>
        <div className="card stat"><span className="label">Average order</span><span className="value">{rs(os.length ? os.reduce((a, o) => a + o.total, 0) / os.length : 0)}</span></div>
        <div className="card stat"><span className="label">Returned / cancelled</span><span className="value">{os.filter((o) => ['returned', 'cancelled'].includes(o.status)).length}</span></div>
      </section>
      <div className="split">
        <div className="card"><div className="card-head"><h2>Orders</h2></div>{os.length ? <div className="table-wrap"><table><tbody>{os.map((o) => <RowLink key={o.id} href={'/orders/' + o.id}><td><Link className="strong" href={'/orders/' + o.id}>#{o.number}</Link></td><td>{fmtDate(o.created_at)}</td><td><Badge s={o.status} /></td><td className="num strong">{rs(o.total)}</td></RowLink>)}</tbody></table></div> : <div className="card-body muted">No orders yet.</div>}</div>
        <div className="stack">
          <div className="card"><div className="card-head"><h2>Contact</h2><FormModal button="Edit" buttonClass="link-btn" title={'Edit ' + c.name} action={saveCustomerAction} resetOnOk={false}><CustomerFields c={c} /></FormModal></div>
            <div className="card-body"><dl className="kv"><div><dt>Phone</dt><dd>{prettyPhone(c.phone)}</dd></div><div><dt>Email</dt><dd>{c.email || '–'}</dd></div><div><dt>Address</dt><dd>{c.address || '–'}</dd></div><div><dt>City</dt><dd>{c.city || '–'}</dd></div></dl></div></div>
          <div className="card"><div className="card-head"><h2>Notes</h2></div>
            <ActionForm action={customerNoteAction} className="card-body col" style={{ gap: 10 }}><input type="hidden" name="id" value={c.id} /><div className="field"><label className="sr-only" htmlFor="cn">Notes</label><textarea id="cn" name="notes" rows={3} defaultValue={c.notes || ''} placeholder="e.g. Prefers evening delivery" /></div><Submit className="btn btn-secondary btn-sm">Save</Submit></ActionForm></div>
        </div>
      </div>
    </>
  );
}
