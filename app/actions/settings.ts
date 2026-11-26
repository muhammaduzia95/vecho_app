'use server';
import { revalidatePath } from 'next/cache';
import { promises as dns } from 'node:dns';
import { requireStore } from '@/lib/auth';
import { exec, one, tx } from '@/lib/db';
import { getSettings, POLICY_TEMPLATES, setSettings } from '@/lib/settings';
import { sniff } from '@/lib/storage';
import { vercelAddDomain, vercelRemoveDomain } from '@/lib/vercel';
import { normalizePhone } from '@/lib/format';
import { activity, bool, fail, guard, int, ok, str, type ActionState } from '@/lib/action';
import type { ResultSetHeader } from 'mysql2/promise';

const done = (path: string, msg: string) => { revalidatePath(path); revalidatePath('/', 'layout'); return ok(msg); };
const emailOk = (e: string) => !e || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

export async function saveGeneralAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const name = str(fd, 'name', 60), email = str(fd, 'email', 190), phone = str(fd, 'phone', 20);
    if (!name) return fail('Store name is required.');
    if (!emailOk(email)) return fail('Enter a valid contact email.');
    if (phone && !normalizePhone(phone)) return fail('Enter a valid Pakistani mobile number.');
    await setSettings(s.id, 'general', { name, email, phone: normalizePhone(phone) || '', address: str(fd, 'address', 300), city: str(fd, 'city', 60), orderPrefix: str(fd, 'orderPrefix', 6) || '#' });
    return done('/settings/general', 'Store details saved');
  });
}

export async function saveWhatsappAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const raw = str(fd, 'number', 20), number = normalizePhone(raw);
    if (raw && !number) return fail('Enter a valid WhatsApp number, e.g. 0300 1234567.');
    const t = (k: string, max = 600) => str(fd, k, max);
    if (!t('confirmTemplate') || !t('shippedTemplate')) return fail('Message templates can’t be empty.');
    await setSettings(s.id, 'whatsapp', { number, floating: bool(fd, 'floating'), floatingText: t('floatingText', 40) || 'Chat with us', productButton: bool(fd, 'productButton'), productMessage: t('productMessage'), confirmTemplate: t('confirmTemplate'), shippedTemplate: t('shippedTemplate') });
    const g = await getSettings(s.id, 'general');
    if (!g.whatsapp && number) await setSettings(s.id, 'general', { whatsapp: number });
    return done('/settings/whatsapp', 'WhatsApp settings saved');
  });
}

export async function savePaymentsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const wallet = (k: 'jazzcash' | 'easypaisa') => {
      const on = bool(fd, k + '_on'), raw = str(fd, k + '_number', 20), number = normalizePhone(raw), title = str(fd, k + '_title', 80);
      if (on && (!number || !title)) throw new Error(k);
      return { on, number: number || raw, title };
    };
    let jazzcash, easypaisa;
    try { jazzcash = wallet('jazzcash'); easypaisa = wallet('easypaisa'); }
    catch (e) { return fail(`Enter the ${(e as Error).message === 'jazzcash' ? 'JazzCash' : 'Easypaisa'} account number (03XX XXXXXXX) and account title, or turn it off.`); }
    const bank = { on: bool(fd, 'bank_on'), bank: str(fd, 'bank_bank', 80), title: str(fd, 'bank_title', 80), iban: str(fd, 'bank_iban', 40).toUpperCase().replace(/\s/g, '') };
    if (bank.on && (!bank.bank || !bank.title || !bank.iban)) return fail('Enter bank name, account title and account number/IBAN, or turn bank transfer off.');
    if (bank.iban && /^PK/.test(bank.iban) && !/^PK\d{2}[A-Z]{4}\d{16}$/.test(bank.iban)) return fail('That IBAN doesn’t look right. Pakistani IBANs are 24 characters, e.g. PK36SCBL0000001123456702.');
    const cod = bool(fd, 'cod');
    if (!cod && !jazzcash.on && !easypaisa.on && !bank.on) return fail('Keep at least one payment method on.');
    await setSettings(s.id, 'payments', { cod, codLimit: int(fd, 'codLimit', 0, 10_000_000), jazzcash, easypaisa, bank, note: str(fd, 'note', 400) });
    return done('/settings/payments', 'Payment settings saved');
  });
}

export async function saveCheckoutAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const msg = str(fd, 'thankYouMessage', 500);
    if (bool(fd, 'thankYouWhatsapp')) {
      if (!msg) return fail('Write the WhatsApp message customers send after checkout.');
      const wa = await getSettings(s.id, 'whatsapp');
      if (!wa.number) return fail('Add your WhatsApp number in Settings → WhatsApp first.');
    }
    await setSettings(s.id, 'checkout', { requireEmail: bool(fd, 'requireEmail'), landmark: bool(fd, 'landmark'), notes: bool(fd, 'notes'), minOrder: int(fd, 'minOrder', 0, 10_000_000), thankYouWhatsapp: bool(fd, 'thankYouWhatsapp'), thankYouText: str(fd, 'thankYouText', 40) || 'Confirm my order on WhatsApp', thankYouMessage: msg });
    return done('/settings/checkout', 'Checkout settings saved');
  });
}

export async function saveDeliveryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    await setSettings(s.id, 'delivery', { freeOver: int(fd, 'freeOver', 0, 10_000_000), days: str(fd, 'days', 40) });
    return done('/settings/delivery', 'Delivery settings saved');
  });
}
export async function saveZoneAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), name = str(fd, 'name', 80), rest = bool(fd, 'rest');
    const cities = rest ? ['*'] : [...new Set(str(fd, 'cities', 2000).split(',').map((c) => c.trim()).filter(Boolean))].slice(0, 200);
    if (!name || !cities.length) return fail('Enter a zone name and at least one city.');
    const vals = [name, JSON.stringify(cities), int(fd, 'fee', 0, 100000), str(fd, 'days', 40)];
    if (id) await exec('UPDATE delivery_zones SET name = ?, cities = ?, fee = ?, days = ? WHERE id = ? AND merchant_id = ?', [...vals, id, s.id]);
    else await exec('INSERT INTO delivery_zones (name, cities, fee, days, merchant_id, sort) VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(z.sort),0) + 1 FROM delivery_zones z WHERE z.merchant_id = ?))', [...vals, s.id, s.id]);
    return done('/settings/delivery', 'Zone saved');
  });
}
export async function deleteZoneAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const n = await one<{ n: number }>('SELECT COUNT(*) AS n FROM delivery_zones WHERE merchant_id = ?', [s.id]);
    if (Number(n?.n) <= 1) return fail('Keep at least one delivery zone.');
    await exec('DELETE FROM delivery_zones WHERE id = ? AND merchant_id = ?', [int(fd, 'id'), s.id]);
    return done('/settings/delivery', 'Zone deleted');
  });
}

export async function savePolicyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const slug = str(fd, 'slug', 40);
    if (!POLICY_TEMPLATES[slug]) return fail('Unknown policy.');
    const title = str(fd, 'title', 120), body = str(fd, 'body', 30000);
    if (!title) return fail('Enter a title.');
    if (str(fd, 'reset') === '1') {
      await exec('UPDATE store_pages SET title = ?, body = ? WHERE merchant_id = ? AND slug = ?', [POLICY_TEMPLATES[slug].title, POLICY_TEMPLATES[slug].body, s.id, slug]);
      return done('/settings/policies', 'Policy reset to the Vecho template');
    }
    await exec(`INSERT INTO store_pages (merchant_id, kind, slug, title, body, visible) VALUES (?, 'policy', ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE title = VALUES(title), body = VALUES(body), visible = VALUES(visible)`, [s.id, slug, title, body, bool(fd, 'visible') ? 1 : 0]);
    await activity(s.id, 'Updated ' + title);
    return done('/settings/policies', title + ' saved');
  });
}

export async function saveNotificationsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    await setSettings(s.id, 'notifications', { lowStockAt: int(fd, 'lowStockAt', 0, 10000), newOrderEmail: bool(fd, 'newOrderEmail'), lowStockEmail: bool(fd, 'lowStockEmail'), dailySummary: bool(fd, 'dailySummary') });
    return done('/settings/notifications', 'Notification settings saved');
  });
}

/* ---------- Custom domain ---------- */
const domainRe = /^(?=.{4,190}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
export async function connectDomainAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    if (s.plan === 'launch') return fail('Custom domains are on the Grow and Scale plans.');
    const d = str(fd, 'domain', 190).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
    const base = process.env.STORE_BASE_DOMAIN || 'vecho.pk';
    if (!domainRe.test(d) || d === base || d.endsWith('.' + base)) return fail('Enter a domain like yourstore.pk');
    if (await one('SELECT id FROM merchants WHERE custom_domain = ? AND id <> ?', [d, s.id])) return fail('This domain is already connected to another store.');
    const v = await vercelAddDomain(d).catch(() => ({ ok: false, message: 'Couldn’t register the domain. Please try again.' }));
    if (!v.ok) return fail('message' in v && v.message ? v.message : 'Couldn’t register the domain. Please try again.');
    await setSettings(s.id, 'domain', { custom: d, status: 'pending', checkedAt: '' });
    return done('/settings/domains', 'Now add the DNS records below');
  });
}
export async function checkDomainAction(): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const dm = await getSettings(s.id, 'domain');
    if (!dm.custom) return fail('Add a domain first.');
    const ip = process.env.STORE_IP || '76.76.21.21', target = (process.env.STORE_CNAME_TARGET || 'cname.vercel-dns.com').toLowerCase();
    const a = await dns.resolve4(dm.custom).catch(() => [] as string[]);
    const cn = await dns.resolveCname('www.' + dm.custom).catch(() => [] as string[]);
    const okRoot = !!ip && a.includes(ip), okWww = cn.some((x) => x.toLowerCase().replace(/\.$/, '') === target);
    await setSettings(s.id, 'domain', { checkedAt: new Date().toISOString() });
    if (!okRoot && !okWww) return fail('DNS records not found yet. Changes can take up to 24 hours. Check again later.');
    await tx(async (c) => {
      await c.query('UPDATE merchants SET custom_domain = ? WHERE id = ?', [dm.custom, s.id]);
      await c.query("INSERT INTO store_settings (merchant_id, k, v) VALUES (?, 'domain', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [s.id, JSON.stringify({ ...dm, status: 'connected', checkedAt: new Date().toISOString() })]);
    });
    await activity(s.id, 'Connected domain ' + dm.custom);
    return done('/settings/domains', dm.custom + ' is connected');
  });
}
export async function removeDomainAction(): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const cur = await getSettings(s.id, 'domain');
    await vercelRemoveDomain(cur.custom).catch(() => null);
    await exec('UPDATE merchants SET custom_domain = NULL WHERE id = ?', [s.id]);
    await setSettings(s.id, 'domain', { custom: '', status: 'none', checkedAt: '' });
    return done('/settings/domains', 'Domain removed. Your store is back on ' + s.slug + '.' + (process.env.STORE_BASE_DOMAIN || 'vecho.pk'));
  });
}

/* ---------- Plan & billing: same payments table the admin reviews ---------- */
export async function renewPlanAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const planId = str(fd, 'plan', 40), cycle = str(fd, 'cycle') === 'yearly' ? 'yearly' : 'monthly';
    const plan = await one<{ id: string; monthly: number; yearly: number }>('SELECT id, monthly, yearly FROM plans WHERE id = ? AND active = 1', [planId]);
    if (!plan) return fail('Choose a plan.');
    if (await one("SELECT id FROM payments WHERE merchant_id = ? AND status = 'pending'", [s.id])) return fail('You already have a payment being checked. We’ll update you soon.');
    const method = str(fd, 'method', 30), tid = str(fd, 'tid', 80), date = str(fd, 'date', 10);
    if (!['Bank transfer', 'JazzCash', 'Easypaisa'].includes(method)) return fail('Choose how you paid.');
    if (tid.length < 4) return fail('Enter the transaction ID (TID).');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('Enter the payment date.');
    const f = fd.get('proof');
    if (!(f instanceof File) || !f.size) return fail('Upload the payment screenshot.');
    if (f.size > 5 * 1024 * 1024) return fail('Screenshot is over 5 MB.');
    const buf = Buffer.from(await f.arrayBuffer()), t = sniff(buf, true);
    if (!t) return fail('Use a JPG, PNG, WebP or PDF file.');
    await tx(async (c) => {
      const [r] = await c.query<ResultSetHeader>('INSERT INTO payments (merchant_id, plan_id, cycle, amount, method, tid, payment_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [s.id, plan.id, cycle, cycle === 'yearly' ? plan.yearly : plan.monthly, method, tid, date, 'pending']);
      await c.query('INSERT INTO payment_proofs (payment_id, mime, data) VALUES (?, ?, ?)', [r.insertId, t.mime, buf]);
    });
    await activity(s.id, 'Submitted plan payment');
    return done('/settings/billing', 'Payment sent. We’ll confirm it within a few hours');
  });
}


export async function saveContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const f = (k: string) => ({ show: bool(fd, k + '_show') || bool(fd, k + '_req'), required: bool(fd, k + '_req') });
    const showMap = bool(fd, 'showMap'), mapQuery = str(fd, 'mapQuery', 200);
    if (showMap && !mapQuery) return fail('Enter your shop address or area for the map, or turn the map off.');
    await setSettings(s.id, 'contact', { heading: str(fd, 'heading', 80) || 'Contact us', text: str(fd, 'text', 600), showMap, mapQuery, showWhatsapp: bool(fd, 'showWhatsapp'), fields: { email: f('email'), phone: f('phone'), subject: f('subject') } });
    return done('/settings/contact', 'Contact page saved');
  });
}
