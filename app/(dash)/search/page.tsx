import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { prettyPhone, rs } from '@/lib/format';
import { Badge, Empty, PageHead } from '@/components/ui';

export const metadata = { title: 'Search' };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const s = await requireStore();
  const raw = ((await searchParams).q || '').trim().slice(0, 60);
  const like = '%' + raw + '%', digits = raw.replace(/\D/g, '').replace(/^92/, '0');
  const [orders, products, customers] = raw ? await Promise.all([
    q<{ id: number; number: number; name: string; total: number; status: string }>('SELECT id, number, name, total, status FROM orders WHERE merchant_id = ? AND (number = ? OR name LIKE ? OR (? <> \'\' AND phone LIKE ?)) ORDER BY created_at DESC LIMIT 10', [s.id, Number(raw.replace('#', '')) || -1, like, digits, '%' + digits + '%']),
    q<{ id: number; name: string; price: number; status: string }>('SELECT id, name, price, status FROM products WHERE merchant_id = ? AND (name LIKE ? OR sku LIKE ? OR tags LIKE ?) LIMIT 10', [s.id, like, like, like]),
    q<{ id: number; name: string; phone: string; city: string }>('SELECT id, name, phone, city FROM customers WHERE merchant_id = ? AND (name LIKE ? OR (? <> \'\' AND phone LIKE ?)) LIMIT 10', [s.id, like, digits, '%' + digits + '%']),
  ]) : [[], [], []];
  const none = !orders.length && !products.length && !customers.length;
  return (
    <>
      <PageHead title={raw ? `Results for “${raw}”` : 'Search'} sub="Orders, products and customers" />
      {none ? <div className="card"><Empty icon="search" title={raw ? 'Nothing found' : 'Type in the search bar above'} text={raw ? 'Try an order number, a name or a phone number.' : undefined} /></div> : null}
      {orders.length ? <section className="card search-page"><div className="card-head"><h2>Orders</h2></div>{orders.map((o) => <Link key={o.id} className="hit" href={'/orders/' + o.id}><span><b>#{o.number}</b> · {o.name}</span><span className="row"><Badge s={o.status} />{rs(o.total)}</span></Link>)}</section> : null}
      {products.length ? <section className="card search-page"><div className="card-head"><h2>Products</h2></div>{products.map((p) => <Link key={p.id} className="hit" href={'/products/' + p.id}><span>{p.name}</span><span className="row"><Badge s={p.status} />{rs(p.price)}</span></Link>)}</section> : null}
      {customers.length ? <section className="card search-page"><div className="card-head"><h2>Customers</h2></div>{customers.map((c) => <Link key={c.id} className="hit" href={'/customers/' + c.id}><span>{c.name}</span><span className="muted">{prettyPhone(c.phone)} · {c.city}</span></Link>)}</section> : null}
    </>
  );
}
