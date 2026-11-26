import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { getAllSettings, withAllSections } from '@/lib/settings';
import StoreDesigner from '@/components/StoreDesigner';

export const metadata = { title: 'Store design' };

export default async function StorePage() {
  const s = await requireStore();
  const st = await getAllSettings(s.id);
  const cats = await q<{ name: string }>('SELECT name FROM categories WHERE merchant_id = ? AND visible = 1 ORDER BY sort, name LIMIT 4', [s.id]);
  const prods = await q<{ name: string; price: number; image: string | null }>("SELECT p.name, p.price, (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image FROM products p WHERE p.merchant_id = ? AND p.status = 'active' ORDER BY p.created_at DESC LIMIT 8", [s.id]);
  const vids = await q<{ n: number }>('SELECT COUNT(*) AS n FROM social_videos WHERE merchant_id = ? AND visible = 1', [s.id]);
  const revs = await q<{ name: string; rating: number; body: string }>("SELECT name, rating, COALESCE(body, '') AS body FROM reviews WHERE merchant_id = ? AND status = 'approved' AND rating >= 4 ORDER BY created_at DESC LIMIT 3", [s.id]);
  const menu = await q<{ label: string }>("SELECT label FROM menu_items WHERE merchant_id = ? AND menu = 'header' AND parent_id IS NULL ORDER BY sort LIMIT 5", [s.id]);
  return <StoreDesigner theme={withAllSections(st.theme)} d={{ name: s.name, host: s.url.replace('https://', ''), categories: cats.map((c) => c.name), products: prods, videos: Number(vids[0]?.n || 0), reviews: revs, menu: menu.map((m) => m.label), whatsapp: st.whatsapp.floating && !!st.whatsapp.number }} />;
}
