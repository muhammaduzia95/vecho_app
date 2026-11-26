import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { CITIES, prettyPhone, rel, rs } from '@/lib/format';
import CustomerFields from '@/components/CustomerFields';
import { Badge, Empty, PageHead } from '@/components/ui';
import { AutoSubmitSelect, FormModal, RowLink } from '@/components/client';
import Icon from '@/components/Icon';
import { saveCustomerAction } from '@/app/actions/catalog';

export const metadata = { title: 'Customers' };

export default async function Customers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireStore();
  const sp = await searchParams;
  const qs = (sp.q || '').trim().slice(0, 60), city = sp.city || '';
  const where = ['c.merchant_id = ?'], args: unknown[] = [s.id];
  if (city) { where.push('c.city = ?'); args.push(city); }
  if (qs) { where.push('(c.name LIKE ? OR c.phone LIKE ?)'); args.push('%' + qs + '%', '%' + qs.replace(/\D/g, '').replace(/^92/, '0') + '%'); }
  const rows = await q<{ id: number; name: string; phone: string; city: string; n: number; spent: number; last: Date | null; del: number; bad: number }>(
    `SELECT c.id, c.name, c.phone, c.city, COUNT(o.id) AS n, COALESCE(SUM(IF(o.status='delivered', o.total, 0)),0) AS spent, MAX(o.created_at) AS last,
            SUM(o.status = 'delivered') AS del, SUM(o.status IN ('returned')) AS bad
       FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE ${where.join(' AND ')} GROUP BY c.id ORDER BY spent DESC, c.created_at DESC LIMIT 500`, args);
  return (
    <>
      <PageHead title="Customers" sub="Everyone who has ordered from your store." actions={<>
        <a className="btn btn-secondary" href="/export/customers"><Icon name="download" size={16} />Export</a>
        <FormModal button={<><Icon name="plus" size={16} />Add customer</>} title="Add customer" action={saveCustomerAction} submit="Add customer"><CustomerFields /></FormModal></>} />
      <section className="card">
        <form className="toolbar" method="get"><label className="search"><span className="sr-only">Search customers</span><Icon name="search" size={16} /><input type="search" name="q" defaultValue={qs} placeholder="Name or phone" /></label>
          <div className="filters"><AutoSubmitSelect name="city" defaultValue={city} aria-label="City"><option value="">All cities</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</AutoSubmitSelect></div></form>
        {rows.length ? <div className="table-wrap"><table><thead><tr><th>Customer</th><th>City</th><th className="num">Orders</th><th className="num">Spent</th><th>Last order</th><th>Delivery success</th></tr></thead><tbody>
          {rows.map((x) => { const d = Number(x.del), b = Number(x.bad), rate = d + b ? Math.round((d / (d + b)) * 100) : null; return (
            <RowLink key={x.id} href={'/customers/' + x.id}><td><Link className="strong" style={{ color: 'var(--ink)', textDecoration: 'none' }} href={'/customers/' + x.id}>{x.name}</Link><span className="sub">{prettyPhone(x.phone)}</span></td><td>{x.city}</td><td className="num">{Number(x.n)}</td><td className="num">{rs(x.spent)}</td><td>{x.last ? rel(x.last) : '–'}</td>
              <td>{rate == null ? <span className="faint">–</span> : rate >= 80 ? <Badge s="delivered">{rate}%</Badge> : rate >= 50 ? <Badge s="pending">{rate}%</Badge> : <Badge s="returned">{rate}% · risky</Badge>}</td></RowLink>); })}
        </tbody></table></div> : <Empty icon="customers" title="No customers found" text={qs || city ? 'Try a different search.' : 'Customers are added automatically when they order.'} />}
      </section>
    </>
  );
}
