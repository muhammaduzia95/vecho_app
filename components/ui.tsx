import Link from 'next/link';
import type { ReactNode } from 'react';
import Icon from './Icon';
import { ORDER_LABEL } from '@/lib/format';

export function Badge({ s, children }: { s: string; children?: ReactNode }) {
  return <span className={'badge b-' + s}>{children ?? (ORDER_LABEL[s] || s.charAt(0).toUpperCase() + s.slice(1))}</span>;
}
export const Soon = ({ children = 'Coming soon' }: { children?: ReactNode }) => <span className="soon">{children}</span>;

export function PageHead({ title, sub, back, actions }: { title: ReactNode; sub?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode }) {
  return (
    <div>
      {back ? <Link className="back" href={back.href}>← {back.label}</Link> : null}
      <div className="page-head"><div><h1>{title}</h1>{sub ? <p>{sub}</p> : null}</div>{actions ? <div className="actions">{actions}</div> : null}</div>
    </div>
  );
}
export function Empty({ icon, title, text, action }: { icon: string; title: string; text?: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="ic"><Icon name={icon} size={26} /></div><b>{title}</b>{text ? <span className="muted small">{text}</span> : null}{action}</div>;
}
/** Product picture: first photo, or a tile with the first letter. */
export function Thumb({ url, name, size = 40 }: { url?: string | null; name: string; size?: number }) {
  if (url) return <img className="img-thumb" src={url} alt="" width={size} height={size} style={{ width: size, height: size }} loading="lazy" />;
  return <span className="thumb" style={{ width: size, height: size, background: 'var(--brand-tint)', color: 'var(--brand-hover)', fontWeight: 700 }}>{(name || '?').charAt(0).toUpperCase()}</span>;
}
export function Stars({ n }: { n: number }) {
  return <span className="stars" aria-label={n + ' out of 5 stars'}>{'★★★★★'.slice(0, n)}<span className="off">{'★★★★★'.slice(0, 5 - n)}</span></span>;
}
export function Tabs({ items, current, base, param = 'tab', extra = '' }: { items: [string, string, number?][]; current: string; base: string; param?: string; extra?: string }) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([k, l, n]) => <Link key={k} role="tab" aria-selected={k === current} href={base + (k === 'all' ? (extra ? '?' + extra : '') : `?${param}=${k}` + (extra ? '&' + extra : ''))}>{l}{n != null ? <span className="n" style={{ marginLeft: 6 }}>{n}</span> : null}</Link>)}
    </div>
  );
}

/** Line chart as plain SVG (server rendered). Hover titles show the value. */
export function LineChart({ rows, label, fmt }: { rows: { l: string; v: number; full?: string }[]; label: string; fmt: (v: number) => string }) {
  const W = 640, H = 220, pl = 48, pb = 26, pt = 12, iw = W - pl, ih = H - pb - pt;
  const max = Math.max(1, ...rows.map((r) => r.v));
  const p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p;
  const top = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  const x = (i: number) => pl + (rows.length === 1 ? iw / 2 : (i * iw) / (rows.length - 1));
  const y = (v: number) => pt + ih - (v / top) * ih;
  const pts = rows.map((r, i) => x(i) + ',' + y(r.v)).join(' ');
  const every = Math.ceil(rows.length / 7);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <defs><linearGradient id="gArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0f766e" stopOpacity=".18" /><stop offset="1" stopColor="#0f766e" stopOpacity="0" /></linearGradient></defs>
        <g className="grid">{[0, 1, 2, 3, 4].map((t) => <line key={t} x1={pl} x2={W} y1={y((top * t) / 4)} y2={y((top * t) / 4)} />)}</g>
        <g className="axis">
          {[0, 1, 2, 3, 4].map((t) => { const v = (top * t) / 4; return <text key={t} x={pl - 8} y={y(v) + 4} textAnchor="end">{v >= 1000 ? v / 1000 + 'k' : v}</text>; })}
          {rows.map((r, i) => (i % every === 0 || i === rows.length - 1 ? <text key={i} x={x(i)} y={H - 6} textAnchor="middle">{r.l}</text> : null))}
        </g>
        <polygon className="area" points={`${pl},${pt + ih} ${pts} ${x(rows.length - 1)},${pt + ih}`} />
        <polyline className="line" points={pts} />
        {rows.map((r, i) => <rect key={i} className="hit" x={x(i) - iw / rows.length / 2} y={pt} width={iw / rows.length} height={ih}><title>{(r.full || r.l) + ': ' + fmt(r.v)}</title></rect>)}
      </svg>
    </div>
  );
}
export function HBars({ rows }: { rows: [string, number][] }) {
  const total = rows.reduce((a, r) => a + r[1], 0), top = Math.max(1, ...rows.map((r) => r[1]));
  if (!rows.length) return <p className="faint small">No data yet</p>;
  return <>{rows.map(([k, n]) => <div key={k} className="hbar"><span>{k}</span><span className="track"><i style={{ width: Math.round((n / top) * 100) + '%' }} /></span><span className="num">{n} · {Math.round((n / Math.max(1, total)) * 100)}%</span></div>)}</>;
}
