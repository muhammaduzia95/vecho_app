'use client';
import { createContext, useActionState, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import Icon from './Icon';

export type ActionState = { ok?: string; error?: string; at?: number; data?: Record<string, unknown> } | null;
type Action = (s: ActionState, fd: FormData) => Promise<ActionState>;

/* ---------- Toasts ---------- */
export function toast(msg: string, kind: 'ok' | 'err' = 'ok') {
  window.dispatchEvent(new CustomEvent('vecho:toast', { detail: { msg, kind } }));
}
export function Toaster() {
  const [list, setList] = useState<{ id: number; msg: string; kind: string }[]>([]);
  const path = usePathname();
  useEffect(() => {
    const on = (e: Event) => {
      const { msg, kind } = (e as CustomEvent).detail; const id = Date.now() + Math.random();
      setList((l) => [...l.slice(-3), { id, msg, kind }]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), kind === 'err' ? 6000 : 3500);
    };
    window.addEventListener('vecho:toast', on);
    return () => window.removeEventListener('vecho:toast', on);
  }, []);
  useEffect(() => {
    const m = document.cookie.match(/(?:^|; )vflash=([^;]*)/);
    if (m) { document.cookie = 'vflash=; Max-Age=0; path=/'; toast(decodeURIComponent(decodeURIComponent(m[1]))); }
  }, [path]);
  return <div className="toasts" role="status" aria-live="polite">{list.map((t) => <div key={t.id} className={'toast' + (t.kind === 'err' ? ' err' : '')}><Icon name={t.kind === 'err' ? 'x' : 'check'} size={16} /><span>{t.msg}</span></div>)}</div>;
}

/* ---------- Forms ---------- */
const PendingCtx = createContext(false);
/** Form that runs a server action, shows the result as a toast and keeps what was typed. */
export function ActionForm({ action, children, className, confirm, resetOnOk, onOk, onSubmit, id, style }: {
  action: Action; children: ReactNode; className?: string; confirm?: string; resetOnOk?: boolean; onOk?: (s: ActionState) => void; onSubmit?: (form: HTMLFormElement) => void; id?: string; style?: React.CSSProperties;
}) {
  // Toast as soon as the server answers, so it still shows if this form disappears (e.g. "Confirm order").
  const wrapped = useCallback(async (prev: ActionState, fd: FormData) => {
    const r = await action(prev, fd);
    if (r?.error) toast(r.error, 'err'); else if (r?.ok) toast(r.ok);
    return r;
  }, [action]);
  const [state, run, pending] = useActionState(wrapped, null);
  const [, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state) return;
    if (state.ok) { if (resetOnOk) ref.current?.reset(); onOk?.(state); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at]);
  return (
    <PendingCtx.Provider value={pending}>
      <form ref={ref} id={id} className={className} style={style} noValidate={false} onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        onSubmit?.(e.currentTarget);
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null);
        start(() => run(fd));
      }}>{children}</form>
    </PendingCtx.Provider>
  );
}
export function Submit({ children, className = 'btn btn-primary', name, value, disabled, form, label }: { children: ReactNode; className?: string; name?: string; value?: string; disabled?: boolean; form?: string; label?: string }) {
  const pending = useContext(PendingCtx);
  return <button type="submit" className={className} name={name} value={value} form={form} disabled={pending || disabled} aria-busy={pending} aria-label={label}>{pending ? <span className="spinner" aria-hidden="true" /> : null}{children}</button>;
}
/** One button that runs an action with hidden fields, optionally after a confirm. */
export function ActionButton({ action, fields, children, className = 'btn btn-secondary btn-sm', confirm, label }: { action: Action; fields: Record<string, string | number>; children: ReactNode; className?: string; confirm?: string; label?: string }) {
  return (
    <ActionForm action={action} confirm={confirm} style={{ display: 'inline' }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Submit className={className} label={label}>{children}</Submit>
    </ActionForm>
  );
}

/* ---------- Modal ---------- */
export function Modal({ title, open, onClose, children, wide }: { title: string; open: boolean; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const last = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', k);
    setTimeout(() => (box.current?.querySelector('input:not([type=hidden]),select,textarea,button') as HTMLElement | null)?.focus(), 0);
    return () => { document.removeEventListener('keydown', k); last?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={20} /></button></div>
        {children}
      </div>
    </div>, document.body);
}
/** Button that opens a modal with a form; the modal closes when the action succeeds. */
export function FormModal({ button, buttonClass = 'btn btn-primary', title, action, children, submit = 'Save', wide, resetOnOk = true, buttonLabel }: {
  button: ReactNode; buttonClass?: string; title: string; action: Action; children: ReactNode; submit?: string; wide?: boolean; resetOnOk?: boolean; buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)} aria-label={buttonLabel}>{button}</button>
      <Modal title={title} open={open} onClose={() => setOpen(false)} wide={wide}>
        <ActionForm action={action} resetOnOk={resetOnOk} onOk={() => setOpen(false)}>
          <div className="modal-body">{children}</div>
          <div className="modal-foot"><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button><Submit>{submit}</Submit></div>
        </ActionForm>
      </Modal>
    </>
  );
}

/* ---------- Small helpers ---------- */
export function CopyButton({ text, label = 'Copy', className = 'btn btn-secondary btn-sm' }: { text: string; label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => { navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast('Could not copy', 'err')); }}><Icon name="copy" size={14} />{label}</button>;
}
/** Submits its form when changed (filters). */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

/** Table row that opens a page when clicked (links and buttons inside still work). */
export function RowLink({ href, children, className = 'clickable' }: { href: string; children: ReactNode; className?: string }) {
  const r = useRouter();
  return <tr className={className} onClick={(e) => { if ((e.target as HTMLElement).closest('a,button,input,select,label,textarea')) return; r.push(href); }}>{children}</tr>;
}
