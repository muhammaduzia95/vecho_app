import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { productsBrief } from '@/lib/data';
import { getSettings } from '@/lib/settings';
import { rel } from '@/lib/format';
import { Badge, Empty, PageHead, Stars } from '@/components/ui';
import { ActionButton, ActionForm, FormModal, Submit } from '@/components/client';
import Icon from '@/components/Icon';
import { addReviewAction, bulkApproveAction, reviewOpAction, saveReviewSettingsAction } from '@/app/actions/store';

export const metadata = { title: 'Reviews' };

export default async function Reviews({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const s = await requireStore();
  const tab = ['approved', 'hidden', 'all'].includes((await searchParams).tab || '') ? (await searchParams).tab! : 'pending';
  const set = await getSettings(s.id, 'reviews');
  const counts = await q<{ status: string; n: number }>('SELECT status, COUNT(*) AS n FROM reviews WHERE merchant_id = ? GROUP BY status', [s.id]);
  const c = (k: string) => (k === 'all' ? counts.reduce((a, x) => a + Number(x.n), 0) : Number(counts.find((x) => x.status === k)?.n || 0));
  const avg = await one<{ a: number; n: number }>("SELECT AVG(rating) AS a, COUNT(*) AS n FROM reviews WHERE merchant_id = ? AND status = 'approved'", [s.id]);
  const list = await q<{ id: number; product_id: number | null; product: string | null; name: string; city: string; rating: number; body: string | null; status: string; reply: string | null; source: string; created_at: Date }>(
    `SELECT r.*, p.name AS product FROM reviews r LEFT JOIN products p ON p.id = r.product_id WHERE r.merchant_id = ? ${tab === 'all' ? '' : 'AND r.status = ?'} ORDER BY r.created_at DESC LIMIT 200`, tab === 'all' ? [s.id] : [s.id, tab]);
  const prods = (await productsBrief(s.id)).filter((p) => p.status === 'active');
  // Tabs: "pending" is the default (no ?tab)
  const tabs: [string, string, number][] = [['all', 'To approve', c('pending')], ['approved', 'Published', c('approved')], ['hidden', 'Hidden', c('hidden')], ['every', 'All', c('all')]];
  return (
    <>
      <PageHead title="Customer reviews" sub={Number(avg?.n) ? <>Average <b>★ {Number(avg?.a).toFixed(1)}</b> from {Number(avg?.n)} published review{Number(avg?.n) === 1 ? '' : 's'}.</> : 'Reviews customers leave on your products. You choose which ones show.'}
        actions={<FormModal button={<><Icon name="plus" size={16} />Add review</>} title="Add a review" action={addReviewAction} submit="Add review">
          <p className="muted small">For reviews customers sent you on WhatsApp or Instagram. Only add real reviews.</p>
          <div className="form-grid">
            <div className="field"><label htmlFor="rn">Customer name</label><input id="rn" name="name" required maxLength={80} /></div>
            <div className="field"><label htmlFor="rc">City</label><input id="rc" name="city" maxLength={60} /></div>
            <div className="field"><label htmlFor="rp">Product</label><select id="rp" name="product_id"><option value="0">Whole store</option>{prods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div className="field"><label htmlFor="rr">Rating</label><select id="rr" name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}</select></div>
            <div className="field full"><label htmlFor="rb">Review</label><textarea id="rb" name="body" rows={3} maxLength={2000} /></div>
          </div>
        </FormModal>} />
      <section className="card">
        <div className="toolbar">
          <div className="tabs" role="tablist">{tabs.map(([k, l, n]) => { const key = k === 'all' ? 'pending' : k === 'every' ? 'all' : k; return <Link key={k} role="tab" aria-selected={tab === key} href={key === 'pending' ? '/reviews' : '/reviews?tab=' + key}>{l}<span className="n" style={{ marginLeft: 6 }}>{n}</span></Link>; })}</div>
          {tab === 'pending' && c('pending') ? <ActionButton action={bulkApproveAction} fields={{}} className="btn btn-secondary btn-sm" confirm={`Publish all ${c('pending')} pending reviews?`}>Publish all</ActionButton> : null}
        </div>
        {list.length ? list.map((r) => (
          <div key={r.id} className="review">
            <div className="row between"><div className="row"><Stars n={r.rating} /><b>{r.name}</b>{r.city ? <span className="muted small">{r.city}</span> : null}{r.source === 'manual' ? <span className="chip" style={{ height: 22 }}>Added by you</span> : null}</div>
              <div className="row"><Badge s={r.status === 'approved' ? 'live' : r.status === 'hidden' ? 'hidden' : 'pending'}>{r.status === 'approved' ? 'Published' : r.status === 'hidden' ? 'Hidden' : 'To approve'}</Badge><span className="faint small">{rel(r.created_at)}</span></div></div>
            <div className="small muted">{r.product_id ? <>On <Link href={'/products/' + r.product_id}>{r.product}</Link></> : 'Store review'}</div>
            {r.body ? <p>{r.body}</p> : null}
            {r.reply ? <div className="reply"><b>Your reply:</b> {r.reply}</div> : null}
            <div className="row">
              {r.status !== 'approved' ? <ActionButton action={reviewOpAction} fields={{ id: r.id, op: 'approved' }} className="btn btn-primary btn-sm">Publish</ActionButton> : null}
              {r.status !== 'hidden' ? <ActionButton action={reviewOpAction} fields={{ id: r.id, op: 'hidden' }}>Hide</ActionButton> : null}
              <FormModal button={r.reply ? 'Edit reply' : 'Reply'} buttonClass="btn btn-secondary btn-sm" title={'Reply to ' + r.name} action={reviewOpAction} resetOnOk={false}>
                <input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="reply" />
                <div className="field"><label htmlFor={'rep' + r.id}>Your reply (shown under the review)</label><textarea id={'rep' + r.id} name="reply" rows={3} defaultValue={r.reply || ''} maxLength={1000} /></div>
              </FormModal>
              <ActionButton action={reviewOpAction} fields={{ id: r.id, op: 'delete' }} className="btn btn-ghost btn-sm" confirm="Delete this review for good?">Delete</ActionButton>
            </div>
          </div>
        )) : <Empty icon="star" title={tab === 'pending' ? 'No reviews to approve' : 'No reviews here'} text="Customers can review products after their order is delivered." />}
      </section>
      <ActionForm action={saveReviewSettingsAction} className="card">
        <div className="card-head"><h2>Review settings</h2><Submit className="btn btn-primary btn-sm">Save</Submit></div>
        <div className="card-body col">
          <label className="switch"><input type="checkbox" name="enabled" defaultChecked={set.enabled} />Show reviews and the “Write a review” form on product pages</label>
          <label className="switch"><input type="checkbox" name="onlyBuyers" defaultChecked={set.onlyBuyers} />Only customers with a delivered order can review</label>
          <label className="switch"><input type="checkbox" name="autoApprove" defaultChecked={set.autoApprove} />Publish 4 and 5 star reviews without approval</label>
          <label className="switch"><input type="checkbox" name="showOnHome" defaultChecked={set.showOnHome} />Show the best reviews on the homepage</label>
        </div>
      </ActionForm>
    </>
  );
}
