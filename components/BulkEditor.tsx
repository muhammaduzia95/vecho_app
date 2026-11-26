'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ActionForm, Submit, toast } from './client';
import { Thumb } from './ui';
import { bulkEditAction } from '@/app/actions/products';

type V = { id: number; title: string; price: number; stock: number; sku: string };
type P = { id: number; name: string; image: string | null; status: string; category_id: number | null; compare_at: number; cost: number; variants: V[] };
type Change = { status?: string; category_id?: number | null; compare_at?: number; cost?: number; variants?: Record<number, Partial<V>> };

export default function BulkEditor({ products, categories }: { products: P[]; categories: { id: number; name: string }[] }) {
  const router = useRouter();
  const [ch, setCh] = useState<Record<number, Change>>({});
  const [adj, setAdj] = useState({ mode: 'pct', dir: 'up', n: 10, round: '10' });
  const set = (pid: number, k: keyof Change, v: unknown) => setCh((c) => ({ ...c, [pid]: { ...c[pid], [k]: v } }));
  const setV = (pid: number, vid: number, k: keyof V, v: unknown) => setCh((c) => ({ ...c, [pid]: { ...c[pid], variants: { ...(c[pid]?.variants || {}), [vid]: { ...(c[pid]?.variants?.[vid] || {}), [k]: v } } } }));
  const val = <K extends keyof P>(p: P, k: K): P[K] => ((ch[p.id] as Record<string, unknown> | undefined)?.[k as string] ?? p[k]) as P[K];
  const vval = (p: P, v: V, k: keyof V) => (ch[p.id]?.variants?.[v.id]?.[k] ?? v[k]) as number | string;
  const dirty = (p: P, k: string) => ch[p.id] && k in ch[p.id] && (ch[p.id] as Record<string, unknown>)[k] !== (p as unknown as Record<string, unknown>)[k];
  const vdirty = (p: P, v: V, k: keyof V) => { const x = ch[p.id]?.variants?.[v.id]?.[k]; return x !== undefined && x !== v[k]; };
  const payload = useMemo(() => Object.entries(ch).map(([id, c]) => ({ id: Number(id), ...c, variants: c.variants ? Object.entries(c.variants).map(([vid, x]) => ({ id: Number(vid), ...x })) : undefined })), [ch]);
  const count = payload.length;

  const applyPrices = () => {
    const r = Number(adj.round) || 1;
    const next = { ...ch };
    products.forEach((p) => p.variants.forEach((v) => {
      const cur = Number(vval(p, v, 'price'));
      let n = adj.mode === 'pct' ? cur * (1 + (adj.dir === 'up' ? 1 : -1) * adj.n / 100) : cur + (adj.dir === 'up' ? 1 : -1) * adj.n;
      n = Math.max(r, Math.round(n / r) * r);
      next[p.id] = { ...next[p.id], variants: { ...(next[p.id]?.variants || {}), [v.id]: { ...(next[p.id]?.variants?.[v.id] || {}), price: n } } };
    }));
    setCh(next); toast('Prices updated below. Press Save to keep them');
  };
  const applyAll = (k: 'status' | 'category_id', v: unknown) => { const next = { ...ch }; products.forEach((p) => { next[p.id] = { ...next[p.id], [k]: v }; }); setCh(next); };
  const input = (props: React.InputHTMLAttributes<HTMLInputElement> & { dirty?: boolean }) => { const { dirty: d, ...rest } = props; return <input {...rest} className={d ? 'dirty' : ''} />; };

  return (
    <>
      <section className="card"><div className="card-head"><div><h2>Change everything at once</h2><p>Applies to all {products.length} products below. Nothing is saved until you press Save.</p></div></div>
        <div className="card-body row" style={{ gap: 16, alignItems: 'flex-end' }}>
          <div className="row" style={{ gap: 6 }}>
            <div className="field"><label htmlFor="adir">Prices</label><select id="adir" value={adj.dir} onChange={(e) => setAdj({ ...adj, dir: e.target.value })}><option value="up">Increase by</option><option value="down">Decrease by</option></select></div>
            <div className="field"><label htmlFor="an" className="sr-only">Amount</label><input id="an" type="number" min={0} value={adj.n} onChange={(e) => setAdj({ ...adj, n: Math.max(0, Number(e.target.value) || 0) })} style={{ width: 90 }} /></div>
            <div className="field"><label htmlFor="am" className="sr-only">Unit</label><select id="am" value={adj.mode} onChange={(e) => setAdj({ ...adj, mode: e.target.value })}><option value="pct">%</option><option value="rs">Rs</option></select></div>
            <div className="field"><label htmlFor="ar">Round to</label><select id="ar" value={adj.round} onChange={(e) => setAdj({ ...adj, round: e.target.value })}><option value="1">Rs 1</option><option value="10">Rs 10</option><option value="50">Rs 50</option><option value="100">Rs 100</option></select></div>
            <button type="button" className="btn btn-secondary" onClick={applyPrices}>Apply</button>
          </div>
          <div className="field"><label htmlFor="allst">Status for all</label><select id="allst" value="" onChange={(e) => e.target.value && applyAll('status', e.target.value)}><option value="">Choose…</option><option value="active">Active</option><option value="draft">Draft</option></select></div>
          <div className="field"><label htmlFor="allcat">Category for all</label><select id="allcat" value="" onChange={(e) => e.target.value && applyAll('category_id', Number(e.target.value) || null)}><option value="">Choose…</option><option value="0">No category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        </div></section>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="table-wrap"><table className="bulk-grid">
          <thead><tr><th style={{ minWidth: 220 }}>Product</th><th style={{ width: 110 }}>Status</th><th style={{ width: 150 }}>Category</th><th style={{ width: 110 }}>Price (Rs)</th><th style={{ width: 110 }}>Compare at</th><th style={{ width: 100 }}>Cost</th><th style={{ width: 90 }}>Stock</th><th style={{ width: 120 }}>SKU</th></tr></thead>
          <tbody>{products.map((p) => {
            const one = p.variants.length === 1 ? p.variants[0] : null;
            return [
              <tr key={p.id}>
                <td><div className="cell-prod"><Thumb url={p.image} name={p.name} size={32} /><span className="strong" style={{ fontSize: 13 }}>{p.name}</span></div></td>
                <td><select aria-label={'Status of ' + p.name} className={dirty(p, 'status') ? 'dirty' : ''} value={val(p, 'status')} onChange={(e) => set(p.id, 'status', e.target.value)}><option value="active">Active</option><option value="draft">Draft</option></select></td>
                <td><select aria-label={'Category of ' + p.name} className={dirty(p, 'category_id') ? 'dirty' : ''} value={val(p, 'category_id') || 0} onChange={(e) => set(p.id, 'category_id', Number(e.target.value) || null)}><option value={0}>None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
                <td>{one ? input({ type: 'number', min: 1, 'aria-label': 'Price of ' + p.name, value: vval(p, one, 'price'), dirty: vdirty(p, one, 'price'), onChange: (e) => setV(p.id, one.id, 'price', Number(e.target.value) || 0) }) : <span className="faint small">{p.variants.length} variants ↓</span>}</td>
                <td>{input({ type: 'number', min: 0, 'aria-label': 'Compare-at price of ' + p.name, value: val(p, 'compare_at') || '', dirty: !!dirty(p, 'compare_at'), onChange: (e) => set(p.id, 'compare_at', Number(e.target.value) || 0) })}</td>
                <td>{input({ type: 'number', min: 0, 'aria-label': 'Cost of ' + p.name, value: val(p, 'cost') || '', dirty: !!dirty(p, 'cost'), onChange: (e) => set(p.id, 'cost', Number(e.target.value) || 0) })}</td>
                <td>{one ? input({ type: 'number', min: 0, 'aria-label': 'Stock of ' + p.name, value: vval(p, one, 'stock'), dirty: vdirty(p, one, 'stock'), onChange: (e) => setV(p.id, one.id, 'stock', Math.max(0, Number(e.target.value) || 0)) }) : null}</td>
                <td>{one ? input({ 'aria-label': 'SKU of ' + p.name, value: vval(p, one, 'sku'), dirty: vdirty(p, one, 'sku'), onChange: (e) => setV(p.id, one.id, 'sku', e.target.value) }) : null}</td>
              </tr>,
              ...(one ? [] : p.variants.map((v) => (
                <tr key={p.id + '-' + v.id} className="var">
                  <td className="small muted">{v.title}</td><td /><td />
                  <td>{input({ type: 'number', min: 1, 'aria-label': `Price of ${p.name} ${v.title}`, value: vval(p, v, 'price'), dirty: vdirty(p, v, 'price'), onChange: (e) => setV(p.id, v.id, 'price', Number(e.target.value) || 0) })}</td>
                  <td /><td />
                  <td>{input({ type: 'number', min: 0, 'aria-label': `Stock of ${p.name} ${v.title}`, value: vval(p, v, 'stock'), dirty: vdirty(p, v, 'stock'), onChange: (e) => setV(p.id, v.id, 'stock', Math.max(0, Number(e.target.value) || 0)) })}</td>
                  <td>{input({ 'aria-label': `SKU of ${p.name} ${v.title}`, value: vval(p, v, 'sku'), dirty: vdirty(p, v, 'sku'), onChange: (e) => setV(p.id, v.id, 'sku', e.target.value) })}</td>
                </tr>
              ))),
            ];
          })}</tbody>
        </table></div>
        <ActionForm action={bulkEditAction} className="sticky-bar" onOk={() => { setCh({}); router.refresh(); }}>
          <input type="hidden" name="rows" value={JSON.stringify(payload)} />
          <span className="muted small" style={{ marginRight: 'auto' }}>{count ? `${count} product${count === 1 ? '' : 's'} changed` : 'No changes yet'}</span>
          <button type="button" className="btn btn-secondary" disabled={!count} onClick={() => setCh({})}>Discard</button>
          <Submit disabled={!count}>Save changes</Submit>
        </ActionForm>
      </section>
    </>
  );
}
