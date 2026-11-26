import 'server-only';
import { exec, q } from './db';

/* Store settings, saved as JSON per store in store_settings. Defaults fill any missing field. */

export const POLICY_TEMPLATES: Record<string, { title: string; body: string }> = {
  'policy/returns': { title: 'Return & exchange policy', body: 'You can exchange or return unused items within 7 days of delivery.\n\n• Items must be unworn, unwashed and in original packing with tags.\n• Sale items can be exchanged but not refunded.\n• To start a return, message us on WhatsApp with your order number and photos.\n• Refunds are sent by bank transfer, JazzCash or Easypaisa within 5 working days after we receive the item.\n• Delivery charges are not refunded unless the item was faulty or wrong.' },
  'policy/shipping': { title: 'Shipping policy', body: 'We deliver all over Pakistan.\n\n• Orders are confirmed by phone or WhatsApp before dispatch.\n• Delivery takes 3–5 working days for most cities.\n• Delivery charges are shown at checkout.\n• Cash on Delivery: please keep the exact amount ready.\n• If you are not available, the courier will try again or return the parcel.' },
  'policy/privacy': { title: 'Privacy policy', body: 'We only collect the details needed to deliver your order: name, phone number, address and email (optional).\n\n• We use them to confirm, ship and support your order.\n• We share your address and phone only with our courier.\n• We never sell your data.\n• To remove your data, message us on WhatsApp.' },
  'policy/terms': { title: 'Terms of service', body: 'By placing an order on this store you agree to these terms.\n\n• Prices are in Pakistani Rupees and include taxes where applicable.\n• Colours may look slightly different on screens.\n• We may cancel an order if the item is out of stock or the details cannot be confirmed.\n• Fake or repeated unconfirmed orders may be blocked.' },
};

export const DEFAULTS = {
  general: { name: '', email: '', phone: '', whatsapp: '', address: '', city: 'Lahore', orderPrefix: '#' },
  theme: {
    color: '#0f766e', font: 'Inter', radius: 12, logo: '', announcement: 'Cash on Delivery all over Pakistan',
    heroTitle: 'New collection is here', heroText: 'Delivered to your door. Pay when it arrives.', heroButton: 'Shop now', heroImage: '',
    marquee: ['Cash on Delivery all over Pakistan', 'Free delivery over Rs 3,000', 'Easy exchanges', 'Order on WhatsApp'],
    sections: [
      { key: 'marquee', name: 'Scrolling messages', on: true },
      { key: 'hero', name: 'Hero banner', on: true }, { key: 'categories', name: 'Shop by category', on: true },
      { key: 'bestsellers', name: 'Best sellers', on: true }, { key: 'new', name: 'New arrivals', on: true },
      { key: 'videos', name: 'Social videos', on: true }, { key: 'reviews', name: 'Customer reviews', on: true },
      { key: 'trust', name: 'Why shop with us', on: true },
    ],
  },
  checkout: {
    requireEmail: false, landmark: true, notes: true, minOrder: 0,
    thankYouWhatsapp: true, thankYouText: 'Confirm my order on WhatsApp',
    thankYouMessage: 'Assalam o Alaikum, I just placed order {order} for {total} on {store}. Please confirm it.',
  },
  whatsapp: {
    number: '', floating: true, floatingText: 'Chat with us', productButton: true,
    productMessage: 'Hi, I want to order {product} ({price}). Is it available?',
    confirmTemplate: 'Assalam o Alaikum {name}, thank you for your order {order} from {store} ({total}). Please reply YES to confirm.',
    shippedTemplate: 'Hi {name}, your order {order} from {store} is on its way with {courier}{tracking}. Please keep {total} ready.',
  },
  payments: {
    cod: true, codLimit: 0,
    jazzcash: { on: false, number: '', title: '' },
    easypaisa: { on: false, number: '', title: '' },
    bank: { on: false, bank: '', title: '', iban: '' },
    note: 'Send the payment, then enter the transaction ID (TID) and upload the screenshot. We confirm your order after checking it.',
  },
  delivery: { freeOver: 3000, days: '3–5 working days' },
  notifications: { lowStockAt: 5, newOrderEmail: true, lowStockEmail: true, dailySummary: false },
  social: { instagram: '', facebook: '', tiktok: '', youtube: '', showVideos: true, videosTitle: 'Watch us on social' },
  reviews: { enabled: true, autoApprove: false, onlyBuyers: true, showOnHome: true },
  domain: { custom: '', status: 'none' as 'none' | 'pending' | 'connected', checkedAt: '' },
  contact: {
    heading: 'Contact us', text: 'Questions about an order or a product? Send us a message and we’ll reply soon.',
    showMap: false, mapQuery: '', showWhatsapp: true,
    fields: { email: { show: true, required: true }, phone: { show: true, required: true }, subject: { show: false, required: false } },
  },
  setup: { hidden: false, shared: false },
  ai: { used: 0, month: '' },
};
export type Settings = typeof DEFAULTS;
export type SettingKey = keyof Settings;

function merge<T>(base: T, v: unknown): T {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !base || typeof base !== 'object' || Array.isArray(base)) return (v ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = k in out ? merge(out[k], val) : val;
  return out as T;
}

export async function getSettings<K extends SettingKey>(mid: number, key: K): Promise<Settings[K]> {
  const r = await q<{ v: string }>('SELECT v FROM store_settings WHERE merchant_id = ? AND k = ?', [mid, key]);
  let v: unknown = null;
  try { v = r[0] ? JSON.parse(r[0].v) : null; } catch { v = null; }
  return merge(structuredClone(DEFAULTS[key]), v);
}
export async function getAllSettings(mid: number): Promise<Settings> {
  const rows = await q<{ k: string; v: string }>('SELECT k, v FROM store_settings WHERE merchant_id = ?', [mid]);
  const out = structuredClone(DEFAULTS) as Record<string, unknown>;
  rows.forEach((r) => { if (r.k in out) { try { out[r.k] = merge(out[r.k], JSON.parse(r.v)); } catch { /* keep default */ } } });
  return out as Settings;
}
export async function setSettings<K extends SettingKey>(mid: number, key: K, value: Partial<Settings[K]>) {
  const cur = await getSettings(mid, key);
  const next = merge(cur, value);
  await exec('INSERT INTO store_settings (merchant_id, k, v) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [mid, key, JSON.stringify(next)]);
  return next;
}

/** First visit: policy pages, delivery zones and menus so the store works out of the box. */
export async function ensureStoreDefaults(mid: number, storeSlug: string, ownerEmail: string, ownerPhone: string) {
  const done = await q('SELECT 1 FROM store_settings WHERE merchant_id = ? AND k = ?', [mid, '_init']);
  if (done.length) return;
  const name = storeSlug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  await exec('INSERT IGNORE INTO store_settings (merchant_id, k, v) VALUES (?, ?, ?)', [mid, 'general', JSON.stringify({ ...DEFAULTS.general, name, email: ownerEmail, phone: ownerPhone, whatsapp: ownerPhone })]);
  await exec('INSERT IGNORE INTO store_settings (merchant_id, k, v) VALUES (?, ?, ?)', [mid, 'whatsapp', JSON.stringify({ ...DEFAULTS.whatsapp, number: ownerPhone })]);
  for (const [slug, p] of Object.entries(POLICY_TEMPLATES)) await exec('INSERT IGNORE INTO store_pages (merchant_id, kind, slug, title, body) VALUES (?, ?, ?, ?, ?)', [mid, 'policy', slug, p.title, p.body]);
  await exec('INSERT IGNORE INTO store_pages (merchant_id, kind, slug, title, body) VALUES (?, ?, ?, ?, ?)', [mid, 'page', 'about', 'About us', 'Tell customers who you are, what you sell and why they can trust you.']);
  const z = await q('SELECT 1 FROM delivery_zones WHERE merchant_id = ? LIMIT 1', [mid]);
  if (!z.length) {
    await exec('INSERT INTO delivery_zones (merchant_id, name, cities, fee, days, sort) VALUES (?,?,?,?,?,1),(?,?,?,?,?,2)', [
      mid, 'Major cities', JSON.stringify(['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan']), 200, '2–4 days',
      mid, 'Rest of Pakistan', JSON.stringify(['*']), 250, '3–6 days']);
  }
  const m = await q('SELECT 1 FROM menu_items WHERE merchant_id = ? LIMIT 1', [mid]);
  if (!m.length) {
    await exec(`INSERT INTO menu_items (merchant_id, menu, label, link_type, link_ref, sort) VALUES
      (?, 'header', 'Home', 'home', '', 1), (?, 'header', 'Shop all', 'all', '', 2),
      (?, 'footer', 'About us', 'page', 'about', 1), (?, 'footer', 'Shipping policy', 'page', 'policy/shipping', 2),
      (?, 'footer', 'Return & exchange', 'page', 'policy/returns', 3), (?, 'footer', 'Privacy policy', 'page', 'policy/privacy', 4), (?, 'footer', 'Terms', 'page', 'policy/terms', 5)`,
      [mid, mid, mid, mid, mid, mid, mid]);
  }
  await exec('INSERT IGNORE INTO store_settings (merchant_id, k, v) VALUES (?, ?, ?)', [mid, '_init', '1']);
}

/** Homepage sections with any newer default sections added (for stores saved before they existed). */
export function withAllSections<T extends { sections: { key: string; name: string; on: boolean }[] }>(theme: T): T {
  const secs = [...theme.sections];
  DEFAULTS.theme.sections.forEach((d, i) => { if (!secs.some((x) => x.key === d.key)) secs.splice(Math.min(i, secs.length), 0, { ...d }); });
  return { ...theme, sections: secs };
}
