import { PageHead, Soon } from '@/components/ui';

export const metadata = { title: 'Vecho AI' };

export default function AiPage() {
  const chat: [string, string][] = [['What sold best this week?', 'Your best seller this week is Lawn 3-piece suit: 9 sold for Rs 40,500. It has 4 left in stock.'], ['What needs my attention today?', '3 orders to confirm, 2 products low on stock, and your plan renews in 6 days.'], ['Write an Eid sale post', 'Eid Mubarak! Use code EID20 for 20% off orders over Rs 3,000. Cash on Delivery all over Pakistan.']];
  return (
    <>
      <PageHead title={<>Vecho AI <Soon /></>} sub="Ask questions about your store in plain English or Urdu." />
      <section className="card soon-hero">
        <div><h2>Your store assistant, on call 24/7</h2><p>Ask what’s selling, what needs attention, or get help writing posts and replies. Vecho AI will read your orders, products and customers so the answers are about your business.</p>
          <ul className="muted" style={{ margin: '14px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}><li>Daily summary of sales and orders</li><li>Spot risky COD orders before you ship</li><li>Write posts, replies and product copy</li></ul></div>
        <div className="chat" aria-label="Example conversation"><div className="pv-bar"><i /><i /><i /><span style={{ marginLeft: 6 }}>Example</span></div>
          <div className="chat-body">{chat.map(([q, a]) => <div key={q} style={{ display: 'contents' }}><div className="msg me">{q}</div><div className="msg ai">{a}</div></div>)}</div></div>
      </section>
    </>
  );
}
