import { requireStore } from '@/lib/auth';
import { one } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import Shell from '@/components/Shell';

export const dynamic = 'force-dynamic';

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStore();
  const low = (await getSettings(s.id, 'notifications')).lowStockAt;
  const c = await one<{ orders: number; reviews: number; messages: number; awaiting: number; low: number }>(
    `SELECT (SELECT COUNT(*) FROM orders WHERE merchant_id = ? AND status = 'pending') AS orders,
            (SELECT COUNT(*) FROM reviews WHERE merchant_id = ? AND status = 'pending') AS reviews,
            (SELECT COUNT(*) FROM contact_messages WHERE merchant_id = ? AND is_read = 0) AS messages,
            (SELECT COUNT(*) FROM orders WHERE merchant_id = ? AND payment_status = 'awaiting' AND status NOT IN ('cancelled','returned')) AS awaiting,
            (SELECT COUNT(*) FROM products p WHERE p.merchant_id = ? AND p.status = 'active' AND p.track_stock = 1
               AND (SELECT COALESCE(SUM(v.stock),0) FROM product_variants v WHERE v.product_id = p.id) <= ?) AS low`, [s.id, s.id, s.id, s.id, s.id, low]);
  const n = { orders: Number(c?.orders || 0), reviews: Number(c?.reviews || 0), messages: Number(c?.messages || 0), awaiting: Number(c?.awaiting || 0), low: Number(c?.low || 0) };
  const alerts = [
    n.orders ? { text: `${n.orders} order${n.orders === 1 ? '' : 's'} waiting for confirmation`, href: '/orders?tab=pending' } : null,
    n.awaiting ? { text: `${n.awaiting} JazzCash/Easypaisa payment${n.awaiting === 1 ? '' : 's'} to check`, href: '/orders?pay=awaiting' } : null,
    n.messages ? { text: `${n.messages} new message${n.messages === 1 ? '' : 's'} from your contact page`, href: '/messages' } : null,
    n.reviews ? { text: `${n.reviews} new review${n.reviews === 1 ? '' : 's'} to approve`, href: '/reviews' } : null,
    n.low ? { text: `${n.low} product${n.low === 1 ? '' : 's'} low on stock`, href: '/inventory?filter=low' } : null,
    s.daysLeft != null && s.daysLeft <= 7 ? { text: s.daysLeft > 0 ? `Your ${s.planName} plan renews in ${s.daysLeft} days` : 'Your plan has expired', href: '/settings/billing' } : null,
  ].filter(Boolean) as { text: string; href: string }[];
  return (
    <Shell store={{ name: s.name, url: s.url, owner: s.owner, email: s.email, planName: s.planName, daysLeft: s.daysLeft }} counts={{ orders: n.orders, reviews: n.reviews, messages: n.messages }} alerts={alerts}>
      {children}
    </Shell>
  );
}
