import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { exec, one } from './db';
import { ensureStoreDefaults, getSettings } from './settings';

/* Merchant sign-in. Same merchants + merchant_sessions tables and cookie name as vecho.pk,
   so with COOKIE_DOMAIN=.vecho.pk on both apps one login works on both. */

const COOKIE = 'vecho_m';
const SESSION_DAYS = 30;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax' as const, path: '/', secure: process.env.NODE_ENV === 'production', ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}) });

export type Store = {
  id: number; owner: string; email: string; phone: string; slug: string; customDomain: string | null;
  plan: string; planName: string; cycle: 'monthly' | 'yearly'; status: 'pending' | 'active' | 'suspended' | 'rejected';
  expiresAt: Date | null; daysLeft: number | null; staffLimit: number; aiUsage: string; name: string; url: string;
};

export async function createSession(merchantId: number) {
  const token = randomBytes(32).toString('base64url');
  const h = await headers();
  await exec('INSERT INTO merchant_sessions (id, merchant_id, expires_at, ip, user_agent) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? DAY), ?, ?)',
    [sha256(token), merchantId, SESSION_DAYS, clientIp(h), (h.get('user-agent') || '').slice(0, 255)]);
  (await cookies()).set(COOKIE, token, { ...cookieOpts(), maxAge: SESSION_DAYS * 86400 });
}
export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) { try { await exec('DELETE FROM merchant_sessions WHERE id = ?', [sha256(t)]); } catch { /* ignore */ } }
  jar.set(COOKIE, '', { ...cookieOpts(), maxAge: 0 });
}
export async function sessionId() {
  const t = (await cookies()).get(COOKIE)?.value;
  return t ? sha256(t) : null;
}
export const clientIp = (h: Headers) => (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || '';

type Row = { id: number; owner_name: string; email: string; phone: string; store_slug: string; custom_domain: string | null; plan_id: string; plan_name: string | null; cycle: 'monthly' | 'yearly'; status: Store['status']; expires_at: Date | null; staff_accounts: number | null; ai_usage: string | null };

/** The signed-in store (cached per request), or null. */
export const currentStore = cache(async (): Promise<Store | null> => {
  const sid = await sessionId();
  if (!sid) return null;
  const r = await one<Row>(
    `SELECT m.id, m.owner_name, m.email, m.phone, m.store_slug, m.custom_domain, m.plan_id, p.name AS plan_name, m.cycle, m.status, m.expires_at, p.staff_accounts, p.ai_usage
       FROM merchant_sessions s JOIN merchants m ON m.id = s.merchant_id LEFT JOIN plans p ON p.id = m.plan_id
      WHERE s.id = ? AND s.expires_at > UTC_TIMESTAMP()`, [sid]);
  if (!r) return null;
  await ensureStoreDefaults(r.id, r.store_slug, r.email, r.phone);
  const g = await getSettings(r.id, 'general');
  const base = process.env.STORE_BASE_DOMAIN || 'vecho.pk';
  return {
    id: r.id, owner: r.owner_name, email: r.email, phone: r.phone, slug: r.store_slug, customDomain: r.custom_domain,
    plan: r.plan_id, planName: r.plan_name || r.plan_id, cycle: r.cycle, status: r.status, expiresAt: r.expires_at,
    daysLeft: r.expires_at ? Math.ceil((new Date(r.expires_at).getTime() - Date.now()) / 86400000) : null,
    staffLimit: Number(r.staff_accounts || 1), aiUsage: r.ai_usage || 'None',
    name: g.name || r.store_slug, url: 'https://' + (r.custom_domain || r.store_slug + '.' + base),
  };
});

/** Use at the top of every dashboard page and server action. */
export async function requireStore(): Promise<Store> {
  const s = await currentStore();
  if (!s) redirect('/login');
  if (s.status !== 'active') redirect('/inactive');
  return s;
}
