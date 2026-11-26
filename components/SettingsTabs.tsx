'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS: [string, string][] = [['general', 'Store details'], ['whatsapp', 'WhatsApp'], ['payments', 'Payments'], ['checkout', 'Checkout'], ['delivery', 'Delivery'], ['couriers', 'Couriers'], ['contact', 'Contact page'], ['policies', 'Policies'], ['domains', 'Domains'], ['notifications', 'Notifications'], ['staff', 'Staff'], ['billing', 'Plan & billing']];
export default function SettingsTabs() {
  const path = usePathname();
  return <nav className="tabs" role="tablist" aria-label="Settings" style={{ overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 2 }}>
    {TABS.map(([k, l]) => <Link key={k} role="tab" href={'/settings/' + k} aria-selected={path === '/settings/' + k || (path === '/settings' && k === 'general')}>{l}</Link>)}
  </nav>;
}
