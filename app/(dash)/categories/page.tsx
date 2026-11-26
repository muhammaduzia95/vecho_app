import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { Badge, Empty, PageHead } from '@/components/ui';
import { ActionButton, FormModal } from '@/components/client';
import Icon from '@/components/Icon';
import { categoryOpAction, saveCategoryAction } from '@/app/actions/catalog';

export const metadata = { title: 'Categories' };

function Fields({ c }: { c?: { id: number; name: string; description: string } }) {
  return <>
    {c ? <input type="hidden" name="id" value={c.id} /> : null}
    <div className="field"><label htmlFor={'cn' + (c?.id || 0)}>Name</label><input id={'cn' + (c?.id || 0)} name="name" defaultValue={c?.name} placeholder="e.g. Women" maxLength={80} required /></div>
    <div className="field"><label htmlFor={'cd' + (c?.id || 0)}>Description</label><textarea id={'cd' + (c?.id || 0)} name="description" rows={3} defaultValue={c?.description} maxLength={500} /></div>
    <div className="field"><label htmlFor={'ci' + (c?.id || 0)}>Image (optional)</label><input id={'ci' + (c?.id || 0)} name="image" type="file" accept="image/png,image/jpeg,image/webp" /><span className="help">Shown in “Shop by category” on your homepage</span></div>
  </>;
}

export default async function Categories() {
  const s = await requireStore();
  const cats = await q<{ id: number; name: string; slug: string; description: string; image_url: string | null; visible: number; n: number }>(
    'SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS n FROM categories c WHERE c.merchant_id = ? ORDER BY c.sort, c.name', [s.id]);
  return (
    <>
      <PageHead title="Categories" sub={<>Group products so customers can browse. Add them to your store menu in <Link href="/menus">Menus</Link>.</>}
        actions={<FormModal button={<><Icon name="plus" size={16} />Add category</>} title="Add category" action={saveCategoryAction}><Fields /></FormModal>} />
      <section className="card">
        {cats.length ? <div className="table-wrap"><table><thead><tr><th>Category</th><th className="num">Products</th><th>Link</th><th>Store</th><th className="num">Actions</th></tr></thead><tbody>
          {cats.map((c) => <tr key={c.id}>
            <td><div className="cell-prod">{c.image_url ? <img className="img-thumb" src={c.image_url} alt="" /> : <span className="thumb" style={{ background: 'var(--brand-tint)' }}><Icon name="categories" size={16} /></span>}<div><span className="strong">{c.name}</span><span className="sub">{c.description}</span></div></div></td>
            <td className="num"><Link href={'/products?cat=' + c.id}>{Number(c.n)}</Link></td>
            <td className="faint small">/collections/{c.slug}</td>
            <td><ActionButton action={categoryOpAction} fields={{ id: c.id, op: 'toggle' }} className="btn btn-ghost btn-sm">{c.visible ? <Badge s="live">Shown</Badge> : <Badge s="hidden">Hidden</Badge>}</ActionButton></td>
            <td className="num nowrap">
              <ActionButton action={categoryOpAction} fields={{ id: c.id, op: 'up' }} className="icon-btn" label={'Move ' + c.name + ' up'}><Icon name="arrowUp" size={16} /></ActionButton>
              <ActionButton action={categoryOpAction} fields={{ id: c.id, op: 'down' }} className="icon-btn" label={'Move ' + c.name + ' down'}><Icon name="arrowDown" size={16} /></ActionButton>
              <FormModal button={<Icon name="edit" size={16} />} buttonClass="icon-btn" buttonLabel={'Edit ' + c.name} title={'Edit ' + c.name} action={saveCategoryAction} resetOnOk={false}><Fields c={c} />{c.image_url ? <p className="small">Current image: <a href={c.image_url} target="_blank" rel="noopener">view</a></p> : null}</FormModal>
              <ActionButton action={categoryOpAction} fields={{ id: c.id, op: 'delete' }} className="icon-btn" label={'Delete ' + c.name} confirm={`Delete ${c.name}? Its ${c.n} product(s) are kept without a category.`}><Icon name="trash" size={16} /></ActionButton>
            </td></tr>)}
        </tbody></table></div> : <Empty icon="categories" title="No categories yet" text="Create categories like Men, Women or Sale." />}
      </section>
    </>
  );
}
