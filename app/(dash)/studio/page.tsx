import Link from 'next/link';
import { requireStore } from '@/lib/auth';
import { productsBrief } from '@/lib/data';
import { aiEnabled } from '@/lib/ai';
import { getSettings } from '@/lib/settings';
import { PageHead } from '@/components/ui';
import Studio from '@/components/Studio';
import { aiLimit } from '@/app/actions/studio';

export const metadata = { title: 'Product Studio' };

export default async function StudioPage() {
  const s = await requireStore();
  const limit = await aiLimit(s.aiUsage);
  const ai = await getSettings(s.id, 'ai');
  const used = ai.month === new Date().toISOString().slice(0, 7) ? ai.used : 0;
  const prods = await productsBrief(s.id);
  return (
    <>
      <PageHead title="Product Studio" sub={limit ? `AI that writes for your products. Included in your ${s.planName} plan.` : <>Product Studio is on the Grow and Scale plans. <Link href="/settings/billing">Upgrade</Link></>} />
      {prods.length ? <Studio products={prods.map((p) => ({ id: p.id, name: p.name }))} enabled={(await aiEnabled()) && limit > 0} used={used} limit={limit} /> : <div className="notice"><span>Add a product first, then come back to write with AI.</span><Link className="btn btn-primary btn-sm" href="/products/new">Add product</Link></div>}
    </>
  );
}
