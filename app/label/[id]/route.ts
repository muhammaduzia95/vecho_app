import { currentStore } from '@/lib/auth';
import { one } from '@/lib/db';
import { getAccount, tcsLabel, type Account, type TcsCreds } from '@/lib/couriers';

/* Courier airway bill: Leopards gives a link; TCS returns a PDF we pass through. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await currentStore();
  if (!s || s.status !== 'active') return new Response('Not signed in', { status: 401 });
  const o = await one<{ courier: string; tracking: string; shipment_label: string | null }>('SELECT courier, tracking, shipment_label FROM orders WHERE id = ? AND merchant_id = ?', [Number((await ctx.params).id), s.id]);
  if (!o || !o.tracking) return new Response('Not found', { status: 404 });
  if (o.shipment_label && /^https:\/\//.test(o.shipment_label)) return Response.redirect(o.shipment_label, 302);
  if (/^tcs$/i.test(o.courier)) {
    const a = await getAccount<TcsCreds>(s.id, 'tcs');
    if (!a) return new Response('Connect TCS in Settings → Couriers', { status: 400 });
    const r = await tcsLabel(a as Account<TcsCreds>, o.tracking).catch(() => null);
    if (r && r.ok && /pdf/i.test(r.headers.get('content-type') || '')) return new Response(r.body, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${o.tracking}.pdf"` } });
    return new Response('TCS could not create the label yet. Try again in a minute.', { status: 502 });
  }
  return new Response('No label for this courier', { status: 404 });
}
