import { PageHead, Soon } from '@/components/ui';

export const metadata = { title: 'Apps' };
const APPS: [string, string, string, string][] = [
  ['JazzCash gateway', 'Payments', 'Automatic JazzCash checkout that confirms payment by itself', '#b91c1c'], ['Easypaisa gateway', 'Payments', 'Automatic Easypaisa checkout', '#15803d'], ['Cards (Visa / Mastercard)', 'Payments', 'Debit and credit cards through a local gateway', '#1d4ed8'],
  ['Leopards Courier', 'Delivery', 'Book parcels and print airway bills from orders', '#c2410c'], ['TCS', 'Delivery', 'Book TCS deliveries and track COD payments', '#b91c1c'], ['PostEx', 'Delivery', 'COD delivery with fast cash settlement', '#7c3aed'],
  ['Meta Pixel', 'Marketing', 'Track Facebook and Instagram ad results', '#1d4ed8'], ['Google Analytics', 'Marketing', 'See where your visitors come from', '#f59e0b'], ['WhatsApp Business API', 'Messaging', 'Automatic order updates from your business number', '#15803d'],
];
export default function Apps() {
  return (
    <>
      <PageHead title={<>Apps <Soon /></>} sub="Connect gateways, couriers and marketing tools to your store." />
      <div className="notice"><span>Apps aren’t live yet. Today you can take Cash on Delivery plus manual JazzCash, Easypaisa and bank transfer in <a href="/settings/payments">Settings → Payments</a>.</span></div>
      <section className="app-grid">{APPS.map(([n, c, d, col]) => <div key={n} className="card app-card"><div className="app-top"><span className="app-icon" style={{ background: col }}>{n.charAt(0)}</span><div><b>{n}</b><div className="faint small">{c}</div></div></div><p>{d}</p><Soon /></div>)}</section>
    </>
  );
}
