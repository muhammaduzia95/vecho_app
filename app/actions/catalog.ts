'use server';
import { revalidatePath } from 'next/cache';
import { requireStore } from '@/lib/auth';
import { exec, one, q } from '@/lib/db';
import { saveFile, deleteFile } from '@/lib/storage';
import { slugify, normalizePhone } from '@/lib/format';
import { activity, fail, guard, int, ok, str, UserError, type ActionState } from '@/lib/action';

/* ---------- Categories ---------- */
async function catSlug(mid: number, name: string, except: number) {
  const base = slugify(name);
  for (let i = 1; i < 200; i++) { const s = i === 1 ? base : base + '-' + i; if (!(await q('SELECT 1 FROM categories WHERE merchant_id = ? AND slug = ? AND id <> ?', [mid, s, except])).length) return s; }
  return base + '-' + Date.now().toString(36);
}
export async function saveCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), name = str(fd, 'name', 80);
    if (!name) return fail('Enter a category name.');
    let image: string | null | undefined;
    const f = fd.get('image');
    if (f instanceof File && f.size) { try { image = (await saveFile(s.id, 'categories', f)).url; } catch (e) { throw new UserError((e as Error).message); } }
    if (id) {
      const r = await exec('UPDATE categories SET name = ?, slug = ?, description = ?' + (image ? ', image_url = ?' : '') + ' WHERE id = ? AND merchant_id = ?', [name, await catSlug(s.id, name, id), str(fd, 'description', 500), ...(image ? [image] : []), id, s.id]);
      if (!r.affectedRows) return fail('Category not found.');
    } else {
      const sort = Number((await one<{ n: number }>('SELECT COALESCE(MAX(sort),0) + 1 AS n FROM categories WHERE merchant_id = ?', [s.id]))?.n || 1);
      await exec('INSERT INTO categories (merchant_id, name, slug, description, image_url, sort) VALUES (?, ?, ?, ?, ?, ?)', [s.id, name, await catSlug(s.id, name, 0), str(fd, 'description', 500), image || null, sort]);
    }
    revalidatePath('/categories'); revalidatePath('/menus');
    return ok(id ? 'Category saved' : name + ' added');
  });
}
export async function categoryOpAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), op = str(fd, 'op', 10);
    const c = await one<{ id: number; name: string; sort: number; visible: number; image_url: string | null }>('SELECT id, name, sort, visible, image_url FROM categories WHERE id = ? AND merchant_id = ?', [id, s.id]);
    if (!c) return fail('Category not found.');
    if (op === 'toggle') { await exec('UPDATE categories SET visible = 1 - visible WHERE id = ?', [id]); revalidatePath('/categories'); return ok(c.name + (c.visible ? ' hidden from store' : ' shown in store')); }
    if (op === 'delete') { await exec('DELETE FROM categories WHERE id = ?', [id]); await exec("DELETE FROM menu_items WHERE merchant_id = ? AND link_type = 'category' AND link_ref = ?", [s.id, String(id)]); revalidatePath('/categories'); revalidatePath('/products'); return ok(c.name + ' deleted. Its products are kept'); }
    if (op === 'noimage') { await exec('UPDATE categories SET image_url = NULL WHERE id = ?', [id]); if (c.image_url) await deleteFile(c.image_url.split('/').slice(-4).join('/')); revalidatePath('/categories'); return ok('Image removed'); }
    if (op === 'up' || op === 'down') {
      const all = await q<{ id: number }>('SELECT id FROM categories WHERE merchant_id = ? ORDER BY sort, name', [s.id]);
      const i = all.findIndex((x) => x.id === id), j = op === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= all.length) return ok('');
      [all[i], all[j]] = [all[j], all[i]];
      for (const [k, x] of all.entries()) await exec('UPDATE categories SET sort = ? WHERE id = ?', [k, x.id]);
      revalidatePath('/categories'); return ok('Order updated');
    }
    return fail('Unknown action.');
  });
}

/* ---------- Inventory ---------- */
export async function setStockAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const vid = int(fd, 'variant'), mode = str(fd, 'mode', 5);
    const n = Math.round(Number(fd.get('n')) || 0);
    const r = mode === 'add'
      ? await exec('UPDATE product_variants SET stock = GREATEST(0, stock + ?) WHERE id = ? AND merchant_id = ?', [n, vid, s.id])
      : await exec('UPDATE product_variants SET stock = ? WHERE id = ? AND merchant_id = ?', [Math.max(0, n), vid, s.id]);
    if (!r.affectedRows) return fail('Not found.');
    const v = await one<{ stock: number }>('SELECT stock FROM product_variants WHERE id = ?', [vid]);
    revalidatePath('/inventory'); revalidatePath('/products'); revalidatePath('/', 'layout');
    return ok('Stock updated: ' + v?.stock);
  });
}

/* ---------- Discounts ---------- */
export async function saveDiscountAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const code = str(fd, 'code', 30).toUpperCase().replace(/\s/g, ''), type = str(fd, 'type') === 'fixed' ? 'fixed' : 'percent', value = int(fd, 'value', 0, 10_000_000);
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return fail('Code: 3–20 letters or numbers, e.g. EID20.');
    if (!value || (type === 'percent' && value > 90)) return fail(type === 'percent' ? 'Enter 1–90%.' : 'Enter an amount.');
    if ((await q('SELECT 1 FROM discounts WHERE merchant_id = ? AND code = ?', [s.id, code])).length) return fail(code + ' already exists.');
    const end = str(fd, 'ends', 10);
    await exec('INSERT INTO discounts (merchant_id, code, type, value, min_order, max_uses, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [s.id, code, type, value, int(fd, 'min_order'), int(fd, 'max_uses'), /^\d{4}-\d{2}-\d{2}$/.test(end) ? end + ' 18:59:59' : null]);
    await activity(s.id, 'Created discount ' + code);
    revalidatePath('/discounts');
    return ok(code + ' created');
  });
}
export async function discountOpAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), op = str(fd, 'op', 10);
    if (op === 'toggle') await exec('UPDATE discounts SET active = 1 - active WHERE id = ? AND merchant_id = ?', [id, s.id]);
    else if (op === 'delete') await exec('DELETE FROM discounts WHERE id = ? AND merchant_id = ?', [id, s.id]);
    else return fail('Unknown action.');
    revalidatePath('/discounts');
    return ok(op === 'delete' ? 'Discount deleted' : 'Discount updated');
  });
}

/* ---------- Customers ---------- */
export async function saveCustomerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), name = str(fd, 'name', 100), phone = normalizePhone(str(fd, 'phone', 20));
    if (!name) return fail('Enter a name.');
    if (!phone) return fail('Enter a valid Pakistani mobile number.');
    const dupe = await one<{ id: number }>('SELECT id FROM customers WHERE merchant_id = ? AND phone = ? AND id <> ?', [s.id, phone, id]);
    if (dupe) return fail('Another customer already has this number.');
    const email = str(fd, 'email', 190);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Enter a valid email or leave it empty.');
    const vals = [name, phone, email, str(fd, 'city', 60), str(fd, 'address', 300)];
    if (id) { const r = await exec('UPDATE customers SET name = ?, phone = ?, email = ?, city = ?, address = ? WHERE id = ? AND merchant_id = ?', [...vals, id, s.id]); if (!r.affectedRows) return fail('Customer not found.'); }
    else await exec('INSERT INTO customers (name, phone, email, city, address, merchant_id) VALUES (?, ?, ?, ?, ?, ?)', [...vals, s.id]);
    revalidatePath('/customers'); if (id) revalidatePath('/customers/' + id);
    return ok(id ? 'Customer saved' : name + ' added');
  });
}
export async function customerNoteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id');
    await exec('UPDATE customers SET notes = ? WHERE id = ? AND merchant_id = ?', [str(fd, 'notes', 2000), id, s.id]);
    revalidatePath('/customers/' + id);
    return ok('Note saved');
  });
}
