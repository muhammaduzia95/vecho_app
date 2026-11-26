import { requireStore } from '@/lib/auth';
import { q } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { PageHead } from '@/components/ui';
import NewOrderForm from '@/components/NewOrderForm';

export const metadata = { title: 'Create order' };

export default async function NewOrder() {
  const s = await requireStore();
  const variants = await q<{ id: number; pid: number; name: string; title: string; price: number; stock: number; track: number; image: string | null }>(
    `SELECT v.id, p.id AS pid, p.name, v.title, v.price, v.stock, p.track_stock AS track, (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS image
       FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.merchant_id = ? AND p.status = 'active' ORDER BY p.name, v.sort, v.id`, [s.id]);
  const zones = (await q<{ cities: string; fee: number }>('SELECT cities, fee FROM delivery_zones WHERE merchant_id = ? ORDER BY sort, id', [s.id])).map((z) => ({ fee: z.fee, cities: JSON.parse(z.cities || '[]') as string[] }));
  const customers = await q<{ id: number; name: string; phone: string; city: string; address: string }>('SELECT id, name, phone, city, address FROM customers WHERE merchant_id = ? ORDER BY name LIMIT 2000', [s.id]);
  const d = await getSettings(s.id, 'delivery');
  // Manual orders can use any method: the merchant records how the customer paid.
  const methods: [string, string][] = [['cod', 'Cash on Delivery'], ['jazzcash', 'JazzCash'], ['easypaisa', 'Easypaisa'], ['bank', 'Bank transfer']];
  return (
    <>
      <PageHead back={{ href: '/orders', label: 'Orders' }} title="Create order" sub="For orders that come in on WhatsApp, Instagram or by phone." />
      <NewOrderForm variants={variants} zones={zones} freeOver={d.freeOver} customers={customers} methods={methods} />
    </>
  );
}
