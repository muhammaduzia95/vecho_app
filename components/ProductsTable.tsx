'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ActionForm, RowLink, Submit } from './client';
import { Badge, Thumb } from './ui';
import Icon from './Icon';
import { rs } from '@/lib/format';
import { bulkProductsAction, deleteProductsAction } from '@/app/actions/products';

type Row = { id: number; name: string; sku: string; status: string; price: number; compare_at: number; stock: number; variants: number; track_stock: number; category: string | null; image: string | null; video_url: string | null };

export default function ProductsTable({ rows, low, categories }: { rows: Row[]; low: number; categories: { id: number; name: string }[] }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const list = [...sel].join(',');
  const stock = (p: Row) => !p.track_stock ? <span className="faint">Not tracked</span> : p.stock <= 0 ? <Badge s="cancelled">Sold out</Badge> : p.stock <= low ? <Badge s="pending">{p.stock} left</Badge> : <span>{p.stock} in stock</span>;
  return (
    <>
      {sel.size ? (
        <div className="bulkbar" style={{ flexWrap: 'wrap' }}>
          <b>{sel.size} selected</b>
          <Link className="btn btn-primary btn-sm" href={'/products/bulk?ids=' + list}><Icon name="edit" size={14} />Bulk edit</Link>
          <ActionForm action={bulkProductsAction} onOk={() => setSel(new Set())} style={{ display: 'contents' }}>
            <input type="hidden" name="ids" value={list} />
            <Submit className="btn btn-secondary btn-sm" name="op" value="active">Set active</Submit>
            <Submit className="btn btn-secondary btn-sm" name="op" value="draft">Set draft</Submit>
          </ActionForm>
          <ActionForm action={bulkProductsAction} onOk={() => setSel(new Set())} className="row" style={{ gap: 6 }}>
            <input type="hidden" name="ids" value={list} /><input type="hidden" name="op" value="category" />
            <select name="category_id" aria-label="Move to category" style={{ height: 32, border: '1px solid var(--border-strong)', borderRadius: 6, padding: '0 6px', fontSize: 13 }}><option value="0">No category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <Submit className="btn btn-secondary btn-sm">Move</Submit>
          </ActionForm>
          <ActionForm action={deleteProductsAction} onOk={() => setSel(new Set())} confirm={`Delete ${sel.size} product(s)? Past orders keep their details.`} style={{ display: 'contents' }}>
            <input type="hidden" name="ids" value={list} /><Submit className="btn btn-danger btn-sm"><Icon name="trash" size={14} />Delete</Submit>
          </ActionForm>
          <button type="button" className="link-btn" style={{ marginLeft: 'auto' }} onClick={() => setSel(new Set())}>Clear</button>
        </div>
      ) : null}
      <div className="table-wrap"><table>
        <thead><tr><th className="check"><input type="checkbox" aria-label="Select all" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} /></th><th>Product</th><th>Status</th><th>Inventory</th><th>Category</th><th className="num">Price</th></tr></thead>
        <tbody>{rows.map((p) => (
          <RowLink key={p.id} href={'/products/' + p.id}>
            <td className="check"><input type="checkbox" checked={sel.has(p.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} aria-label={'Select ' + p.name} /></td>
            <td><div className="cell-prod"><Thumb url={p.image} name={p.name} /><div><Link className="strong" style={{ color: 'var(--ink)', textDecoration: 'none' }} href={'/products/' + p.id}>{p.name}</Link><span className="sub">{p.variants > 1 ? p.variants + ' variants' : p.sku}{p.video_url ? <> · <Icon name="video" size={12} className="inline" /> video</> : null}</span></div></div></td>
            <td><Badge s={p.status} /></td><td>{stock(p)}</td><td>{p.category || <span className="faint">–</span>}</td>
            <td className="num"><span className="strong">{rs(p.price)}</span>{p.compare_at > p.price ? <span className="sub"><s>{rs(p.compare_at)}</s></span> : null}</td>
          </RowLink>
        ))}</tbody>
      </table></div>
    </>
  );
}
