import 'server-only';
import { exec, one } from './db';
import { decrypt, encrypt } from './secret';

/* Courier integrations: each merchant links their own Leopards / TCS account (like Shopify apps).
   Leopards: LCS Merchant API (api_key + api_password). TCS: ECOM API (username/password → access token).
   Test mode uses the couriers' staging/sandbox servers. */

export type CourierId = 'leopards' | 'tcs';
export const COURIER_NAME: Record<CourierId, string> = { leopards: 'Leopards', tcs: 'TCS' };
export type LeopardsCreds = { apiKey: string; apiPassword: string };
export type TcsCreds = { username: string; password: string; account: string; costCenter: string };
export type CourierSettings = { test: boolean; originCity: string; serviceCode?: string; shipperName?: string; shipperAddress?: string; shipperMobile?: string };
export type Account<C> = { creds: C; settings: CourierSettings; active: boolean; verifiedAt: Date | null };

export async function getAccount<C = LeopardsCreds | TcsCreds>(mid: number, c: CourierId): Promise<Account<C> | null> {
  const r = await one<{ credentials: string; settings: string; active: number; verified_at: Date | null }>('SELECT credentials, settings, active, verified_at FROM courier_accounts WHERE merchant_id = ? AND courier = ?', [mid, c]);
  if (!r) return null;
  let creds = {} as C, settings = { test: false, originCity: '' } as CourierSettings;
  try { creds = JSON.parse(decrypt(r.credentials) || '{}'); } catch { /* unreadable: APP_SECRET changed */ }
  try { settings = { ...settings, ...JSON.parse(r.settings) }; } catch { /* default */ }
  return { creds, settings, active: !!r.active, verifiedAt: r.verified_at };
}
export async function saveAccount(mid: number, c: CourierId, creds: object, settings: CourierSettings) {
  await exec(`INSERT INTO courier_accounts (merchant_id, courier, credentials, settings, active, verified_at) VALUES (?, ?, ?, ?, 1, UTC_TIMESTAMP())
    ON DUPLICATE KEY UPDATE credentials = VALUES(credentials), settings = VALUES(settings), active = 1, verified_at = UTC_TIMESTAMP()`, [mid, c, encrypt(JSON.stringify(creds)), JSON.stringify(settings)]);
}
export async function connectedCouriers(mid: number): Promise<CourierId[]> {
  const { q } = await import('./db');
  return (await q<{ courier: CourierId }>('SELECT courier FROM courier_accounts WHERE merchant_id = ? AND active = 1', [mid])).map((r) => r.courier);
}

export type ShipmentIn = { orderNumber: number; name: string; phone: string; email: string; address: string; city: string; codAmount: number; weightKg: number; pieces: number; notes: string; contents: string };
export type Booked = { tracking: string; label: string | null };
class CourierError extends Error {}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/* ---------------- Leopards ---------------- */
const lcsBase = (test: boolean) => (test ? 'https://merchantapistaging.leopardscourier.com/api/' : 'https://merchantapi.leopardscourier.com/api/');
async function lcs(a: Account<LeopardsCreds>, method: string, body: Record<string, unknown> = {}) {
  const r = await fetch(lcsBase(a.settings.test) + method + '/format/json/', {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ api_key: a.creds.apiKey, api_password: a.creds.apiPassword, ...body }),
  });
  const text = await r.text();
  let j: Record<string, unknown>;
  try { j = JSON.parse(text); } catch { throw new CourierError('Leopards replied with an unexpected answer (' + r.status + ').'); }
  if (Number(j.status) !== 1) throw new CourierError('Leopards: ' + (typeof j.error === 'string' && j.error ? j.error : 'request was not accepted. Check your API key and password.'));
  return j;
}
export async function leopardsCities(a: Account<LeopardsCreds>) {
  const j = await lcs(a, 'getAllCities');
  return ((j.city_list as { id: number | string; name: string }[]) || []).map((c) => ({ id: String(c.id), name: String(c.name) }));
}
async function leopardsCityId(a: Account<LeopardsCreds>, name: string) {
  const list = await leopardsCities(a);
  const hit = list.find((c) => norm(c.name) === norm(name)) || list.find((c) => norm(c.name).startsWith(norm(name)) || norm(name).startsWith(norm(c.name)));
  if (!hit) throw new CourierError(`Leopards doesn’t list the city “${name}”. Edit the order’s city to match a Leopards city.`);
  return hit.id;
}
export async function leopardsBook(a: Account<LeopardsCreds>, s: ShipmentIn): Promise<Booked> {
  const origin = a.settings.originCity ? await leopardsCityId(a, a.settings.originCity) : 'self';
  const j = await lcs(a, 'bookPacket', {
    booked_packet_weight: Math.max(1, Math.round(s.weightKg * 1000)), booked_packet_no_piece: s.pieces, booked_packet_collect_amount: s.codAmount,
    booked_packet_order_id: String(s.orderNumber), origin_city: origin, destination_city: await leopardsCityId(a, s.city),
    shipment_name_eng: 'self', shipment_email: 'self', shipment_phone: 'self', shipment_address: 'self',
    consignment_name_eng: s.name, consignment_email: s.email || '', consignment_phone: s.phone, consignment_address: s.address,
    special_instructions: (s.notes || s.contents || 'Handle with care').slice(0, 250),
  });
  const tracking = String(j.track_number || '');
  if (!tracking) throw new CourierError('Leopards didn’t return a tracking number.');
  return { tracking, label: typeof j.slip_link === 'string' && /^https:\/\//.test(j.slip_link) ? j.slip_link : null };
}
export async function leopardsTrack(a: Account<LeopardsCreds>, cn: string) {
  const j = await lcs(a, 'trackBookedPacket', { track_numbers: cn });
  const p = ((j.packet_list as Record<string, unknown>[]) || [])[0] || {};
  const hist = (p['Tracking Detail'] as Record<string, string>[]) || [];
  const last = hist[hist.length - 1];
  return String(p.booked_packet_status || last?.Status || 'Booked');
}
export async function leopardsCancel(a: Account<LeopardsCreds>, cn: string) { await lcs(a, 'cancelBookedPackets', { cn_numbers: cn }); }

/* ---------------- TCS ---------------- */
const tcsBase = (test: boolean) => (test ? 'https://devconnect.tcscourier.com' : 'https://ociconnect.tcscourier.com');
const tokens = new Map<string, { t: string; exp: number }>();
async function tcsToken(a: Account<TcsCreds>) {
  const k = a.settings.test + a.creds.username;
  const c = tokens.get(k);
  if (c && c.exp > Date.now()) return c.t;
  const r = await fetch(tcsBase(a.settings.test) + '/ecom/api/authentication/token?' + new URLSearchParams({ username: a.creds.username, password: a.creds.password }), { signal: AbortSignal.timeout(20000), headers: { accept: 'application/json' } });
  const j = (await r.json().catch(() => ({}))) as { accesstoken?: string; message?: string };
  if (!r.ok || !j.accesstoken) throw new CourierError('TCS: sign-in failed. Check your TCS API username and password.');
  tokens.set(k, { t: j.accesstoken, exp: Date.now() + 50 * 60000 });
  return j.accesstoken;
}
async function tcs(a: Account<TcsCreds>, path: string, init: { method?: string; query?: Record<string, string>; body?: Record<string, unknown> } = {}) {
  const t = await tcsToken(a);
  const url = tcsBase(a.settings.test) + path + (init.query ? '?' + new URLSearchParams({ ...init.query, accesstoken: t }) : '');
  const r = await fetch(url, {
    method: init.method || 'GET', signal: AbortSignal.timeout(20000),
    headers: { accept: 'application/json', authorization: 'Bearer ' + t, ...(init.body ? { 'content-type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify({ accesstoken: t, ...init.body }) : undefined,
  });
  return r;
}
export async function tcsVerify(a: Account<TcsCreds>) { await tcsToken(a); }
export async function tcsBook(a: Account<TcsCreds>, s: ShipmentIn): Promise<Booked> {
  const [first, ...rest] = s.name.trim().split(/\s+/);
  const r = await tcs(a, '/ecom/api/booking/create', { method: 'POST', body: {
    shipperinfo: { tcsaccount: a.creds.account, shippername: (a.settings.shipperName || 'Store').slice(0, 50), address1: (a.settings.shipperAddress || a.settings.originCity).slice(0, 120), countrycode: 'PK', countryname: 'Pakistan', cityname: a.settings.originCity, mobile: (a.settings.shipperMobile || '').replace(/\D/g, '').slice(-11) },
    consigneeinfo: { firstname: first || s.name, middlename: '', lastname: rest.join(' '), address1: s.address.slice(0, 120), countrycode: 'PK', countryname: 'Pakistan', cityname: s.city, mobile: s.phone, email: s.email || undefined },
    vendorinfo: {},
    shipmentinfo: { costcentercode: a.creds.costCenter, servicecode: a.settings.serviceCode || 'O', currency: 'PKR', codamount: s.codAmount, weightinkg: Math.max(0.5, s.weightKg), pieces: s.pieces, fragile: false, referenceno: String(s.orderNumber), contentdesc: s.contents.slice(0, 100), remarks: s.notes.slice(0, 500) },
  } });
  const j = (await r.json().catch(() => ({}))) as { consignmentNo?: string | number; message?: string };
  if (!r.ok || !j.consignmentNo) throw new CourierError('TCS: ' + (j.message || 'booking was not accepted (' + r.status + ').'));
  return { tracking: String(j.consignmentNo), label: null };
}
export async function tcsTrack(a: Account<TcsCreds>, cn: string) {
  const r = await tcs(a, '/tracking/api/Tracking/GetDynamicTrackDetail', { query: { consignee: cn } });
  const j = (await r.json().catch(() => ({}))) as { deliveryinfo?: { status?: string }[]; checkpoints?: { status?: string }[]; shipmentsummary?: string };
  return String(j.deliveryinfo?.[0]?.status || j.checkpoints?.[0]?.status || j.shipmentsummary || 'Booked');
}
export async function tcsCancel(a: Account<TcsCreds>, cn: string) {
  const r = await tcs(a, '/ecom/api/booking/cancel', { method: 'POST', body: { consignmentNumber: Number(cn) } });
  const j = (await r.json().catch(() => ({}))) as { message?: string };
  if (!/success/i.test(j.message || '')) throw new CourierError('TCS: ' + (j.message || 'could not cancel'));
}
export async function tcsLabel(a: Account<TcsCreds>, cn: string) {
  return tcs(a, '/ecom/api/print/label', { query: { consignmentno: cn, shipperdetail: 'true' } });
}
export { CourierError };
