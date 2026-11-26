'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ActionForm, RowLink, Submit } from './client';
import { Badge } from './ui';
import Icon from './Icon';
import { fmtShort, PAY_LABEL, prettyPhone, rel, rs } from '@/lib/format';
import { bulkOrdersAction } from '@/app/actions/orders';

type Row = { id: number; number: number; name: string; phone: string; city: string; total: number; status: string; payment_method: string; payment_status: string; source: string; created_at: string; items: number };

const payBadge = (o: Row) => o.payment_status === 'paid' ? <Badge s="paid">{o.payment_method === 'cod' ? 'COD collected' : 'Paid'}</Badge>
  : o.payment_status === 'awaiting' ? <Badge s="pending">Check {PAY_LABEL[o.payment_method]}</Badge>
  : o.payment_status === 'failed' ? <Badge s="failed">Not received</Badge> : <Badge s="unpaid">{o.payment_method === 'cod' ? 'COD due' : 'Unpaid'}</Badge>;

export default function OrdersTable({ rows }: { rows: Row[] }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <>
      {sel.size ? (
        <ActionForm action={bulkOrdersAction} className="bulkbar" onOk={() => setSel(new Set())}>
          <input type="hidden" name="ids" value={[...sel].join(',')} />
          <b>{sel.size} selected</b>
          <Submit className="btn btn-secondary btn-sm" name="op" value="confirmed">Mark confirmed</Submit>
          <Submit className="btn btn-secondary btn-sm" name="op" value="shipped">Mark shipped</Submit>
          <Submit className="btn btn-secondary btn-sm" name="op" value="delivered">Mark delivered</Submit>
          <a className="btn btn-secondary btn-sm" href={'/print/orders?ids=' + [...sel].join(',')} target="_blank" rel="noopener"><Icon name="print" size={14} />Packing slips</a>
          <button type="button" className="link-btn" style={{ marginLeft: 'auto' }} onClick={() => setSel(new Set())}>Clear</button>
        </ActionForm>
      ) : null}
      <div className="table-wrap"><table>
        <thead><tr><th className="check"><input type="checkbox" aria-label="Select all" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} /></th><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Payment</th><th>Status</th><th className="num">Total</th></tr></thead>
        <tbody>{rows.map((o) => (
          <RowLink key={o.id} href={'/orders/' + o.id}>
            <td className="check"><input type="checkbox" checked={sel.has(o.id)} onChange={() => toggle(o.id)} aria-label={'Select order ' + o.number} /></td>
            <td><Link className="strong" href={'/orders/' + o.id}>#{o.number}</Link>{o.source !== 'Store' ? <span className="sub">{o.source}</span> : null}</td>
            <td className="nowrap">{fmtShort(o.created_at)}<span className="sub">{rel(o.created_at)}</span></td>
            <td>{o.name}<span className="sub">{prettyPhone(o.phone)} · {o.city}</span></td>
            <td>{Number(o.items)} item{Number(o.items) === 1 ? '' : 's'}</td>
            <td>{payBadge(o)}</td>
            <td><Badge s={o.status} /></td>
            <td className="num strong">{rs(o.total)}</td>
          </RowLink>
        ))}</tbody>
      </table></div>
    </>
  );
}
