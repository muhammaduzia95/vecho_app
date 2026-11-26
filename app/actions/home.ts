'use server';
import { revalidatePath } from 'next/cache';
import { requireStore } from '@/lib/auth';
import { setSettings } from '@/lib/settings';
import { guard, ok, type ActionState } from '@/lib/action';

export async function hideSetupAction(): Promise<ActionState> {
  return guard(async () => { const s = await requireStore(); await setSettings(s.id, 'setup', { hidden: true }); revalidatePath('/'); return ok('Setup guide hidden'); });
}
export async function markSharedAction(): Promise<ActionState> {
  return guard(async () => { const s = await requireStore(); await setSettings(s.id, 'setup', { shared: true }); revalidatePath('/'); return ok('Marked as done'); });
}
