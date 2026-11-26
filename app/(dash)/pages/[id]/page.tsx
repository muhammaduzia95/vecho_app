import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireStore } from '@/lib/auth';
import { one } from '@/lib/db';
import { cleanSections, type Section } from '@/lib/sections';
import { PageHead } from '@/components/ui';
import PageBuilder from '@/components/PageBuilder';

export const metadata = { title: 'Edit page' };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStore();
  const p = await one<{ id: number; kind: string; slug: string; title: string; body: string | null; sections: string | null; visible: number }>('SELECT id, kind, slug, title, body, sections, visible FROM store_pages WHERE id = ? AND merchant_id = ?', [Number((await params).id), s.id]);
  if (!p) notFound();
  if (p.kind === 'policy') redirect('/settings/policies');
  let sections: Section[] = [];
  try { sections = cleanSections(JSON.parse(p.sections || '[]')); } catch { sections = []; }
  if (!sections.length && p.body) sections = cleanSections([{ type: 'text', on: true, data: { heading: '', text: p.body } }]);
  return (
    <>
      <PageHead back={{ href: '/pages', label: 'Pages' }} title={p.title} sub={<>Build the page from sections. Add it to your store menu in <Link href="/menus">Menus</Link>.</>} />
      <PageBuilder page={{ id: p.id, title: p.title, slug: p.slug, visible: !!p.visible, sections }} url={s.url} />
    </>
  );
}
