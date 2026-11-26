'use client';
import { useState } from 'react';
import { ActionForm, Submit, toast } from './client';
import Icon from './Icon';
import { newSection, SECTION_LIBRARY, sectionDef, type Field, type Section } from '@/lib/sections';
import { savePageBuilderAction, uploadSectionImageAction } from '@/app/actions/store';

async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Could not read that image.');
  const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 700 * 1024) return file;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
  return blob ? new File([blob], 'image.webp', { type: 'image/webp' }) : file;
}

function ImageField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="row">
      {value ? <img src={value} alt="" className="img-thumb" style={{ width: 64, height: 64 }} /> : <span className="thumb" style={{ width: 64, height: 64 }}><Icon name="image" /></span>}
      <label className="btn btn-secondary btn-sm" htmlFor={id}>{busy ? <span className="spinner" /> : null}{value ? 'Change' : 'Upload'}</label>
      <input id={id} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
        setBusy(true);
        try { const fd = new FormData(); fd.append('file', await shrink(f)); const r = await uploadSectionImageAction(null, fd); if (r?.error) toast(r.error, 'err'); else onChange(String(r?.data?.url || '')); }
        catch (er) { toast((er as Error).message, 'err'); }
        setBusy(false);
      }} />
      {value ? <button type="button" className="link-btn" onClick={() => onChange('')}>Remove</button> : null}
    </div>
  );
}

function Fields({ fields, data, onChange, prefix }: { fields: Field[]; data: Record<string, unknown>; onChange: (d: Record<string, unknown>) => void; prefix: string }) {
  const set = (k: string, v: unknown) => onChange({ ...data, [k]: v });
  return (
    <div className="form-grid">
      {fields.map((f) => {
        const id = prefix + f.key, v = data[f.key];
        if (f.kind === 'list') {
          const rows = (Array.isArray(v) ? v : []) as Record<string, unknown>[];
          return (
            <div key={f.key} className="field full"><span className="label">{f.label}</span>
              <div className="col" style={{ gap: 10 }}>
                {rows.map((row, i) => (
                  <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, background: 'var(--surface-100)' }}>
                    <div className="row between" style={{ marginBottom: 8 }}><b className="small">{f.label} {i + 1}</b>
                      <span className="row" style={{ gap: 2 }}>
                        <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => { const n = [...rows]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; set(f.key, n); }}><Icon name="arrowUp" size={14} /></button>
                        <button type="button" className="icon-btn" aria-label="Remove" onClick={() => set(f.key, rows.filter((_, j) => j !== i))}><Icon name="trash" size={14} /></button></span></div>
                    <Fields fields={f.fields || []} data={row} prefix={id + i} onChange={(d) => set(f.key, rows.map((r, j) => (j === i ? d : r)))} />
                  </div>
                ))}
                {rows.length < (f.max || 10) ? <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => set(f.key, [...rows, {}])}><Icon name="plus" size={14} />Add</button> : null}
              </div>
            </div>
          );
        }
        return (
          <div key={f.key} className={'field' + (f.kind === 'textarea' || f.kind === 'image' ? ' full' : '')}>
            <label htmlFor={id}>{f.label}</label>
            {f.kind === 'image' ? <ImageField id={id} value={String(v || '')} onChange={(x) => set(f.key, x)} />
              : f.kind === 'textarea' ? <textarea id={id} rows={4} value={String(v ?? '')} onChange={(e) => set(f.key, e.target.value)} />
              : f.kind === 'select' ? <select id={id} value={String(v ?? f.options?.[0]?.[0])} onChange={(e) => set(f.key, e.target.value)}>{f.options?.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              : <input id={id} type={f.kind === 'number' ? 'number' : 'text'} min={f.kind === 'number' ? 1 : undefined} max={f.kind === 'number' ? 24 : undefined} value={String(v ?? '')} onChange={(e) => set(f.key, f.kind === 'number' ? Number(e.target.value) : e.target.value)} />}
            {f.help ? <span className="help">{f.help}</span> : null}
          </div>
        );
      })}
    </div>
  );
}

export default function PageBuilder({ page, url }: { page: { id: number; title: string; slug: string; visible: boolean; sections: Section[] }; url: string }) {
  const [title, setTitle] = useState(page.title);
  const [visible, setVisible] = useState(page.visible);
  const [secs, setSecs] = useState<Section[]>(page.sections);
  const [open, setOpen] = useState<string | null>(page.sections[0]?.id || null);
  const [dirty, setDirty] = useState(false);
  const upd = (n: Section[]) => { setSecs(n); setDirty(true); };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= secs.length) return; const n = [...secs]; [n[i], n[j]] = [n[j], n[i]]; upd(n); };
  return (
    <ActionForm action={savePageBuilderAction} className="stack" onOk={() => setDirty(false)}>
      <input type="hidden" name="id" value={page.id} /><input type="hidden" name="sections" value={JSON.stringify(secs)} />
      <div className="card"><div className="card-body form-grid">
        <div className="field"><label htmlFor="pt">Page title</label><input id="pt" name="title" value={title} maxLength={120} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} required /></div>
        <div className="field"><span className="label">Address</span><div className="row" style={{ paddingTop: 8 }}><span className="muted small" style={{ overflowWrap: 'anywhere' }}>{url}/pages/{page.slug}</span></div></div>
        <label className="switch full"><input type="checkbox" name="visible" checked={visible} onChange={(e) => { setVisible(e.target.checked); setDirty(true); }} />Published</label>
      </div></div>

      <div className="card"><div className="card-head"><div><h2>Sections</h2><p>Turn sections on or off, reorder them, and fill in the details.</p></div>
        <select aria-label="Add a section" value="" onChange={(e) => { if (!e.target.value) return; const s = newSection(e.target.value); upd([...secs, s]); setOpen(s.id); }} style={{ height: 36, border: '1px solid var(--border-strong)', borderRadius: 8, padding: '0 10px', background: '#fff', maxWidth: 220 }}>
          <option value="">+ Add section…</option>{SECTION_LIBRARY.map((d) => <option key={d.type} value={d.type}>{d.name}</option>)}
        </select></div>
        <div className="card-body col" style={{ gap: 10 }}>
          {secs.length ? secs.map((s, i) => {
            const def = sectionDef(s.type)!;
            const isOpen = open === s.id;
            return (
              <div key={s.id} style={{ border: '1px solid ' + (isOpen ? 'var(--brand)' : 'var(--border)'), borderRadius: 10, background: '#fff', opacity: s.on ? 1 : 0.7 }}>
                <div className="row between" style={{ padding: '10px 12px' }}>
                  <button type="button" className="link-btn" style={{ color: 'var(--ink)', textAlign: 'left', flex: 1, minWidth: 0 }} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)}>
                    <b>{def.name}</b> <span className="faint small">{String(s.data.heading || '') || def.desc}</span></button>
                  <span className="row" style={{ gap: 2 }}>
                    <label className="switch" title={s.on ? 'Shown' : 'Hidden'}><input type="checkbox" checked={s.on} aria-label={'Show ' + def.name} onChange={(e) => upd(secs.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} /></label>
                    <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><Icon name="arrowUp" size={16} /></button>
                    <button type="button" className="icon-btn" aria-label="Move down" disabled={i === secs.length - 1} onClick={() => move(i, 1)}><Icon name="arrowDown" size={16} /></button>
                    <button type="button" className="icon-btn" aria-label={'Delete ' + def.name} onClick={() => { if (confirm('Remove this section?')) upd(secs.filter((_, j) => j !== i)); }}><Icon name="trash" size={16} /></button>
                  </span>
                </div>
                {isOpen ? <div style={{ padding: '0 12px 12px', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                  {def.fields.length ? <Fields fields={def.fields} data={s.data} prefix={s.id} onChange={(d) => upd(secs.map((x, j) => (j === i ? { ...x, data: d } : x)))} /> : null}
                  <p className="faint small" style={{ marginTop: 8 }}>{def.desc}</p>
                </div> : null}
              </div>
            );
          }) : <p className="muted">No sections yet. Add one from the menu above.</p>}
        </div></div>
      <div className="sticky-bar"><span className="small" style={{ marginRight: 'auto', color: dirty ? 'var(--accent)' : 'var(--ink-faint)' }}>{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
        <a className="btn btn-secondary" href={url + '/pages/' + page.slug} target="_blank" rel="noopener"><Icon name="eye" size={16} />View</a><Submit>Save page</Submit></div>
    </ActionForm>
  );
}
