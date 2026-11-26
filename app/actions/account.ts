'use server';
import { revalidatePath } from 'next/cache';
import { requireStore, sessionId } from '@/lib/auth';
import { exec, one } from '@/lib/db';
import { hashPassword, passwordProblem, verifyPassword } from '@/lib/password';
import { normalizePhone } from '@/lib/format';
import { fail, guard, ok, str, type ActionState } from '@/lib/action';

export async function saveProfileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const name = str(fd, 'name', 100), email = str(fd, 'email', 190).toLowerCase(), phone = normalizePhone(str(fd, 'phone', 20));
    if (!name) return fail('Enter your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Enter a valid email.');
    if (!phone) return fail('Enter a valid Pakistani mobile number.');
    if (email !== s.email && (await one('SELECT id FROM merchants WHERE email = ? AND id <> ?', [email, s.id]))) return fail('Another account already uses this email.');
    await exec('UPDATE merchants SET owner_name = ?, email = ?, phone = ? WHERE id = ?', [name, email, phone, s.id]);
    revalidatePath('/', 'layout');
    return ok(email !== s.email ? 'Saved. Use your new email next time you log in' : 'Profile saved');
  });
}
export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const cur = String(fd.get('current') || ''), next = String(fd.get('next') || ''), again = String(fd.get('again') || '');
    const m = await one<{ password_hash: string | null }>('SELECT password_hash FROM merchants WHERE id = ?', [s.id]);
    if (!(await verifyPassword(cur, m?.password_hash))) return fail('Your current password is wrong.');
    const p = passwordProblem(next); if (p) return fail(p);
    if (next !== again) return fail('New passwords don’t match.');
    await exec('UPDATE merchants SET password_hash = ? WHERE id = ?', [await hashPassword(next), s.id]);
    await exec('DELETE FROM merchant_sessions WHERE merchant_id = ? AND id <> ?', [s.id, await sessionId()]);
    revalidatePath('/account');
    return ok('Password changed. Other devices were signed out');
  });
}
export async function signOutOthersAction(): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const r = await exec('DELETE FROM merchant_sessions WHERE merchant_id = ? AND id <> ?', [s.id, await sessionId()]);
    revalidatePath('/account');
    return ok(`Signed out of ${r.affectedRows} other device${r.affectedRows === 1 ? '' : 's'}`);
  });
}
