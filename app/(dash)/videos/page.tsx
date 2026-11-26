import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { productsBrief } from '@/lib/data';
import { getSettings } from '@/lib/settings';
import { parseVideo, PLATFORM_LABEL } from '@/lib/video';
import { Badge, Empty, PageHead } from '@/components/ui';
import { ActionButton, ActionForm, FormModal, Submit } from '@/components/client';
import Icon from '@/components/Icon';
import { addVideoAction, saveSocialAction, videoOpAction } from '@/app/actions/store';

export const metadata = { title: 'Social videos' };

export default async function Videos() {
  const s = await requireStore();
  const soc = await getSettings(s.id, 'social');
  const vids = await q<{ id: number; platform: string; url: string; title: string; thumbnail_url: string | null; author: string; product_id: number | null; product: string | null; visible: number }>('SELECT v.*, p.name AS product FROM social_videos v LEFT JOIN products p ON p.id = v.product_id WHERE v.merchant_id = ? ORDER BY v.sort, v.id', [s.id]);
  const prods = (await productsBrief(s.id)).filter((p) => p.status === 'active');
  const ProductSelect = ({ id, value }: { id: string; value?: number | null }) => <div className="field"><label htmlFor={id}>Shop this look (optional)</label><select id={id} name="product_id" defaultValue={value || 0}><option value="0">No product</option>{prods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><span className="help">Shows a “Shop now” button under the video</span></div>;
  return (
    <>
      <PageHead title="Social videos" sub="Reels, TikToks and Shorts shown on your store homepage, plus links to your social profiles."
        actions={<FormModal button={<><Icon name="plus" size={16} />Add video</>} title="Add a video" action={addVideoAction} submit="Add video">
          <div className="field"><label htmlFor="vu">Video link</label><input id="vu" name="url" placeholder="https://www.instagram.com/reel/…" inputMode="url" required /><span className="help">YouTube, Instagram, TikTok or Facebook. Open the video, tap Share → Copy link. The title and thumbnail are fetched automatically.</span></div>
          <div className="field"><label htmlFor="vt">Title (optional)</label><input id="vt" name="title" maxLength={120} placeholder="e.g. Eid collection try-on" /></div>
          <ProductSelect id="vp" />
        </FormModal>} />
      <section className="card">
        <div className="card-head"><div><h2>Videos</h2><p>{vids.filter((v) => v.visible).length} shown on your store · up to 30</p></div></div>
        {vids.length ? <div className="card-body"><div className="vid-grid">{vids.map((v) => { const info = parseVideo(v.url); return (
          <div key={v.id} className="card vid-card" style={v.visible ? undefined : { opacity: 0.6 }}>
            <div className="row between"><span className={'plat ' + v.platform}>{PLATFORM_LABEL[v.platform]}</span>{v.visible ? <Badge s="live">Shown</Badge> : <Badge s="hidden">Hidden</Badge>}</div>
            {info?.embed ? <div className={'video-frame' + (v.platform === 'youtube' && !/shorts/.test(v.url) ? ' wide' : '')}><iframe src={info.embed} title={v.title || 'Video'} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
              : <a className="video-frame" href={v.url} target="_blank" rel="noopener" style={{ display: 'grid', placeItems: 'center', textDecoration: 'none', background: v.thumbnail_url ? `#111 url(${v.thumbnail_url}) center/cover` : undefined }}><span className="row" style={v.thumbnail_url ? { color: '#fff' } : undefined}><Icon name="video" />Open video</span></a>}
            <div><b>{v.title || 'Untitled video'}</b>{v.author ? <div className="small faint">{v.author}</div> : null}{v.product_id ? <div className="small muted">Shop: <Link href={'/products/' + v.product_id}>{v.product}</Link></div> : null}</div>
            <div className="row" style={{ gap: 4 }}>
              <ActionButton action={videoOpAction} fields={{ id: v.id, op: 'up' }} className="icon-btn" label="Move earlier"><Icon name="arrowUp" size={16} /></ActionButton>
              <ActionButton action={videoOpAction} fields={{ id: v.id, op: 'down' }} className="icon-btn" label="Move later"><Icon name="arrowDown" size={16} /></ActionButton>
              <ActionButton action={videoOpAction} fields={{ id: v.id, op: 'toggle' }} className="btn btn-ghost btn-sm">{v.visible ? 'Hide' : 'Show'}</ActionButton>
              <ActionButton action={videoOpAction} fields={{ id: v.id, op: 'refresh' }} className="icon-btn" label="Fetch title and thumbnail again"><Icon name="download" size={16} /></ActionButton>
              <FormModal button={<Icon name="edit" size={16} />} buttonClass="icon-btn" buttonLabel="Edit video" title="Edit video" action={videoOpAction} resetOnOk={false}>
                <input type="hidden" name="id" value={v.id} /><input type="hidden" name="op" value="edit" />
                <div className="field"><label htmlFor={'vt' + v.id}>Title</label><input id={'vt' + v.id} name="title" defaultValue={v.title} maxLength={120} /></div>
                <ProductSelect id={'vp' + v.id} value={v.product_id} />
              </FormModal>
              <ActionButton action={videoOpAction} fields={{ id: v.id, op: 'delete' }} className="icon-btn" label="Remove video" confirm="Remove this video from your store?"><Icon name="trash" size={16} /></ActionButton>
            </div>
          </div>); })}</div></div>
          : <Empty icon="video" title="No videos yet" text="Add your best reels and TikToks. Videos build trust and sell more." />}
      </section>
      <ActionForm action={saveSocialAction} className="card">
        <div className="card-head"><div><h2>Social profiles</h2><p>Linked with icons in your store footer.</p></div><Submit className="btn btn-primary btn-sm">Save</Submit></div>
        <div className="card-body form-grid">
          <div className="field"><label htmlFor="si">Instagram</label><input id="si" name="instagram" defaultValue={soc.instagram} placeholder="@yourstore or link" /></div>
          <div className="field"><label htmlFor="st">TikTok</label><input id="st" name="tiktok" defaultValue={soc.tiktok} placeholder="@yourstore or link" /></div>
          <div className="field"><label htmlFor="sf">Facebook</label><input id="sf" name="facebook" defaultValue={soc.facebook} placeholder="facebook.com/yourstore" /></div>
          <div className="field"><label htmlFor="sy">YouTube</label><input id="sy" name="youtube" defaultValue={soc.youtube} placeholder="@yourstore or link" /></div>
          <label className="switch full"><input type="checkbox" name="showVideos" defaultChecked={soc.showVideos} />Show the videos section on the homepage</label>
          <div className="field"><label htmlFor="svt">Section title</label><input id="svt" name="videosTitle" defaultValue={soc.videosTitle} maxLength={60} /></div>
        </div>
      </ActionForm>
    </>
  );
}
