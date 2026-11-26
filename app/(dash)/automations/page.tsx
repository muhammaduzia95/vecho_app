import { PageHead, Soon } from '@/components/ui';
import Icon from '@/components/Icon';

export const metadata = { title: 'Automations' };
const F: [string, string, string][] = [
  ['New COD order', 'Send WhatsApp confirmation to customer', 'Cuts fake orders and returns'],
  ['Customer doesn’t reply in 6 hours', 'Send a reminder, then flag the order', 'Fewer orders stuck in “To confirm”'],
  ['Order marked shipped', 'Send tracking on WhatsApp', 'Customer keeps cash ready'],
  ['Cart left at checkout', 'Remind them after 1 hour', 'Win back lost sales'],
  ['Order delivered', 'Ask for a review after 3 days', 'More reviews on your store'],
  ['Stock falls low', 'Alert you on WhatsApp', 'Never run out of best sellers'],
];
export default function Automations() {
  return (
    <>
      <PageHead title={<>Automations <Soon /></>} sub="Ready-made flows that do the repetitive work for you." />
      <div className="notice"><span><Icon name="automations" size={16} /> Automations aren’t live yet. Until then, use the WhatsApp buttons on each order.</span></div>
      <section className="card"><div className="card-head"><h2>Flows</h2><span className="muted small">Turn on with one tap when they launch</span></div><div className="card-body col" style={{ gap: 10 }}>
        {F.map(([w, t, why]) => <div key={w} className="flow" style={{ flexWrap: 'wrap' }}><span className="node">When: {w}</span><span className="arrow">→</span><span className="node then">{t}</span><span className="muted small" style={{ flex: 1, minWidth: 160 }}>{why}</span><Soon>Soon</Soon></div>)}
      </div></section>
    </>
  );
}
