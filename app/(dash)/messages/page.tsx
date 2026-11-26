import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtTime, prettyPhone, waLink } from '@/lib/format';
import { Badge, Empty, PageHead } from '@/components/ui';
import { ActionButton } from '@/components/client';
import Icon from '@/components/Icon';
import { messageOpAction } from '@/app/actions/store';

export const metadata = { title: 'Messages' };

export default async function Messages() {
  const s = await requireStore();
  const list = await q<{ id: number; name: string; email: string; phone: string; subject: string; message: string; is_read: number; created_at: Date }>('SELECT * FROM contact_messages WHERE merchant_id = ? ORDER BY created_at DESC LIMIT 200', [s.id]);
  const unread = list.filter((m) => !m.is_read).length;
  return (
    <>
      <PageHead title="Messages" sub={<>Sent from your store’s contact page. Change the form in <Link href="/settings/contact">Settings → Contact page</Link>.</>}
        actions={unread ? <ActionButton action={messageOpAction} fields={{ id: 0, op: 'allread' }} className="btn btn-secondary">Mark all as read</ActionButton> : null} />
      <section className="card">
        {list.length ? list.map((m) => (
          <div key={m.id} className="review" style={m.is_read ? undefined : { background: 'var(--brand-wash)' }}>
            <div className="row between"><div className="row"><b>{m.name}</b>{!m.is_read ? <Badge s="pending">New</Badge> : null}{m.subject ? <span className="muted">· {m.subject}</span> : null}</div><span className="faint small">{fmtTime(m.created_at)}</span></div>
            <p style={{ whiteSpace: 'pre-line' }}>{m.message}</p>
            <div className="row small muted">{m.phone ? <span>{prettyPhone(m.phone)}</span> : null}{m.email ? <span>{m.email}</span> : null}</div>
            <div className="row">
              {m.phone ? <a className="btn btn-wa btn-sm" target="_blank" rel="noopener" href={waLink(m.phone, 'Hi ' + m.name.split(' ')[0] + ', thanks for your message to ' + s.name + '.')}><Icon name="wa" size={14} />Reply on WhatsApp</a> : null}
              {m.email ? <a className="btn btn-secondary btn-sm" href={'mailto:' + m.email + '?subject=' + encodeURIComponent('Re: ' + (m.subject || 'your message to ' + s.name))}>Reply by email</a> : null}
              <ActionButton action={messageOpAction} fields={{ id: m.id, op: 'read' }} className="btn btn-ghost btn-sm">{m.is_read ? 'Mark unread' : 'Mark read'}</ActionButton>
              <ActionButton action={messageOpAction} fields={{ id: m.id, op: 'delete' }} className="btn btn-ghost btn-sm" confirm="Delete this message?">Delete</ActionButton>
            </div>
          </div>)) : <Empty icon="ai" title="No messages yet" text="Messages from your contact page show up here." />}
      </section>
    </>
  );
}
