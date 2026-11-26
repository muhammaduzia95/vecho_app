import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { categoriesOf, pagesOf, productsBrief } from '@/lib/data';
import { PageHead } from '@/components/ui';
import MenuEditor from '@/components/MenuEditor';

export const metadata = { title: 'Menus' };

export default async function Menus() {
  const s = await requireStore();
  const rows = await q<{ id: number; menu: 'header' | 'footer'; parent_id: number | null; label: string; link_type: string; link_ref: string }>('SELECT id, menu, parent_id, label, link_type, link_ref FROM menu_items WHERE merchant_id = ? ORDER BY menu, sort, id', [s.id]);
  const items = (m: string) => rows.filter((r) => r.menu === m).map((r) => ({ label: r.label, type: r.link_type, ref: r.link_ref, child: !!r.parent_id }));
  const opts = { categories: await categoriesOf(s.id), pages: (await pagesOf(s.id)).map((p) => ({ slug: p.slug, title: p.title })), products: (await productsBrief(s.id)).filter((p) => p.status === 'active') };
  return (
    <>
      <PageHead title="Menus" sub={<>The links in your store header and footer. Create categories in <Link href="/categories">Categories</Link> and pages in <Link href="/pages">Pages</Link> first.</>} />
      <MenuEditor menu="header" title="Main menu" hint="Shown at the top of every page. Use the indent button to make a drop-down under the item above." items={items('header')} opts={opts} />
      <MenuEditor menu="footer" title="Footer menu" hint="Shown at the bottom. Good for policies, About us and contact." items={items('footer')} opts={opts} />
    </>
  );
}
