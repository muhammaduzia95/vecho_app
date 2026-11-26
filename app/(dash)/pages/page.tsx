import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { rel } from '@/lib/format';
import { Badge, PageHead } from '@/components/ui';
import { ActionButton, FormModal, RowLink } from '@/components/client';
import Icon from '@/components/Icon';
import { createPageAction, deletePageAction } from '@/app/actions/store';

export const metadata = { title: 'Pages' };

export default async function Pages() {
  const s = await requireStore();
  const pages = await q<{ id: number; kind: string; slug: string; title: string; sections: string | null; visible: number; updated_at: Date }>('SELECT id, kind, slug, title, sections, visible, updated_at FROM store_pages WHERE merchant_id = ? ORDER BY kind, title', [s.id]);
  const count = (j: string | null) => { try { return (JSON.parse(j || '[]') as unknown[]).length; } catch { return 0; } };
  return (
    <>
      <PageHead title="Pages" sub={<>About us, size guide, FAQ and more, built from ready-made sections. Add them to your store in <Link href="/menus">Menus</Link>.</>}
        actions={<FormModal button={<><Icon name="plus" size={16} />Add page</>} title="Add page" action={createPageAction} submit="Create page">
          <div className="field"><label htmlFor="np">Title</label><input id="np" name="title" maxLength={120} placeholder="e.g. Size guide" required /></div>
          <div className="field"><label htmlFor="nt">Start from</label><select id="nt" name="template"><option value="blank">Blank page</option><option value="about">About us template</option><option value="faq">FAQ template</option></select></div>
        </FormModal>} />
      <section className="card"><div className="table-wrap"><table><thead><tr><th>Page</th><th>Sections</th><th>Status</th><th>Updated</th><th className="num">Actions</th></tr></thead><tbody>
        {pages.map((p) => p.kind === 'policy' ? (
          <tr key={p.id}><td><span className="strong">{p.title}</span><span className="sub">/{p.slug}</span></td><td className="faint small">Policy</td><td>{p.visible ? <Badge s="live">Published</Badge> : <Badge s="hidden">Hidden</Badge>}</td><td>{rel(p.updated_at)}</td>
            <td className="num"><Link className="btn btn-ghost btn-sm" href={'/settings/policies#' + p.slug.replace('/', '-')}>Edit in Settings → Policies</Link></td></tr>
        ) : (
          <RowLink key={p.id} href={'/pages/' + p.id}><td><Link className="strong" style={{ color: 'var(--ink)', textDecoration: 'none' }} href={'/pages/' + p.id}>{p.title}</Link><span className="sub">/pages/{p.slug}</span></td><td>{count(p.sections) || <span className="faint">Text only</span>}</td>
            <td>{p.visible ? <Badge s="live">Published</Badge> : <Badge s="hidden">Hidden</Badge>}</td><td>{rel(p.updated_at)}</td>
            <td className="num nowrap"><Link className="icon-btn" href={'/pages/' + p.id} aria-label={'Edit ' + p.title}><Icon name="edit" size={16} /></Link>
              <ActionButton action={deletePageAction} fields={{ id: p.id }} className="icon-btn" label={'Delete ' + p.title} confirm={`Delete ${p.title}? It’s also removed from your menus.`}><Icon name="trash" size={16} /></ActionButton></td></RowLink>
        ))}
      </tbody></table></div></section>
    </>
  );
}
