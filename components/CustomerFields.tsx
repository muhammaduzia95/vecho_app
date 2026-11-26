import { CITIES } from '@/lib/format';

export default function CustomerFields({ c }: { c?: { id: number; name: string; phone: string; email: string; city: string; address: string } }) {
  const k = c?.id || 0;
  return <div className="form-grid">{c ? <input type="hidden" name="id" value={c.id} /> : null}
    <div className="field"><label htmlFor={'a1' + k}>Name</label><input id={'a1' + k} name="name" defaultValue={c?.name} required /></div>
    <div className="field"><label htmlFor={'a2' + k}>Phone</label><input id={'a2' + k} name="phone" defaultValue={c?.phone} placeholder="03XX XXXXXXX" inputMode="tel" required /></div>
    <div className="field full"><label htmlFor={'a3' + k}>Address</label><input id={'a3' + k} name="address" defaultValue={c?.address} /></div>
    <div className="field"><label htmlFor={'a4' + k}>City</label><input id={'a4' + k} name="city" defaultValue={c?.city} list="ccities" /><datalist id="ccities">{CITIES.map((x) => <option key={x} value={x} />)}</datalist></div>
    <div className="field"><label htmlFor={'a5' + k}>Email (optional)</label><input id={'a5' + k} name="email" type="email" defaultValue={c?.email} /></div></div>;
}

