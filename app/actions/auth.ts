'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { exec, one } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { clientIp, createSession, endSession } from '@/lib/auth';

export type LoginState = { error?: string; email?: string; at?: number } | null;

export async function loginAction(_: LoginState, fd: FormData): Promise<LoginState> {
  const email = String(fd.get('email') || '').trim().toLowerCase().slice(0, 190);
  const password = String(fd.get('password') || '');
  const back = (error: string): LoginState => ({ error, email, at: Date.now() });
  if (!email || !password) return back('Enter your email and password.');
  try {
    const ip = clientIp(await headers());
    const tries = await one<{ n: number }>("SELECT COUNT(*) AS n FROM login_attempts WHERE success = 0 AND (email = ? OR ip = ?) AND created_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE)", ['m:' + email, ip]);
    if (Number(tries?.n) >= 10) return back('Too many attempts. Wait 15 minutes and try again.');
    const m = await one<{ id: number; password_hash: string | null }>('SELECT id, password_hash FROM merchants WHERE email = ?', [email]);
    const good = !!m && (await verifyPassword(password, m.password_hash));
    await exec('INSERT INTO login_attempts (email, ip, success) VALUES (?, ?, ?)', ['m:' + email, ip, good ? 1 : 0]);
    if (!good || !m) return back('Wrong email or password.');
    await createSession(m.id);
  } catch (e) {
    console.error(e);
    return back('We can’t sign you in right now. Please try again in a few minutes.');
  }
  redirect('/');
}

export async function logoutAction() {
  await endSession();
  redirect('/login');
}
