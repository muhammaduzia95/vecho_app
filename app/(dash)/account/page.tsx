import Link from 'next/link';
import { requireStore, sessionId } from '@/lib/auth';
import { q } from '@/lib/db';
import { rel } from '@/lib/format';
import { Badge, PageHead } from '@/components/ui';
import { ActionButton, ActionForm, Submit } from '@/components/client';
import Icon from '@/components/Icon';
import { changePasswordAction, saveProfileAction, signOutOthersAction } from '@/app/actions/account';

export const metadata = { title: 'Your account' };

const device = (ua: string | null) => { const u = ua || ''; const os = /android/i.test(u) ? 'Android' : /iphone|ipad/i.test(u) ? 'iPhone' : /windows/i.test(u) ? 'Windows' : /mac os/i.test(u) ? 'Mac' : /linux/i.test(u) ? 'Linux' : 'Device'; const b = /edg\//i.test(u) ? 'Edge' : /chrome/i.test(u) ? 'Chrome' : /firefox/i.test(u) ? 'Firefox' : /safari/i.test(u) ? 'Safari' : 'Browser'; return os + ' · ' + b; };

export default async function Account() {
  const s = await requireStore();
  const sid = await sessionId();
  const sess = await q<{ id: string; created_at: Date; ip: string | null; user_agent: string | null }>('SELECT id, created_at, ip, user_agent FROM merchant_sessions WHERE merchant_id = ? AND expires_at > UTC_TIMESTAMP() ORDER BY created_at DESC LIMIT 20', [s.id]);
  return (
    <>
      <PageHead title="Your account" sub={<>Your Vecho login. Store details are in <Link href="/settings/general">Settings</Link>.</>} />
      <ActionForm action={saveProfileAction} className="card"><div className="card-head"><h2>Profile</h2></div>
        <div className="card-body form-grid">
          <div className="field"><label htmlFor="a1">Name</label><input id="a1" name="name" defaultValue={s.owner} required /></div>
          <div className="field"><label htmlFor="a2">Email</label><input id="a2" name="email" type="email" defaultValue={s.email} required /><span className="help">You log in with this</span></div>
          <div className="field"><label htmlFor="a3">Mobile</label><input id="a3" name="phone" defaultValue={s.phone} inputMode="tel" required /></div>
        </div><div className="card-foot"><Submit>Save</Submit></div></ActionForm>
      <ActionForm action={changePasswordAction} className="card" resetOnOk><div className="card-head"><h2>Password</h2></div>
        <div className="card-body form-grid">
          <div className="field full"><label htmlFor="p0">Current password</label><input id="p0" name="current" type="password" autoComplete="current-password" required /></div>
          <div className="field"><label htmlFor="p1">New password</label><input id="p1" name="next" type="password" autoComplete="new-password" minLength={12} required /><span className="help">At least 12 characters, with letters and numbers or symbols</span></div>
          <div className="field"><label htmlFor="p2">Confirm new password</label><input id="p2" name="again" type="password" autoComplete="new-password" required /></div>
        </div><div className="card-foot"><Submit className="btn btn-secondary">Change password</Submit></div></ActionForm>
      <div className="card"><div className="card-head"><h2>Signed in on</h2>{sess.length > 1 ? <ActionButton action={signOutOthersAction} fields={{}} className="btn btn-danger btn-sm" confirm="Sign out of all other devices?"><Icon name="logout" size={14} />Sign out everywhere else</ActionButton> : null}</div>
        <ul className="list">{sess.map((x) => <li key={x.id}><div className="who"><b>{device(x.user_agent)}</b><span>Signed in {rel(x.created_at)}{x.ip ? ' · ' + x.ip : ''}</span></div>{x.id === sid ? <Badge s="active">This device</Badge> : null}</li>)}</ul></div>
    </>
  );
}
