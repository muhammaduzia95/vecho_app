'use client';
import { useState, useTransition } from 'react';
import { CopyButton, toast } from './client';
import Icon from './Icon';
import { aiProductAction } from '@/app/actions/studio';
import { applyAiAction } from '@/app/actions/studio-apply';

const TOOLS: [string, string, string, boolean][] = [
  ['desc', 'Descriptions', 'Short highlights and a long description, in English, Roman Urdu or Urdu', false],
  ['seo', 'SEO', 'Page title, meta description and meta tags', false],
  ['caption', 'Social captions', 'Instagram and Facebook captions with hashtags', false],
  ['photos', 'Product photos', 'Clean white backgrounds and lifestyle shots', true],
  ['ads', 'Ad creatives', 'Ready-to-run ads for Meta and TikTok', true],
  ['ugc', 'UGC videos', 'Short try-on and unboxing style videos', true],
];

export default function Studio({ products, enabled, used, limit }: { products: { id: number; name: string }[]; enabled: boolean; used: number; limit: number }) {
  const [tool, setTool] = useState('desc');
  const [pid, setPid] = useState(products[0]?.id || 0);
  const [tone, setTone] = useState('friendly');
  const [lang, setLang] = useState('en');
  const [extra, setExtra] = useState('');
  const [out, setOut] = useState<Record<string, string> | null>(null);
  const [n, setN] = useState(used);
  const [busy, start] = useTransition();
  const t = TOOLS.find((x) => x[0] === tool)!;
  const soon = t[3] || !enabled;
  const run = () => start(async () => {
    const fd = new FormData(); fd.set('kind', tool); fd.set('product_id', String(pid)); fd.set('tone', tone); fd.set('lang', lang); fd.set('extra', extra);
    const r = await aiProductAction(null, fd);
    if (r?.error) { toast(r.error, 'err'); return; }
    setOut(r?.data as Record<string, string>); setN((x) => x + 1);
  });
  const apply = () => start(async () => {
    const fd = new FormData(); fd.set('product_id', String(pid)); fd.set('kind', tool);
    if (tool === 'seo') { fd.set('title', out?.title || ''); fd.set('desc', out?.desc || ''); fd.set('tags', out?.tags || ''); } else { fd.set('short', out?.short || ''); fd.set('long', out?.long || ''); }
    const r = await applyAiAction(null, fd); toast(r?.error || r?.ok || '', r?.error ? 'err' : 'ok');
  });
  return (
    <>
      <div className="ai-tools" role="group" aria-label="Studio tools">{TOOLS.map(([k, name, d, s]) => <button key={k} type="button" className="ai-tool" aria-pressed={tool === k} onClick={() => { setTool(k); setOut(null); }}><b>{name} {s || !enabled ? <span className="soon">Coming soon</span> : null}</b><span className="muted">{d}</span></button>)}</div>
      {soon ? (
        <section className="card soon-hero"><div><span className="soon">Coming soon</span><h2 style={{ marginTop: 12 }}>{t[1]}</h2><p>{t[2]}. We’ll let you know the day it goes live.</p></div><div className="muted"><Icon name="studio" size={64} /></div></section>
      ) : (
        <section className="studio">
          <div className="card"><div className="card-head"><h2>{t[1]}</h2><span className="muted small">{n} of {limit} used this month</span></div><div className="card-body col">
            <div className="field"><label htmlFor="sp">Product</label><select id="sp" value={pid} onChange={(e) => { setPid(Number(e.target.value)); setOut(null); }}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            {tool !== 'seo' ? <div className="form-grid"><div className="field"><label htmlFor="stn">Tone</label><select id="stn" value={tone} onChange={(e) => setTone(e.target.value)}><option value="friendly">Friendly</option><option value="premium">Premium</option><option value="bold">Bold</option></select></div>
              <div className="field"><label htmlFor="slg">Language</label><select id="slg" value={lang} onChange={(e) => setLang(e.target.value)}><option value="en">English</option><option value="roman">Roman Urdu</option>{tool === 'desc' ? <option value="urdu">Urdu</option> : null}</select></div></div> : null}
            <div className="field"><label htmlFor="sx">Anything to mention? (optional)</label><input id="sx" value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={300} placeholder="e.g. Eid collection, limited stock" /></div>
            <button type="button" className="btn btn-primary" disabled={busy || !pid} onClick={run}>{busy ? <span className="spinner" /> : <Icon name="studio" size={16} />}Generate</button>
            <p className="faint small">AI can make mistakes. Check prices, sizes and claims before saving.</p>
          </div></div>
          <div className="ai-out"><h3>Result</h3>
            {!out ? <p className="muted">{busy ? 'Writing…' : 'Choose a product and press Generate.'}</p> : tool === 'seo' ? <>
              <div><b>Page title</b> <span className="faint small">{out.title?.length}/70</span><p>{out.title}</p></div><div><b>Meta description</b> <span className="faint small">{out.desc?.length}/160</span><p>{out.desc}</p></div><div><b>Meta tags</b><p>{out.tags}</p></div>
            </> : tool === 'desc' ? <>
              <div><b>Short description</b><p style={{ whiteSpace: 'pre-line' }}>{out.short || '–'}</p></div><div><b>Long description</b><p style={{ whiteSpace: 'pre-line' }}>{out.long}</p></div>
            </> : <p style={{ whiteSpace: 'pre-line' }}>{out.text}</p>}
            {out ? <div className="row">{tool !== 'caption' ? <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={apply}>Save to product</button> : null}<CopyButton text={tool === 'seo' ? `${out.title}\n${out.desc}\n${out.tags}` : tool === 'desc' ? `${out.short}\n\n${out.long}` : out.text || ''} /><button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={run}>Try again</button></div> : null}
          </div>
        </section>
      )}
    </>
  );
}
