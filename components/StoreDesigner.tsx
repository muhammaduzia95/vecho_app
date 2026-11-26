'use client';
import { useState } from 'react';
import { ActionForm, Submit } from './client';
import Icon from './Icon';
import { rs } from '@/lib/format';
import { saveThemeAction } from '@/app/actions/store';

type Section = { key: string; name: string; on: boolean };
type Theme = { marquee: string[]; color: string; font: string; radius: number; logo: string; announcement: string; heroTitle: string; heroText: string; heroButton: string; heroImage: string; sections: Section[] };
type Data = { name: string; host: string; categories: string[]; products: { name: string; price: number; image: string | null }[]; videos: number; reviews: { name: string; rating: number; body: string }[]; menu: string[]; whatsapp: boolean };
const COLORS = ['#0f766e', '#3b2f8f', '#111827', '#b91c1c', '#c2410c', '#be185d', '#1d4ed8', '#4d7c0f', '#7c3aed', '#a16207'];

export default function StoreDesigner({ theme, d }: { theme: Theme; d: Data }) {
  const [t, setT] = useState(theme);
  const [logo, setLogo] = useState(theme.logo);
  const [hero, setHero] = useState(theme.heroImage);
  const [mob, setMob] = useState(false);
  const set = <K extends keyof Theme>(k: K, v: Theme[K]) => setT({ ...t, [k]: v });
  const moveSec = (i: number, dir: number) => { const j = i + dir; if (j < 0 || j >= t.sections.length) return; const n = [...t.sections]; [n[i], n[j]] = [n[j], n[i]]; set('sections', n); };
  const r = t.radius + 'px', cols = mob ? 2 : 4;
  const tile = (p: Data['products'][0]) => p.image ? `#fff url(${p.image}) center/cover` : 'color-mix(in srgb, var(--p) 14%, #fff)';
  const H = (x: string) => <div style={{ padding: '14px 16px 0', fontWeight: 700, fontSize: 14 }}>{x}</div>;
  const grid = (list: Data['products']) => <div className="pv-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>{list.map((p, i) => <div key={i}><i style={{ background: tile(p), borderRadius: r }} /><b>{p.name}</b><span>{rs(p.price)}</span></div>)}</div>;
  const SEC: Record<string, React.ReactNode> = {
    marquee: t.marquee.length ? <div style={{ background: 'color-mix(in srgb, var(--p) 10%, #fff)', padding: '8px 0', overflow: 'hidden', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 600 }}><div className="pv-marquee">{[...t.marquee, ...t.marquee].map((m, i) => <span key={i} style={{ margin: '0 18px' }}>{m} ✦</span>)}</div></div> : null,
    hero: <div className="pv-hero" style={hero ? { background: `linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,.1)), url(${hero}) center/cover`, color: '#fff' } : undefined}><h3>{t.heroTitle}</h3>{t.heroText ? <p style={{ fontSize: 12, marginTop: 6, maxWidth: 320 }}>{t.heroText}</p> : null}<span className="b" style={{ borderRadius: r }}>{t.heroButton}</span></div>,
    categories: d.categories.length ? <>{H('Shop by category')}<div className="pv-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>{d.categories.slice(0, 4).map((c) => <div key={c}><i style={{ background: 'color-mix(in srgb, var(--p) 14%, #fff)', borderRadius: r }} /><b>{c}</b></div>)}</div></> : null,
    bestsellers: d.products.length ? <>{H('Best sellers')}{grid(d.products.slice(0, 4))}</> : null,
    new: d.products.length > 4 ? <>{H('New arrivals')}{grid(d.products.slice(4, 8))}</> : null,
    videos: d.videos ? <>{H('Watch us on social')}<div className="pv-grid" style={{ gridTemplateColumns: `repeat(${mob ? 2 : 4}, minmax(0,1fr))` }}>{Array.from({ length: Math.min(4, d.videos) }).map((_, i) => <div key={i}><i style={{ background: '#111827', borderRadius: r, aspectRatio: '9/14', display: 'grid', placeItems: 'center', color: '#fff' }}>▶</i></div>)}</div></> : null,
    reviews: d.reviews.length ? <>{H('What customers say')}<div style={{ display: 'grid', gridTemplateColumns: `repeat(${mob ? 1 : 3}, 1fr)`, gap: 8, padding: 16 }}>{d.reviews.slice(0, 3).map((x, i) => <div key={i} style={{ border: '1px solid var(--border)', borderRadius: r, padding: 10, fontSize: 11 }}><div style={{ color: '#f59e0b' }}>{'★'.repeat(x.rating)}</div>{x.body.slice(0, 80)}<div className="faint" style={{ marginTop: 4 }}>{x.name}</div></div>)}</div></> : null,
    trust: <div style={{ display: 'grid', gridTemplateColumns: `repeat(${mob ? 1 : 3}, 1fr)`, gap: 8, padding: 16, fontSize: 12 }}><div>✓ Cash on Delivery</div><div>✓ Delivery all over Pakistan</div><div>✓ Easy exchanges</div></div>,
  };
  return (
    <ActionForm action={saveThemeAction} className="stack">
      <input type="hidden" name="sections" value={JSON.stringify(t.sections)} /><input type="hidden" name="marquee" value={JSON.stringify(t.marquee)} />
      <input type="hidden" name="color" value={t.color} /><input type="hidden" name="radius" value={t.radius} />
      <input type="hidden" name="removeLogo" value={logo ? '' : '1'} /><input type="hidden" name="removeHero" value={hero ? '' : '1'} />
      <div className="page-head"><div><h1>Store design</h1><p>Your colours, header and homepage. The preview updates as you type.</p></div><div className="actions"><a className="btn btn-secondary" href={'https://' + d.host} target="_blank" rel="noopener"><Icon name="eye" size={16} />View store</a><Submit>Save &amp; publish</Submit></div></div>
      <div className="theme-grid">
        <div className="stack">
          <div className="card"><div className="card-head"><h2>Brand</h2></div><div className="card-body col">
            <div className="field"><span className="label">Logo</span><div className="row">{logo ? <img src={logo} alt="Logo" className="img-thumb" style={{ width: 48, height: 48, objectFit: 'contain' }} /> : <span className="thumb" style={{ width: 48, height: 48, background: t.color, color: '#fff', fontWeight: 700 }}>{d.name.charAt(0)}</span>}
              <label className="btn btn-secondary btn-sm">Upload<input type="file" name="logo" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setLogo(URL.createObjectURL(f)); }} /></label>
              {logo ? <button type="button" className="link-btn" onClick={() => setLogo('')}>Remove</button> : null}</div><span className="help">Square PNG with a clear background, at least 200 × 200</span></div>
            <div className="field"><span className="label">Main colour</span><div className="swatches">{COLORS.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={'Colour ' + c} aria-pressed={t.color.toLowerCase() === c} onClick={() => set('color', c)} />)}</div>
              <div className="row" style={{ marginTop: 8 }}><input type="color" value={t.color} onChange={(e) => set('color', e.target.value)} aria-label="Custom colour" style={{ width: 40, height: 32, padding: 0, border: '1px solid var(--border-strong)', borderRadius: 6 }} /><span className="faint small">Custom colour</span></div></div>
            <div className="form-grid"><div className="field"><label htmlFor="tf">Font</label><select id="tf" name="font" value={t.font} onChange={(e) => set('font', e.target.value)}>{['Inter', 'Poppins', 'Lora', 'Montserrat'].map((f) => <option key={f}>{f}</option>)}</select></div>
              <div className="field"><label htmlFor="tr">Corners</label><select id="tr" value={t.radius} onChange={(e) => set('radius', Number(e.target.value))}><option value={0}>Square</option><option value={6}>Slightly round</option><option value={12}>Round</option></select></div></div>
          </div></div>
          <div className="card"><div className="card-head"><h2>Header &amp; hero</h2></div><div className="card-body col">
            <div className="field"><label htmlFor="ta">Announcement bar</label><input id="ta" name="announcement" maxLength={120} value={t.announcement} onChange={(e) => set('announcement', e.target.value)} /><span className="help">Leave empty to hide</span></div>
            <div className="field"><label htmlFor="th">Hero heading</label><input id="th" name="heroTitle" maxLength={80} value={t.heroTitle} onChange={(e) => set('heroTitle', e.target.value)} /></div>
            <div className="field"><label htmlFor="tx">Hero text</label><input id="tx" name="heroText" maxLength={160} value={t.heroText} onChange={(e) => set('heroText', e.target.value)} /></div>
            <div className="field"><label htmlFor="tb">Button text</label><input id="tb" name="heroButton" maxLength={30} value={t.heroButton} onChange={(e) => set('heroButton', e.target.value)} /></div>
            <div className="field"><span className="label">Hero image</span><div className="row"><label className="btn btn-secondary btn-sm">{hero ? 'Change' : 'Upload'}<input type="file" name="heroImage" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setHero(URL.createObjectURL(f)); }} /></label>{hero ? <button type="button" className="link-btn" onClick={() => setHero('')}>Remove</button> : null}</div><span className="help">Wide photo, at least 1600 × 700</span></div>
          </div></div>
          <div className="card"><div className="card-head"><div><h2>Scrolling messages</h2><p>A moving strip under the header</p></div></div><div className="card-body col" style={{ gap: 8 }}>
            {t.marquee.map((m, i) => <div key={i} className="row" style={{ flexWrap: 'nowrap' }}><input aria-label={'Message ' + (i + 1)} value={m} maxLength={80} onChange={(e) => set('marquee', t.marquee.map((x, j) => (j === i ? e.target.value : x)))} style={{ flex: 1, height: 38, border: '1px solid var(--border-strong)', borderRadius: 8, padding: '0 10px' }} /><button type="button" className="icon-btn" aria-label="Remove message" onClick={() => set('marquee', t.marquee.filter((_, j) => j !== i))}><Icon name="trash" size={16} /></button></div>)}
            {t.marquee.length < 10 ? <button type="button" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => set('marquee', [...t.marquee, ''])}><Icon name="plus" size={14} />Add message</button> : null}
          </div></div>
          <div className="card"><div className="card-head"><div><h2>Homepage sections</h2><p>Turn on, off or reorder</p></div></div><div className="card-body"><ul className="section-list">
            {t.sections.map((x, i) => <li key={x.key}><span style={{ flex: 1 }}>{x.name}</span>
              <button type="button" className="icon-btn" aria-label={'Move ' + x.name + ' up'} disabled={i === 0} onClick={() => moveSec(i, -1)}><Icon name="arrowUp" size={16} /></button>
              <button type="button" className="icon-btn" aria-label={'Move ' + x.name + ' down'} disabled={i === t.sections.length - 1} onClick={() => moveSec(i, 1)}><Icon name="arrowDown" size={16} /></button>
              <label className="switch"><input type="checkbox" checked={x.on} aria-label={'Show ' + x.name} onChange={(e) => set('sections', t.sections.map((y, j) => (j === i ? { ...y, on: e.target.checked } : y)))} /></label></li>)}
          </ul></div></div>
        </div>
        <div className="stack" style={{ position: 'sticky', top: 84 }}>
          <div className="tabs" role="tablist"><button type="button" role="tab" aria-selected={!mob} onClick={() => setMob(false)}>Desktop</button><button type="button" role="tab" aria-selected={mob} onClick={() => setMob(true)}>Mobile</button></div>
          <div className="preview-frame" style={mob ? { maxWidth: 360, margin: '0 auto', width: '100%' } : undefined}>
            <div className="pv-bar"><i /><i /><i /><span style={{ marginLeft: 6 }}>{d.host}</span></div>
            <div className="pv" style={{ ['--p' as string]: t.color, fontFamily: t.font + ', sans-serif', position: 'relative' }}>
              {t.announcement ? <div className="pv-ann">{t.announcement}</div> : null}
              <div className="pv-head"><b>{logo ? <img src={logo} alt="" style={{ width: 24, height: 24, objectFit: 'contain' }} /> : <span>{d.name.charAt(0)}</span>}{d.name}</b>{mob ? <span>☰</span> : <span className="muted" style={{ display: 'flex', gap: 14, fontSize: 12 }}>{d.menu.slice(0, 5).map((m, i) => <span key={i}>{m}</span>)}<span>Cart (0)</span></span>}</div>
              {t.sections.filter((x) => x.on).map((x) => <div key={x.key}>{SEC[x.key]}</div>)}
              <div style={{ padding: 16, borderTop: '1px solid var(--border)', marginTop: 12, fontSize: 11, color: 'var(--ink-faint)' }}>© {d.name} · Powered by Vecho</div>
              {d.whatsapp ? <span style={{ position: 'absolute', right: 12, bottom: 12, width: 36, height: 36, borderRadius: '50%', background: '#25d366', color: '#fff', display: 'grid', placeItems: 'center' }}><Icon name="wa" size={18} /></span> : null}
            </div>
          </div>
        </div>
      </div>
    </ActionForm>
  );
}
