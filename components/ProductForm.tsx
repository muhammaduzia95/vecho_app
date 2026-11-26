'use client';
import { useCallback, useMemo, useRef, useState, useTransition } from 'react';
import { ActionForm, Modal, Submit, toast } from './client';
import Icon from './Icon';
import { rs, slugify } from '@/lib/format';
import { parseVideo, PLATFORM_LABEL } from '@/lib/video';
import { saveProductAction, uploadImageAction } from '@/app/actions/products';
import { aiProductAction } from '@/app/actions/studio';

type Opt = { name: string; values: string[] };
type Var = { id?: number; title: string; options: Record<string, string>; price: number; stock: number; sku: string };
type Img = { url: string; key: string };
export type ProductData = {
  id: number; name: string; slug: string; description: string; short_description: string; seo_tags: string; category_id: number | null; price: number; compare_at: number; cost: number; sku: string;
  status: string; track_stock: boolean; weight: number; options: Opt[]; variants: Var[]; images: Img[]; tags: string; video_url: string; seo_title: string; seo_desc: string;
};

/** Resize a photo in the browser before upload (max 1600px, WebP/JPEG) so stores load fast. */
async function shrink(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image.');
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('Could not read that image.');
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 600 * 1024) return file;
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' });
}

function combos(opts: Opt[]) {
  let out: Record<string, string>[] = [{}];
  opts.filter((o) => o.values.length).forEach((o) => { const next: Record<string, string>[] = []; out.forEach((c) => o.values.forEach((v) => next.push({ ...c, [o.name || 'Option']: v }))); out = next; });
  return out;
}

export default function ProductForm({ p, categories, aiOn, storeUrl }: { p: ProductData; categories: { id: number; name: string }[]; aiOn: boolean; storeUrl: string }) {
  const [name, setName] = useState(p.name);
  const [price, setPrice] = useState(p.price || 0);
  const [cost, setCost] = useState(p.cost || 0);
  const [opts, setOpts] = useState<Opt[]>(p.options);
  const [optText, setOptText] = useState<string[]>(p.options.map((o) => o.values.join(', ')));
  const [vars, setVars] = useState<Var[]>(p.variants);
  const [imgs, setImgs] = useState<Img[]>(p.images);
  const [video, setVideo] = useState(p.video_url);
  const [track, setTrack] = useState(p.track_stock);
  const [seoT, setSeoT] = useState(p.seo_title);
  const [seoD, setSeoD] = useState(p.seo_desc);
  const [seoTags, setSeoTags] = useState(p.seo_tags);
  const [uploading, setUploading] = useState(0);
  const [ai, setAi] = useState<'' | 'desc'>('');
  const closeAi = useCallback(() => setAi(''), []);
  const [aiOut, setAiOut] = useState<{ short: string; long: string } | null>(null);
  const [aiBusy, startAi] = useTransition();
  const desc = useRef<HTMLTextAreaElement>(null);
  const shortDesc = useRef<HTMLTextAreaElement>(null);
  const tone = useRef<HTMLSelectElement>(null), lang = useRef<HTMLSelectElement>(null);
  const vInfo = useMemo(() => (video.trim() ? parseVideo(video) : null), [video]);
  const multi = opts.some((o) => o.values.length);
  const single = vars[0] || { title: 'Default', options: {}, price, stock: 0, sku: '' };

  const rebuild = (next: Opt[]) => {
    setOpts(next);
    const list = combos(next);
    if (!list.length || !next.some((o) => o.values.length)) { setVars([{ ...(vars.find((v) => v.title === 'Default') || vars[0] || { stock: 0, sku: '' }), title: 'Default', options: {}, price } as Var]); return; }
    const old = new Map(vars.map((v) => [v.title, v]));
    setVars(list.map((c) => { const title = Object.values(c).join(' / '); const o = old.get(title); return o ? { ...o, options: c } : { title, options: c, price, stock: 0, sku: '' }; }));
  };
  const setOptName = (i: number, v: string) => { const n = opts.map((o, j) => (j === i ? { ...o, name: v } : o)); rebuild(n); };
  const setOptVals = (i: number, text: string) => { setOptText((t) => t.map((x, j) => (j === i ? text : x))); };
  const commitVals = (i: number) => { const vals = [...new Set(optText[i].split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 30); rebuild(opts.map((o, j) => (j === i ? { ...o, values: vals } : o))); };

  const upload = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files).slice(0, 10 - imgs.length);
    if (!list.length) { toast('Up to 10 photos per product', 'err'); return; }
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const fd = new FormData(); fd.append('file', await shrink(f));
        const r = await uploadImageAction(null, fd);
        if (r?.error) toast(r.error, 'err'); else if (r?.data) setImgs((l) => [...l, { url: String(r.data!.url), key: String(r.data!.key) }]);
      } catch (e) { toast((e as Error).message, 'err'); }
      setUploading((n) => n - 1);
    }
  };
  const runAi = (kind: 'desc' | 'seo') => {
    if (!name.trim()) { toast('Add a title first so AI knows what to write about', 'err'); return; }
    const fd = new FormData();
    fd.set('kind', kind); fd.set('name', name); fd.set('description', [shortDesc.current?.value, desc.current?.value].filter(Boolean).join('\n')); fd.set('price', String(price));
    fd.set('options', opts.map((o) => o.name + ': ' + o.values.join(', ')).join('; ')); fd.set('category', categories.find((c) => String(c.id) === (document.getElementById('pcat') as HTMLSelectElement | null)?.value)?.name || '');
    fd.set('tone', tone.current?.value || 'friendly'); fd.set('lang', lang.current?.value || 'en');
    startAi(async () => {
      const r = await aiProductAction(null, fd);
      if (r?.error) { toast(r.error, 'err'); return; }
      if (kind === 'seo') { setSeoT(String(r?.data?.title || '')); setSeoD(String(r?.data?.desc || '')); setSeoTags(String(r?.data?.tags || '')); toast('SEO written. Check it before saving'); }
      else setAiOut({ short: String(r?.data?.short || ''), long: String(r?.data?.long || '') });
    });
  };

  const margin = price && cost ? Math.round(((price - cost) / price) * 100) : null;
  const seoTitle = seoT || name || 'Product title';
  return (
    <ActionForm action={saveProductAction}>
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="options" value={JSON.stringify(opts.filter((o) => o.values.length))} />
      <input type="hidden" name="variants" value={JSON.stringify(multi ? vars : [{ ...single, title: 'Default', options: {}, price }])} />
      <input type="hidden" name="images" value={JSON.stringify(imgs)} />
      <input type="hidden" name="slug" value={p.slug} />
      <div className="split">
        <div className="stack">
          <div className="card"><div className="card-body form-grid">
            <div className="field full"><label htmlFor="pn">Title</label><input id="pn" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cotton kurta, white" maxLength={150} required /></div>
            <div className="field full">
              <div className="row between"><label htmlFor="psd0">Short description</label>
                {aiOn ? <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setAiOut(null); setAi('desc'); }}><Icon name="studio" size={14} />Write both with AI</button> : <span className="soon">AI writing · Coming soon</span>}</div>
              <textarea ref={shortDesc} id="psd0" name="short_description" rows={4} defaultValue={p.short_description} maxLength={3000} placeholder={'• Soft lawn fabric\n• Regular fit\n• Machine washable'} />
              <span className="help">3–5 highlights shown under the price. Start lines with • for bullets.</span>
            </div>
            <div className="field full">
              <div className="row between"><label htmlFor="pd">Long description</label>
</div>
              <textarea ref={desc} id="pd" name="description" rows={8} defaultValue={p.description} placeholder="What is it made of? Sizes, fit, care, delivery…" />
              <span className="help">Shown in the Details tab on the product page.</span>
            </div>
          </div></div>

          <div className="card"><div className="card-head"><h2>Photos</h2><span className="muted small">First photo is the main one · up to 10</span></div><div className="card-body">
            <div className="media-grid">
              {imgs.map((im, i) => (
                <div key={im.url} className={'m' + (i === 0 ? ' main' : '')}>
                  <img src={im.url} alt={'Photo ' + (i + 1)} />
                  <button type="button" onClick={() => setImgs((l) => l.filter((_, j) => j !== i))} aria-label={'Remove photo ' + (i + 1)}>✕</button>
                  {i > 0 ? <button type="button" style={{ left: 4, right: 'auto', width: 'auto', padding: '0 6px', borderRadius: 4 }} onClick={() => setImgs((l) => [l[i], ...l.filter((_, j) => j !== i)])}>Main</button> : null}
                </div>
              ))}
              {imgs.length < 10 ? <label className="dropzone m" style={{ aspectRatio: '1', padding: 8, justifyContent: 'center' }}>
                {uploading ? <><span className="spinner" style={{ borderColor: 'var(--border)', borderTopColor: 'var(--brand)' }} /><span className="small">Uploading {uploading}…</span></> : <><Icon name="upload" size={20} /><span className="small">Add photos</span></>}
                <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
              </label> : null}
            </div>
          </div></div>

          <div className="card"><div className="card-head"><div><h2>Product video</h2><p>A YouTube, Instagram, TikTok or Facebook link. Shown on the product page.</p></div></div><div className="card-body col">
            <div className={'field' + (video.trim() && !vInfo ? ' invalid' : '')}><label htmlFor="pv">Video link</label><input id="pv" name="video_url" value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://www.instagram.com/reel/…" inputMode="url" />
              {video.trim() && !vInfo ? <span className="err">Paste a YouTube, Instagram, TikTok or Facebook video link.</span> : <span className="help">Tip: open the video, tap Share → Copy link.</span>}</div>
            {vInfo ? <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
              {vInfo.embed ? <div className={'video-frame' + (vInfo.platform === 'youtube' ? ' wide' : '')} style={{ maxWidth: vInfo.platform === 'youtube' ? 420 : 240 }}><iframe src={vInfo.embed} title="Video preview" loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
                : <div className="notice"><span>Short TikTok links can’t be previewed here, but they still open on your store.</span></div>}
              <span className={'plat ' + vInfo.platform}>{PLATFORM_LABEL[vInfo.platform]}</span>
            </div> : null}
          </div></div>

          <div className="card"><div className="card-head"><h2>Pricing</h2></div><div className="card-body form-grid">
            <div className="field"><label htmlFor="pp">Price</label><div className="prefix"><span>Rs</span><input id="pp" name="price" type="number" min={1} step={1} value={price || ''} onChange={(e) => { const v = Number(e.target.value) || 0; setPrice(v); if (!multi) setVars([{ ...single, price: v }]); }} required /></div></div>
            <div className="field"><label htmlFor="pc">Compare-at price</label><div className="prefix"><span>Rs</span><input id="pc" name="compare_at" type="number" min={0} defaultValue={p.compare_at || ''} /></div><span className="help">Shown crossed out, e.g. <s>Rs 2,499</s></span></div>
            <div className="field"><label htmlFor="pk">Cost per item</label><div className="prefix"><span>Rs</span><input id="pk" name="cost" type="number" min={0} value={cost || ''} onChange={(e) => setCost(Number(e.target.value) || 0)} /></div><span className="help">Customers don’t see this</span></div>
            <div className="field"><span className="label">Profit</span><div className="muted" style={{ paddingTop: 10 }}>{margin != null ? <><b style={{ color: 'var(--ink)' }}>{rs(price - cost)}</b> per item · {margin}% margin</> : 'Add price and cost to see it'}</div></div>
          </div></div>

          <div className="card"><div className="card-head"><h2>Options &amp; variants</h2><button type="button" className="btn btn-secondary btn-sm" disabled={opts.length >= 3} onClick={() => { setOpts([...opts, { name: ['Size', 'Colour', 'Material'][opts.length] || 'Option', values: [] }]); setOptText([...optText, '']); }}><Icon name="plus" size={14} />Add option</button></div>
            <div className="card-body" style={{ paddingTop: 0 }}>
              {opts.length ? opts.map((o, i) => (
                <div key={i} className="opt-row">
                  <div className="field"><label htmlFor={'on' + i}>Option name</label><input id={'on' + i} value={o.name} onChange={(e) => setOptName(i, e.target.value)} placeholder="Size" /></div>
                  <div className="field"><label htmlFor={'ov' + i}>Values, separated by commas</label><input id={'ov' + i} value={optText[i] ?? ''} onChange={(e) => setOptVals(i, e.target.value)} onBlur={() => commitVals(i)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitVals(i); } }} placeholder="S, M, L, XL" /></div>
                  <button type="button" className="icon-btn" style={{ marginTop: 26 }} aria-label="Remove option" onClick={() => { const n = opts.filter((_, j) => j !== i); setOptText(optText.filter((_, j) => j !== i)); rebuild(n); }}><Icon name="trash" size={16} /></button>
                </div>
              )) : <p className="muted small" style={{ padding: '12px 0' }}>Add options like Size or Colour if this product comes in different versions.</p>}
              {multi ? <>
                <div className="table-wrap" style={{ marginTop: 12, border: '1px solid var(--border)', borderRadius: 8 }}><table className="var-table"><thead><tr><th>Variant</th><th>Price (Rs)</th><th>Stock</th><th>SKU</th></tr></thead><tbody>
                  {vars.map((v, i) => <tr key={v.title}><td className="strong nowrap">{v.title}</td>
                    <td><input type="number" min={1} value={v.price || ''} aria-label={'Price for ' + v.title} onChange={(e) => setVars(vars.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) || 0 } : x)))} /></td>
                    <td><input type="number" min={0} value={v.stock} aria-label={'Stock for ' + v.title} onChange={(e) => setVars(vars.map((x, j) => (j === i ? { ...x, stock: Math.max(0, Number(e.target.value) || 0) } : x)))} /></td>
                    <td><input value={v.sku} aria-label={'SKU for ' + v.title} onChange={(e) => setVars(vars.map((x, j) => (j === i ? { ...x, sku: e.target.value } : x)))} /></td></tr>)}
                </tbody></table></div>
                <p className="faint small" style={{ marginTop: 8 }}>{vars.length} variants · {vars.reduce((a, v) => a + (Number(v.stock) || 0), 0)} in stock · <button type="button" className="link-btn" onClick={() => setVars(vars.map((v) => ({ ...v, price })))}>Set all prices to {rs(price)}</button></p>
              </> : null}
            </div></div>

          <div className="card"><div className="card-head"><h2>Search engine listing</h2>{aiOn ? <button type="button" className="btn btn-ghost btn-sm" disabled={aiBusy} onClick={() => runAi('seo')}>{aiBusy ? <span className="spinner" /> : <Icon name="studio" size={14} />}Write with AI</button> : null}</div>
            <div className="card-body col">
              <div style={{ fontSize: 14 }}><div style={{ color: '#1a0dab', fontSize: 16 }}>{seoTitle}</div><div style={{ color: '#15803d', fontSize: 12 }}>{storeUrl}/products/{p.slug || slugify(name || 'product')}</div><div className="muted small">{seoD || 'Add a meta description to show it here.'}</div></div>
              <div className="field"><label htmlFor="pst">Page title</label><input id="pst" name="seo_title" maxLength={70} value={seoT} onChange={(e) => setSeoT(e.target.value)} placeholder="Uses the product title if empty" /><span className="help">{seoT.length}/70</span></div>
              <div className="field"><label htmlFor="psd">Meta description</label><textarea id="psd" name="seo_desc" rows={2} maxLength={160} value={seoD} onChange={(e) => setSeoD(e.target.value)} /><span className="help">{seoD.length}/160</span></div>
              <div className="field"><label htmlFor="pmt">Meta tags</label><input id="pmt" name="seo_tags" maxLength={500} value={seoTags} onChange={(e) => setSeoTags(e.target.value)} placeholder="lawn suit, eid collection, unstitched 3 piece" /><span className="help">Search keywords, separated by commas. Used for search engines and store search.</span></div>
            </div></div>
        </div>

        <div className="stack">
          <div className="card"><div className="card-head"><h2>Status</h2></div><div className="card-body"><div className="field"><label className="sr-only" htmlFor="pstat">Status</label><select id="pstat" name="status" defaultValue={p.status}><option value="active">Active · shown in store</option><option value="draft">Draft · hidden</option></select></div></div></div>
          <div className="card"><div className="card-head"><h2>Organize</h2></div><div className="card-body col">
            <div className="field"><label htmlFor="pcat">Category</label><select id="pcat" name="category_id" defaultValue={p.category_id || 0}><option value="0">No category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="field"><label htmlFor="ptags">Tags</label><input id="ptags" name="tags" defaultValue={p.tags} placeholder="eid, summer, best seller" /><span className="help">Separate with commas</span></div>
          </div></div>
          <div className="card"><div className="card-head"><h2>Inventory</h2></div><div className="card-body col">
            <div className="field"><label htmlFor="psku">SKU</label><input id="psku" name="sku" defaultValue={p.sku} maxLength={60} /></div>
            <label className="switch"><input type="checkbox" name="track_stock" checked={track} onChange={(e) => setTrack(e.target.checked)} />Track stock</label>
            {track && !multi ? <div className="field"><label htmlFor="pstock">Stock</label><input id="pstock" type="number" min={0} value={single.stock} onChange={(e) => setVars([{ ...single, stock: Math.max(0, Number(e.target.value) || 0) }])} /></div> : null}
            {track && multi ? <p className="small muted">Stock is set per variant.</p> : null}
            <div className="field"><label htmlFor="pw">Weight (kg)</label><input id="pw" name="weight" type="number" min={0} step={0.1} defaultValue={p.weight} /><span className="help">Used for courier charges</span></div>
          </div></div>
          <div className="card"><div className="card-body"><Submit className="btn btn-primary btn-lg" disabled={uploading > 0}>{p.id ? 'Save product' : 'Add product'}</Submit></div></div>
        </div>
      </div>

      <Modal title="Write descriptions with AI" open={ai === 'desc'} onClose={closeAi} wide>
        <div className="modal-body">
          <div className="form-grid"><div className="field"><label htmlFor="atone">Tone</label><select id="atone" ref={tone}><option value="friendly">Friendly</option><option value="premium">Premium</option><option value="bold">Bold</option></select></div>
            <div className="field"><label htmlFor="alang">Language</label><select id="alang" ref={lang}><option value="en">English</option><option value="roman">Roman Urdu</option><option value="urdu">Urdu</option></select></div></div>
          <div className="ai-out" style={{ whiteSpace: 'pre-line', minHeight: 120 }}>{aiBusy ? 'Writing…' : aiOut ? <><b>Short description</b><div>{aiOut.short || '–'}</div><b>Long description</b><div>{aiOut.long}</div></> : 'Choose a tone and language, then press Generate.'}</div>
          <p className="faint small">AI can make mistakes. Check sizes, materials and claims before saving.</p>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-secondary" disabled={aiBusy} onClick={() => runAi('desc')}>{aiBusy ? <span className="spinner" /> : <Icon name="studio" size={16} />}{aiOut ? 'Try again' : 'Generate'}</button>
          <button type="button" className="btn btn-primary" disabled={!aiOut || aiBusy} onClick={() => { if (aiOut) { if (desc.current) desc.current.value = aiOut.long; if (shortDesc.current && aiOut.short) shortDesc.current.value = aiOut.short; } setAi(''); toast('Descriptions added. Save the product to keep them'); }}>Use these descriptions</button>
        </div>
      </Modal>
    </ActionForm>
  );
}
