import 'server-only';
import { cookies } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { exec } from './db';

/* Small helpers shared by every server action. */
export type ActionState = { ok?: string; error?: string; at?: number; data?: Record<string, unknown> } | null;

export const ok = (msg: string, data?: Record<string, unknown>): ActionState => ({ ok: msg, at: Date.now(), data });
export const fail = (msg: string): ActionState => ({ error: msg, at: Date.now() });
export class UserError extends Error {}

/** Wrap an action: UserError messages are shown to the merchant, other errors are logged. */
export async function guard(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return fail(e.message);
    console.error(e);
    return fail('Something went wrong. Please try again.');
  }
}

/** Toast shown on the next page (after a redirect). */
export async function flash(msg: string) {
  (await cookies()).set('vflash', encodeURIComponent(msg), { path: '/', maxAge: 30, sameSite: 'lax' });
}

export const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? '').trim().slice(0, max);
export const int = (fd: FormData, k: string, min = 0, max = 100_000_000) => {
  const n = Math.round(Number(String(fd.get(k) ?? '').replace(/,/g, '')));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};
export const bool = (fd: FormData, k: string) => { const v = fd.get(k); return v === 'on' || v === '1' || v === 'true'; };
export const ids = (fd: FormData, k = 'ids') => fd.getAll(k).flatMap((v) => String(v).split(',')).map(Number).filter((n) => Number.isInteger(n) && n > 0);
export function json<T>(fd: FormData, k: string, fallback: T): T {
  try { return JSON.parse(String(fd.get(k) ?? '')) as T; } catch { return fallback; }
}

export async function activity(mid: number, text: string) {
  try { await exec('INSERT INTO store_activity (merchant_id, text) VALUES (?, ?)', [mid, text.slice(0, 300)]); } catch { /* not critical */ }
}
