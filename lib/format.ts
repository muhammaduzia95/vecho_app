/* Formatting helpers shared by server and client components. */

export const rs = (n: number | string | null | undefined) => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-US');
const TZ = 'Asia/Karachi';
const d = (v: Date | string | null | undefined) => (v ? (v instanceof Date ? v : new Date(v)) : null);
export const fmtDate = (v: Date | string | null | undefined) => { const x = d(v); return x ? x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ }) : '–'; };
export const fmtShort = (v: Date | string | null | undefined) => { const x = d(v); return x ? x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ }) : '–'; };
export const fmtTime = (v: Date | string | null | undefined) => { const x = d(v); return x ? x.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '–'; };
export function rel(v: Date | string | null | undefined) {
  const x = d(v); if (!x) return '–';
  const s = (Date.now() - x.getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' hr ago';
  if (s < 86400 * 2) return 'yesterday';
  if (s < 86400 * 30) return Math.floor(s / 86400) + ' days ago';
  return fmtDate(x);
}
export const plural = (n: number, w: string) => n + ' ' + w + (n === 1 ? '' : 's');
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'item';

/** 0300 1234567 / +92 300 1234567 / 923001234567 → 03001234567, or '' if not a Pakistani mobile. */
export function normalizePhone(v: string) {
  const x = String(v || '').replace(/[\s\-()]/g, '');
  const m = x.match(/^(?:\+?92|0)?(3\d{9})$/);
  return m ? '0' + m[1] : '';
}
export const prettyPhone = (p: string) => (/^03\d{9}$/.test(p) ? p.slice(0, 4) + ' ' + p.slice(4) : p);
/** wa.me link. Accepts 03XXXXXXXXX or international digits. */
export function waLink(phone: string, text?: string) {
  let n = String(phone || '').replace(/\D/g, '');
  if (n.startsWith('0')) n = '92' + n.slice(1);
  return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
}
/** Replace {name} style variables. Unknown ones are left as is. */
export const fillTemplate = (t: string, vars: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

export const ORDER_LABEL: Record<string, string> = { pending: 'To confirm', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned' };
export const PAY_LABEL: Record<string, string> = { cod: 'Cash on Delivery', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', bank: 'Bank transfer' };
export const CITIES = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Gujranwala', 'Sialkot', 'Hyderabad', 'Quetta', 'Bahawalpur', 'Sargodha', 'Sukkur', 'Abbottabad'];
