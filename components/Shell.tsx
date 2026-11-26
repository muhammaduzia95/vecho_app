'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Icon from './Icon';
import { logoutAction } from '@/app/actions/auth';

type Counts = { orders: number; reviews: number; messages: number };
type Alert = { text: string; href: string };
type Props = { store: { name: string; url: string; owner: string; email: string; planName: string; daysLeft: number | null }; counts: Counts; alerts: Alert[]; children: ReactNode };

const NAV: { group: string | null; items: [string, string, string, keyof Counts | null, boolean?][] }[] = [
  { group: null, items: [['/', 'Home', 'home', null]] },
  { group: 'Sell', items: [['/orders', 'Orders', 'orders', 'orders'], ['/products', 'Products', 'products', null], ['/categories', 'Categories', 'categories', null], ['/inventory', 'Inventory', 'inventory', null], ['/customers', 'Customers', 'customers', null], ['/messages', 'Messages', 'ai', 'messages'], ['/reviews', 'Reviews', 'star', 'reviews'], ['/discounts', 'Discounts', 'discounts', null]] },
  { group: 'Grow', items: [['/analytics', 'Analytics', 'analytics', null], ['/studio', 'Product Studio', 'studio', null], ['/ai', 'Vecho AI', 'ai', null, true], ['/automations', 'Automations', 'automations', null, true]] },
  { group: 'Online store', items: [['/store', 'Store design', 'store', null], ['/menus', 'Menus', 'menu2', null], ['/pages', 'Pages', 'pages', null], ['/videos', 'Social videos', 'video', null], ['/apps', 'Apps', 'apps', null, true]] },
  { group: null, items: [['/settings', 'Settings', 'settings', null]] },
];

export default function Shell({ store, counts, alerts, children }: Props) {
  const path = usePathname();
  const router = useRouter();
  const [nav, setNav] = useState(false);
  const [pop, setPop] = useState<'' | 'alerts' | 'user'>('');
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => { setNav(false); setPop(''); }, [path]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setNav(false); setPop(''); }
      if (e.key === '/' && !/input|textarea|select/i.test((document.activeElement as HTMLElement)?.tagName || '')) { e.preventDefault(); search.current?.focus(); }
    };
    const c = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.popover,[data-pop]')) setPop(''); };
    document.addEventListener('keydown', k); document.addEventListener('click', c);
    return () => { document.removeEventListener('keydown', k); document.removeEventListener('click', c); };
  }, []);
  const active = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));
  const d = store.daysLeft;
  const initials = store.owner.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const host = store.url.replace(/^https?:\/\//, '');
  return (
    <div className={'shell' + (nav ? ' nav-open' : '')}>
      <aside className="sidebar" id="sidebar" aria-label="Sidebar">
        <div className="side-top">
          <Link className="logo" href="/" aria-label="Vecho home"><span className="logo-word">vech<i>o</i></span></Link>
          <a className="store-switch" href={store.url} target="_blank" rel="noopener"><span className="sq">{store.name.charAt(0).toUpperCase()}</span><span style={{ minWidth: 0 }}><b>{store.name}</b><small>{host}</small></span></a>
        </div>
        <nav className="side-nav" aria-label="Main">
          {NAV.map((g, gi) => (
            <div key={gi} style={{ display: 'contents' }}>
              {g.group ? <div className="side-label">{g.group}</div> : null}
              {g.items.map(([href, label, ic, count, soon]) => {
                const n = count ? counts[count] : 0;
                return <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined}><Icon name={ic} />{label}{n ? <span className="count" aria-label={n + ' waiting'}>{n}</span> : null}{soon ? <span className="tag-soon">Soon</span> : null}</Link>;
              })}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <div className="plan-mini"><b>{store.planName} plan</b> · {d == null ? 'active' : d > 0 ? `renews in ${d} day${d === 1 ? '' : 's'}` : 'expired'}
            <div className="bar"><i style={{ width: d == null ? '0%' : Math.round((Math.min(30, Math.max(0, 30 - d)) / 30) * 100) + '%' }} /></div>
            <Link href="/settings/billing" className="link-btn" style={{ fontSize: 13 }}>Plan &amp; billing</Link></div>
          <a className="btn btn-secondary btn-sm" href={'https://wa.me/923358324675?text=' + encodeURIComponent('Hi Vecho, I need help with my store ' + host)} target="_blank" rel="noopener"><Icon name="wa" size={16} />Help on WhatsApp</a>
        </div>
      </aside>
      {nav ? <div className="overlay" onClick={() => setNav(false)} /> : null}
      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="Open menu" aria-controls="sidebar" aria-expanded={nav} onClick={() => setNav(true)}><Icon name="menu" size={20} /></button>
          <form className="gsearch" role="search" onSubmit={(e) => { e.preventDefault(); const v = search.current?.value.trim(); if (v) router.push('/search?q=' + encodeURIComponent(v)); }}>
            <Icon name="search" size={16} />
            <input ref={search} type="search" name="q" placeholder="Search orders, products, customers  ( / )" aria-label="Search" autoComplete="off" />
          </form>
          <div className="top-actions">
            <a className="btn btn-secondary btn-sm" href={store.url} target="_blank" rel="noopener"><Icon name="eye" size={16} /><span className="vs-label">View store</span></a>
            <button className="icon-btn" data-pop aria-label={`Notifications (${alerts.length})`} aria-expanded={pop === 'alerts'} onClick={() => setPop(pop === 'alerts' ? '' : 'alerts')}><Icon name="bell" size={20} />{alerts.length ? <span className="dot" /> : null}</button>
            <button className="avatar" data-pop aria-label="Your account" aria-expanded={pop === 'user'} onClick={() => setPop(pop === 'user' ? '' : 'user')}>{initials}</button>
          </div>
        </header>
        {pop === 'alerts' ? (
          <div className="popover"><h4>Notifications</h4>
            {alerts.length ? alerts.map((a, i) => <Link key={i} className="item" href={a.href}><Icon name="bell" size={16} /><span>{a.text}</span></Link>) : <div className="item"><span className="muted">You’re all caught up.</span></div>}
            <div className="menu"><Link href="/settings/notifications">Notification settings</Link></div>
          </div>
        ) : null}
        {pop === 'user' ? (
          <div className="popover"><h4>{store.owner}<br /><small className="faint" style={{ fontWeight: 400 }}>{store.email}</small></h4>
            <div className="menu"><Link href="/account">Your account</Link><Link href="/settings/billing">Plan &amp; billing</Link><form action={logoutAction}><button type="submit" style={{ width: '100%', textAlign: 'left' }}>Log out</button></form></div>
          </div>
        ) : null}
        <main id="content" className="content">{children}</main>
      </div>
    </div>
  );
}
