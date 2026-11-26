'use server';
import { revalidatePath } from 'next/cache';
import { requireStore } from '@/lib/auth';
import { exec, one, q, tx } from '@/lib/db';
import { changeStatus } from '@/lib/orders';
import { secretReady } from '@/lib/secret';
import {
  COURIER_NAME, CourierError, getAccount, leopardsBook, leopardsCancel, leopardsCities, leopardsTrack, saveAccount, tcsBook, tcsCancel, tcsTrack, tcsVerify,
  type Account, type CourierId, type LeopardsCreds, type TcsCreds,
} from '@/lib/couriers';
import { normalizePhone } from '@/lib/format';
import { activity, bool, fail, guard, int, ok, str, UserError, type ActionState } from '@/lib/action';

const asUser = (e: unknown) => { if (e instanceof CourierError) throw new UserError(e.message); if (e instanceof Error && /timeout|fetch failed|ENOTFOUND|ECONN/i.test(e.message)) throw new UserError('Couldn’t reach the courier. Please try again in a minute.'); throw e; };

export async function saveCourierAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    if (!secretReady()) return fail('Courier linking isn’t available yet. Please contact Vecho support.');
    const c = str(fd, 'courier') as CourierId;
    if (c !== 'leopards' && c !== 'tcs') return fail('Unknown courier.');
    const old = await getAccount<Record<string, string>>(s.id, c);
    const keep = (k: string, max = 200) => str(fd, k, max) || old?.creds?.[k] || '';
    const settings = { test: bool(fd, 'test'), originCity: str(fd, 'originCity', 60), serviceCode: str(fd, 'serviceCode', 6), shipperName: str(fd, 'shipperName', 50), shipperAddress: str(fd, 'shipperAddress', 120), shipperMobile: normalizePhone(str(fd, 'shipperMobile', 20)) };
    try {
      if (c === 'leopards') {
        const creds: LeopardsCreds = { apiKey: keep('apiKey'), apiPassword: keep('apiPassword') };
        if (!creds.apiKey || !creds.apiPassword) return fail('Enter your Leopards API key and API password.');
        const a: Account<LeopardsCreds> = { creds, settings, active: true, verifiedAt: null };
        const cities = await leopardsCities(a);
        if (settings.originCity && !cities.some((x) => x.name.toLowerCase().replace(/[^a-z]/g, '') === settings.originCity.toLowerCase().replace(/[^a-z]/g, ''))) return fail(`Leopards doesn’t list “${settings.originCity}”. Type your pickup city as Leopards spells it.`);
        await saveAccount(s.id, c, creds, settings);
      } else {
        const creds: TcsCreds = { username: keep('username'), password: keep('password'), account: keep('account', 12), costCenter: keep('costCenter', 20) };
        if (!creds.username || !creds.password || !creds.account || !creds.costCenter) return fail('Enter your TCS API username, password, account number and cost center code.');
        if (!settings.originCity || !settings.shipperMobile || !settings.shipperAddress) return fail('Enter your pickup city, address and mobile number.');
        await tcsVerify({ creds, settings, active: true, verifiedAt: null });
        await saveAccount(s.id, c, creds, settings);
      }
    } catch (e) { asUser(e); }
    await activity(s.id, 'Connected ' + COURIER_NAME[c]);
    revalidatePath('/settings/couriers');
    return ok(COURIER_NAME[c] + ' connected' + (settings.test ? ' (test mode)' : ''));
  });
}
export async function disconnectCourierAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const c = str(fd, 'courier') as CourierId;
    await exec('DELETE FROM courier_accounts WHERE merchant_id = ? AND courier = ?', [s.id, c]);
    revalidatePath('/settings/couriers');
    return ok((COURIER_NAME[c] || 'Courier') + ' disconnected');
  });
}

type O = { id: number; number: number; name: string; phone: string; email: string; address: string; landmark: string; city: string; total: number; payment_status: string; status: string; customer_note: string; courier: string; tracking: string };
export async function bookShipmentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), c = str(fd, 'courier') as CourierId;
    const o = await one<O>('SELECT * FROM orders WHERE id = ? AND merchant_id = ?', [id, s.id]);
    if (!o) return fail('Order not found.');
    if (o.status !== 'confirmed') return fail('Confirm the order before booking a courier.');
    const a = await getAccount(s.id, c);
    if (!a) return fail('Connect ' + (COURIER_NAME[c] || 'the courier') + ' in Settings → Couriers first.');
    const items = await q<{ name: string; qty: number; weight: number | null }>('SELECT oi.name, oi.qty, p.weight FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?', [id]);
    const weight = Number(fd.get('weight')) || items.reduce((w, i) => w + (Number(i.weight) || 0.5) * i.qty, 0) || 0.5;
    const ship = {
      orderNumber: o.number, name: o.name, phone: o.phone, email: o.email, address: o.address + (o.landmark ? ', near ' + o.landmark : ''), city: o.city,
      codAmount: o.payment_status === 'paid' ? 0 : o.total, weightKg: Math.min(100, weight), pieces: int(fd, 'pieces', 1, 50) || 1,
      notes: str(fd, 'notes', 250) || o.customer_note, contents: items.map((i) => i.qty + ' x ' + i.name).join(', ').slice(0, 200),
    };
    let booked = { tracking: '', label: null as string | null };
    try { booked = c === 'leopards' ? await leopardsBook(a as Account<LeopardsCreds>, ship) : await tcsBook(a as Account<TcsCreds>, ship); } catch (e) { asUser(e); }
    await tx(async (cn) => {
      await changeStatus(cn, s.id, id, 'shipped', { courier: COURIER_NAME[c], tracking: booked.tracking });
      await cn.query("UPDATE orders SET shipment_label = ?, shipment_status = 'Booked', shipment_checked_at = UTC_TIMESTAMP() WHERE id = ?", [booked.label, id]);
    });
    await activity(s.id, `Booked order ${o.number} with ${COURIER_NAME[c]}`);
    revalidatePath('/orders/' + id); revalidatePath('/orders');
    return ok(`Booked with ${COURIER_NAME[c]} · ${booked.tracking}`, { tracking: booked.tracking });
  });
}

const courierOf = (name: string): CourierId | null => (/leopards/i.test(name) ? 'leopards' : /^tcs$/i.test(name) ? 'tcs' : null);
export async function refreshTrackingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id');
    const o = await one<O>('SELECT * FROM orders WHERE id = ? AND merchant_id = ?', [id, s.id]);
    const c = o ? courierOf(o.courier) : null;
    if (!o || !c || !o.tracking) return fail('This order wasn’t booked through a linked courier.');
    const a = await getAccount(s.id, c);
    if (!a) return fail('Connect ' + COURIER_NAME[c] + ' in Settings → Couriers.');
    let st = '';
    try { st = c === 'leopards' ? await leopardsTrack(a as Account<LeopardsCreds>, o.tracking) : await tcsTrack(a as Account<TcsCreds>, o.tracking); } catch (e) { asUser(e); }
    await exec('UPDATE orders SET shipment_status = ?, shipment_checked_at = UTC_TIMESTAMP() WHERE id = ?', [st.slice(0, 120), id]);
    revalidatePath('/orders/' + id);
    return ok(COURIER_NAME[c] + ': ' + st);
  });
}
export async function cancelShipmentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id');
    const o = await one<O>('SELECT * FROM orders WHERE id = ? AND merchant_id = ?', [id, s.id]);
    const c = o ? courierOf(o.courier) : null;
    if (!o || !c || o.status !== 'shipped') return fail('Only shipped orders booked through a linked courier can be cancelled here.');
    const a = await getAccount(s.id, c);
    if (!a) return fail('Connect ' + COURIER_NAME[c] + ' in Settings → Couriers.');
    try { if (c === 'leopards') await leopardsCancel(a as Account<LeopardsCreds>, o.tracking); else await tcsCancel(a as Account<TcsCreds>, o.tracking); } catch (e) { asUser(e); }
    await exec("UPDATE orders SET status = 'confirmed', courier = '', tracking = '', shipment_status = '', shipment_label = NULL WHERE id = ?", [id]);
    await exec('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)', [id, 'booking', COURIER_NAME[c] + ' booking ' + o.tracking + ' cancelled']);
    revalidatePath('/orders/' + id);
    return ok('Courier booking cancelled. The order is back to “Confirmed”');
  });
}
