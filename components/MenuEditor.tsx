'use client';
import { useState } from 'react';
import { ActionForm, Submit } from './client';
import Icon from './Icon';
import { saveMenuAction } from '@/app/actions/store';

type Item = { label: string; type: string; ref: string; child: boolean };
type Opts = { categories: { id: number; name: string }[]; pages: { slug: string; title: string }[]; products: { id: number; name: string }[] };
const TYPE_LABEL: Record<string, string> = { home: 'Home page', all: 'All products', category: 'Category', page: 'Page', product: 'Product', url: 'Web link' };

export default function MenuEditor({ menu, title, hint, items: start, opts }: { menu: 'header' | 'footer'; title: string; hint: string; items: Item[]; opts: Opts }) {
  const [items, setItems] = useState<Item[]>(start);
  const [dirty, setDirty] = useState(false);
  const upd = (next: Item[]) => { setItems(next); setDirty(true); };
  const set = (i: number, k: keyof Item, v: string | boolean) => upd(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= items.length) return; const n = [...items]; [n[i], n[j]] = [n[j], n[i]]; if (n[0]) n[0] = { ...n[0], child: false }; upd(n); };
  const desc = (it: Item) => it.type === 'category' ? opts.categories.find((c) => String(c.id) === it.ref)?.name : it.type === 'page' ? opts.pages.find((p) => p.slug === it.ref)?.title : it.type === 'product' ? opts.products.find((p) => String(p.id) === it.ref)?.name : it.type === 'url' ? it.ref : '';
  const add = (type: string, ref: string, label: string) => upd([...items, { label, type, ref, child: false }]);
  return (
    <ActionForm action={saveMenuAction} className="card" onOk={() => setDirty(false)}>
      <input type="hidden" name="menu" value={menu} /><input type="hidden" name="items" value={JSON.stringify(items)} />
      <div className="card-head"><div><h2>{title}</h2><p>{hint}</p></div><Submit className="btn btn-primary btn-sm" disabled={!dirty}>Save menu</Submit></div>
      <div className="card-body col">
        {items.length ? <ul className="menu-tree">{items.map((it, i) => (
          <li key={i} className={it.child ? 'child' : ''}>
            <div className="lbl"><input aria-label="Menu item name" value={it.label} maxLength={60} onChange={(e) => set(i, 'label', e.target.value)} style={{ width: '100%', height: 34, border: '1px solid var(--border-strong)', borderRadius: 6, padding: '0 8px', fontWeight: 600 }} />
              <small>{TYPE_LABEL[it.type]}{desc(it) ? ': ' + desc(it) : ''}</small></div>
            <select aria-label={'Link for ' + it.label} value={it.type + '|' + it.ref} onChange={(e) => { const [t, ...r] = e.target.value.split('|'); upd(items.map((x, j) => (j === i ? { ...x, type: t, ref: t === 'url' ? (x.type === 'url' ? x.ref : 'https://') : r.join('|') } : x))); }} style={{ height: 34, border: '1px solid var(--border-strong)', borderRadius: 6, maxWidth: 200 }}>
              <option value="home|">Home page</option><option value="all|">All products</option>
              <optgroup label="Categories">{opts.categories.map((c) => <option key={c.id} value={'category|' + c.id}>{c.name}</option>)}</optgroup>
              <optgroup label="Pages">{opts.pages.map((p) => <option key={p.slug} value={'page|' + p.slug}>{p.title}</option>)}</optgroup>
              <optgroup label="Products">{opts.products.map((p) => <option key={p.id} value={'product|' + p.id}>{p.name}</option>)}</optgroup>
              <option value={'url|' + (it.type === 'url' ? it.ref : '')}>Web link…</option>
            </select>
            {it.type === 'url' ? <input aria-label="Web link" value={it.ref} onChange={(e) => set(i, 'ref', e.target.value)} placeholder="https://" style={{ height: 34, border: '1px solid var(--border-strong)', borderRadius: 6, padding: '0 8px', minWidth: 180 }} /> : null}
            {menu === 'header' && i > 0 ? <button type="button" className="icon-btn" title={it.child ? 'Move out of drop-down' : 'Put in drop-down under the item above'} aria-label={it.child ? 'Move out of drop-down' : 'Put in drop-down'} onClick={() => set(i, 'child', !it.child)} style={it.child ? { color: 'var(--brand)' } : undefined}><Icon name="indent" size={16} /></button> : null}
            <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><Icon name="arrowUp" size={16} /></button>
            <button type="button" className="icon-btn" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><Icon name="arrowDown" size={16} /></button>
            <button type="button" className="icon-btn" aria-label={'Remove ' + it.label} onClick={() => upd(items.filter((_, j) => j !== i).map((x, j) => (j === 0 ? { ...x, child: false } : x)))}><Icon name="trash" size={16} /></button>
          </li>))}</ul> : <p className="muted">No items yet.</p>}
        <div className="row">
          <select aria-label="Add a menu item" value="" onChange={(e) => {
            const v = e.target.value; if (!v) return; const [t, ...r] = v.split('|'); const ref = r.join('|');
            const label = t === 'home' ? 'Home' : t === 'all' ? 'Shop all' : t === 'url' ? 'Link' : t === 'category' ? opts.categories.find((c) => String(c.id) === ref)!.name : t === 'page' ? opts.pages.find((p) => p.slug === ref)!.title : opts.products.find((p) => String(p.id) === ref)!.name;
            add(t, t === 'url' ? 'https://' : ref, label);
          }} style={{ height: 36, border: '1px solid var(--border-strong)', borderRadius: 8, padding: '0 10px' }}>
            <option value="">+ Add menu item…</option><option value="home|">Home page</option><option value="all|">All products</option>
            <optgroup label="Categories">{opts.categories.map((c) => <option key={c.id} value={'category|' + c.id}>{c.name}</option>)}</optgroup>
            <optgroup label="Pages">{opts.pages.map((p) => <option key={p.slug} value={'page|' + p.slug}>{p.title}</option>)}</optgroup>
            <optgroup label="Products">{opts.products.map((p) => <option key={p.id} value={'product|' + p.id}>{p.name}</option>)}</optgroup>
            <option value="url|">Web link…</option>
          </select>
          {dirty ? <span className="small" style={{ color: 'var(--accent)' }}>Unsaved changes</span> : null}
        </div>
      </div>
    </ActionForm>
  );
}
