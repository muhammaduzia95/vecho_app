import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtShort, rs } from '@/lib/format';
import { Badge, Empty, PageHead } from '@/components/ui';
import { ActionButton, CopyButton, FormModal } from '@/components/client';
import Icon from '@/components/Icon';
import { discountOpAction, saveDiscountAction } from '@/app/actions/catalog';

export const metadata = { title: 'Discounts' };

export default async function Discounts() {
  const s = await requireStore();
  const list = await q<{ id: number; code: string; type: string; value: number; min_order: number; uses: number; max_uses: number; starts_at: Date; ends_at: Date | null; active: number }>('SELECT * FROM discounts WHERE merchant_id = ? ORDER BY active DESC, id DESC', [s.id]);
  const status = (d: (typeof list)[0]): [string, string] => !d.active ? ['off', 'Off'] : d.ends_at && new Date(d.ends_at) < new Date() ? ['expired', 'Expired'] : d.max_uses && d.uses >= d.max_uses ? ['expired', 'Used up'] : ['active', 'Active'];
  return (
    <>
      <PageHead title="Discounts" sub="Codes customers enter at checkout." actions={
        <FormModal button={<><Icon name="plus" size={16} />Create discount</>} title="Create discount" action={saveDiscountAction} submit="Create discount">
          <div className="form-grid">
            <div className="field full"><label htmlFor="dc">Code</label><input id="dc" name="code" style={{ textTransform: 'uppercase' }} placeholder="e.g. EID20" maxLength={20} required /></div>
            <div className="field"><label htmlFor="dt">Type</label><select id="dt" name="type"><option value="percent">Percentage off</option><option value="fixed">Fixed amount off (Rs)</option></select></div>
            <div className="field"><label htmlFor="dv">Value</label><input id="dv" name="value" type="number" min={1} placeholder="20" required /></div>
            <div className="field"><label htmlFor="dm">Minimum order (Rs)</label><input id="dm" name="min_order" type="number" min={0} placeholder="0 = none" /></div>
            <div className="field"><label htmlFor="dl">Total uses limit</label><input id="dl" name="max_uses" type="number" min={0} placeholder="0 = unlimited" /></div>
            <div className="field"><label htmlFor="de">End date (optional)</label><input id="de" name="ends" type="date" /></div>
          </div>
        </FormModal>} />
      <section className="card">
        {list.length ? <div className="table-wrap"><table><thead><tr><th>Code</th><th>Discount</th><th>Minimum order</th><th>Used</th><th>Dates</th><th>Status</th><th className="num">Actions</th></tr></thead><tbody>
          {list.map((d) => { const [k, l] = status(d); return <tr key={d.id}>
            <td><span className="strong" style={{ fontFamily: 'ui-monospace, monospace' }}>{d.code}</span></td>
            <td>{d.type === 'percent' ? d.value + '% off' : rs(d.value) + ' off'}</td><td>{d.min_order ? rs(d.min_order) : <span className="faint">None</span>}</td>
            <td>{d.uses}{d.max_uses ? ' / ' + d.max_uses : ''}</td><td className="small nowrap">{fmtShort(d.starts_at)} – {d.ends_at ? fmtShort(d.ends_at) : 'no end'}</td><td><Badge s={k}>{l}</Badge></td>
            <td className="num nowrap"><ActionButton action={discountOpAction} fields={{ id: d.id, op: 'toggle' }} className="btn btn-ghost btn-sm">{d.active ? 'Turn off' : 'Turn on'}</ActionButton><CopyButton text={d.code} label="" className="icon-btn" />
              <ActionButton action={discountOpAction} fields={{ id: d.id, op: 'delete' }} className="icon-btn" label={'Delete ' + d.code} confirm={`Delete ${d.code}?`}><Icon name="trash" size={16} /></ActionButton></td></tr>; })}
        </tbody></table></div> : <Empty icon="discounts" title="No discounts yet" text="Create a code like EID20 to share on Instagram." />}
      </section>
    </>
  );
}
