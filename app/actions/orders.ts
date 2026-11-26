'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { requireStore } from '@/lib/auth';
import { exec, one, tx } from '@/lib/db';
import { changeStatus } from '@/lib/orders';
import { activity, flash, guard, ids, json, ok, str, int, fail, UserError, type ActionState } from '@/lib/action';
import { normalizePhone, ORDER_LABEL } from '@/lib/format';

const refresh = (id?: number) => { revalidatePath('/orders'); if (id) revalidatePath('/orders/' + id); revalidatePath('/', 'layout'); };

export async function setOrderStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), to = str(fd, 'status', 20);
    if (!ORDER_LABEL[to]) return fail('Unknown status.');
    const changed = await tx((c) => changeStatus(c, s.id, id, to, { courier: str(fd, 'courier', 40), tracking: str(fd, 'tracking', 60), reason: str(fd, 'reason', 120) }));
    if (!changed) return fail('This order can’t be moved to “' + ORDER_LABEL[to] + '” from its current status.');
    await activity(s.id, `Order ${id} marked ${to}`);
    refresh(id);
    return ok('Order marked ' + ORDER_LABEL[to].toLowerCase());
  });
}

export async function bulkOrdersAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const list = ids(fd).slice(0, 200), to = str(fd, 'op', 20);
    if (!list.length) return fail('Select orders first.');
    if (!['confirmed', 'shipped', 'delivered'].includes(to)) return fail('Unknown action.');
    let n = 0;
    for (const id of list) if (await tx((c) => changeStatus(c, s.id, id, to, { courier: str(fd, 'courier', 40) }))) n++;
    refresh();
    return n ? ok(`${n} order${n === 1 ? '' : 's'} marked ${ORDER_LABEL[to].toLowerCase()}` + (n < list.length ? ` (${list.length - n} skipped)` : '')) : fail('None of the selected orders could be changed.');
  });
}

export async function saveOrderNoteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id');
    await exec('UPDATE orders SET internal_note = ? WHERE id = ? AND merchant_id = ?', [str(fd, 'note', 2000), id, s.id]);
    refresh(id);
    return ok('Note saved');
  });
}

/** JazzCash / Easypaisa / bank: merchant confirms the money arrived (or didn't). */
export async function setPaymentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), to = str(fd, 'pay', 10);
    if (!['paid', 'failed', 'unpaid'].includes(to)) return fail('Unknown payment status.');
    const r = await exec("UPDATE orders SET payment_status = ? WHERE id = ? AND merchant_id = ? AND payment_method <> 'cod'", [to, id, s.id]);
    if (!r.affectedRows) return fail('Order not found.');
    await exec('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)', [id, 'payment', to === 'paid' ? 'Payment received' : to === 'failed' ? 'Payment not received' : 'Payment marked unpaid']);
    refresh(id);
    return ok(to === 'paid' ? 'Payment marked as received' : 'Payment marked as not received');
  });
}

type Item = { variantId: number; qty: number };
export async function createOrderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let newId = 0;
  const res = await guard(async () => {
    const s = await requireStore();
    const items = json<Item[]>(fd, 'items', []).filter((i) => Number.isInteger(i.variantId) && i.qty > 0).slice(0, 50);
    const name = str(fd, 'name', 100), phone = normalizePhone(str(fd, 'phone', 20)), address = str(fd, 'address', 300), city = str(fd, 'city', 60);
    const method = str(fd, 'payment', 12), source = str(fd, 'source', 20) || 'WhatsApp';
    if (!items.length) return fail('Add at least one product.');
    if (!name) return fail('Enter the customer’s name.');
    if (!phone) return fail('Enter a valid Pakistani mobile number, e.g. 0300 1234567.');
    if (!address || !city) return fail('Enter the delivery address and city.');
    if (!['cod', 'jazzcash', 'easypaisa', 'bank'].includes(method)) return fail('Choose a payment method.');
    const shipping = int(fd, 'shipping', 0, 100000), discount = int(fd, 'discount', 0, 10_000_000);
    newId = await tx(async (c) => {
      const lines: { pid: number; vid: number; name: string; variant: string; price: number; qty: number; img: string | null }[] = [];
      for (const it of items) {
        const [r] = await c.query<RowDataPacket[]>(
          `SELECT v.id, v.title, v.price, v.stock, p.id AS pid, p.name, p.track_stock, (SELECT url FROM product_images i WHERE i.product_id = p.id ORDER BY sort, id LIMIT 1) AS img
             FROM product_variants v JOIN products p ON p.id = v.product_id WHERE v.id = ? AND v.merchant_id = ? FOR UPDATE`, [it.variantId, s.id]);
        const v = r[0];
        if (!v) throw new UserError('A product in this order no longer exists.');
        const qty = Math.min(999, Math.round(it.qty));
        if (v.track_stock && v.stock < qty) throw new UserError(`Only ${v.stock} left of ${v.name}${v.title !== 'Default' ? ' (' + v.title + ')' : ''}.`);
        lines.push({ pid: v.pid, vid: v.id, name: v.name, variant: v.title, price: v.price, qty, img: v.img });
      }
      const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
      const disc = Math.min(discount, subtotal);
      const [cr] = await c.query<RowDataPacket[]>('SELECT id FROM customers WHERE merchant_id = ? AND phone = ?', [s.id, phone]);
      let cid = cr[0]?.id as number | undefined;
      if (!cid) { const [ins] = await c.query<ResultSetHeader>('INSERT INTO customers (merchant_id, name, phone, city, address) VALUES (?, ?, ?, ?, ?)', [s.id, name, phone, city, address]); cid = ins.insertId; }
      else await c.query('UPDATE customers SET address = ?, city = ? WHERE id = ?', [address, city, cid]);
      await c.query('SELECT id FROM merchants WHERE id = ? FOR UPDATE', [s.id]);
      const [mx] = await c.query<RowDataPacket[]>('SELECT COALESCE(MAX(number), 1000) AS n FROM orders WHERE merchant_id = ?', [s.id]);
      const number = Number(mx[0].n) + 1;
      const [o] = await c.query<ResultSetHeader>(
        `INSERT INTO orders (merchant_id, number, customer_id, name, phone, address, city, customer_note, subtotal, shipping, discount, total, payment_method, payment_status, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [s.id, number, cid, name, phone, address, city, str(fd, 'note', 500), subtotal, shipping, disc, subtotal + shipping - disc, method, method === 'cod' ? 'unpaid' : str(fd, 'paid') === '1' ? 'paid' : 'awaiting', source]);
      const oid = o.insertId;
      for (const l of lines) {
        await c.query('INSERT INTO order_items (order_id, product_id, variant_id, name, variant, price, qty, image_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [oid, l.pid, l.vid, l.name, l.variant, l.price, l.qty, l.img]);
        await c.query('UPDATE product_variants v JOIN products p ON p.id = v.product_id SET v.stock = v.stock - ? WHERE v.id = ? AND p.track_stock = 1', [l.qty, l.vid]);
      }
      await c.query('INSERT INTO order_events (order_id, status, note) VALUES (?, ?, ?)', [oid, 'pending', 'Created by ' + s.owner + ' (' + source + ')']);
      return oid;
    });
    await activity(s.id, 'Created a manual order');
    return ok('Order created');
  });
  if (res?.ok && newId) { await flash('Order created'); refresh(); redirect('/orders/' + newId); }
  return res;
}

export async function updateOrderContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), phone = normalizePhone(str(fd, 'phone', 20));
    if (!str(fd, 'name')) return fail('Enter a name.');
    if (!phone) return fail('Enter a valid Pakistani mobile number.');
    const o = await one<{ status: string }>('SELECT status FROM orders WHERE id = ? AND merchant_id = ?', [id, s.id]);
    if (!o) return fail('Order not found.');
    if (!['pending', 'confirmed'].includes(o.status)) return fail('Address can only be changed before the order ships.');
    await exec('UPDATE orders SET name = ?, phone = ?, address = ?, city = ?, landmark = ? WHERE id = ? AND merchant_id = ?', [str(fd, 'name', 100), phone, str(fd, 'address', 300), str(fd, 'city', 60), str(fd, 'landmark', 150), id, s.id]);
    refresh(id);
    return ok('Delivery details updated');
  });
}
