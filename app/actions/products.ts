'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { requireStore } from '@/lib/auth';
import { exec, q, tx } from '@/lib/db';
import { deleteFile, saveFile } from '@/lib/storage';
import { parseVideo } from '@/lib/video';
import { parseCsv } from '@/lib/csv';
import { slugify } from '@/lib/format';
import { activity, fail, flash, guard, ids, int, json, ok, str, UserError, type ActionState } from '@/lib/action';

const refresh = (id?: number) => { revalidatePath('/products'); revalidatePath('/inventory'); if (id) revalidatePath('/products/' + id); revalidatePath('/', 'layout'); };

async function uniqueSlug(c: PoolConnection, mid: number, base: string, exceptId: number) {
  const root = slugify(base).slice(0, 150);
  for (let i = 1; i < 500; i++) {
    const s = i === 1 ? root : `${root}-${i}`;
    const [r] = await c.query<RowDataPacket[]>('SELECT id FROM products WHERE merchant_id = ? AND slug = ? AND id <> ?', [mid, s, exceptId]);
    if (!r.length) return s;
  }
  return root + '-' + Date.now().toString(36);
}

/** Upload one product photo (already resized in the browser). Returns its URL. */
export async function uploadImageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const f = fd.get('file');
    if (!(f instanceof File)) return fail('Choose an image.');
    try { const r = await saveFile(s.id, 'products', f, { maxMb: 5 }); return ok('Photo uploaded', r); }
    catch (e) { throw new UserError((e as Error).message); }
  });
}

type VarIn = { id?: number; title: string; options: Record<string, string>; price: number; stock: number; sku: string };
type ImgIn = { url: string; key: string };

export async function saveProductAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let created = 0;
  const res = await guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id');
    const name = str(fd, 'name', 150);
    const price = int(fd, 'price', 0, 50_000_000);
    if (!name) return fail('Enter a product title.');
    if (!price) return fail('Enter a price above 0.');
    const videoRaw = str(fd, 'video_url', 500);
    const video = videoRaw ? parseVideo(videoRaw) : null;
    if (videoRaw && !video) return fail('Video link must be a YouTube, Instagram, TikTok or Facebook video link.');
    const catId = int(fd, 'category_id');
    if (catId) { const c = await q('SELECT id FROM categories WHERE id = ? AND merchant_id = ?', [catId, s.id]); if (!c.length) return fail('Category not found.'); }
    const options = json<{ name: string; values: string[] }[]>(fd, 'options', []).map((o) => ({ name: String(o.name || '').trim().slice(0, 30) || 'Option', values: [...new Set((o.values || []).map((v) => String(v).trim().slice(0, 40)).filter(Boolean))].slice(0, 30) })).filter((o) => o.values.length).slice(0, 3);
    let variants = json<VarIn[]>(fd, 'variants', []).slice(0, 300);
    if (!variants.length) variants = [{ title: 'Default', options: {}, price, stock: int(fd, 'stock', 0, 1_000_000), sku: '' }];
    if (!options.length) variants = [{ ...variants[0], title: 'Default', options: {}, price }];
    const pub = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
    const own = (u: string) => u.startsWith(`/files/stores/${s.id}/`) || (!!pub && u.startsWith(`${pub}/stores/${s.id}/`));
    const prev = id ? new Set((await q<{ url: string }>('SELECT url FROM product_images WHERE product_id = ? AND merchant_id = ?', [id, s.id])).map((x) => x.url)) : new Set<string>();
    // Only photos uploaded to this store (or already on this product, e.g. duplicated ones) are accepted.
    const images = json<ImgIn[]>(fd, 'images', []).filter((i) => typeof i.url === 'string' && i.url.length < 500 && (own(i.url) || prev.has(i.url)) && (!i.key || String(i.key).startsWith(`stores/${s.id}/`))).slice(0, 10);
    const status = str(fd, 'status') === 'draft' ? 'draft' : 'active';
    const fields = {
      name, description: str(fd, 'description', 20000), short_description: str(fd, 'short_description', 3000) || null, category_id: catId || null, price, compare_at: int(fd, 'compare_at', 0, 50_000_000), cost: int(fd, 'cost', 0, 50_000_000),
      sku: str(fd, 'sku', 60), status, track_stock: fd.get('track_stock') ? 1 : 0, weight: Math.min(999, Math.max(0, Number(fd.get('weight')) || 0)),
      options: JSON.stringify(options), tags: str(fd, 'tags', 500), video_url: video ? video.url : null, seo_title: str(fd, 'seo_title', 80), seo_desc: str(fd, 'seo_desc', 170), seo_tags: str(fd, 'seo_tags', 500).split(',').map((x) => x.trim()).filter(Boolean).join(', ').slice(0, 500),
    };
    const removedKeys: string[] = [];
    const pid = await tx(async (c) => {
      let pid = id;
      if (id) {
        const [own] = await c.query<RowDataPacket[]>('SELECT id FROM products WHERE id = ? AND merchant_id = ? FOR UPDATE', [id, s.id]);
        if (!own.length) throw new UserError('Product not found.');
        await c.query('UPDATE products SET ?, slug = ? WHERE id = ?', [fields, await uniqueSlug(c, s.id, str(fd, 'slug', 150) || name, id), id]);
      } else {
        const [r] = await c.query<ResultSetHeader>('INSERT INTO products SET ?, merchant_id = ?, slug = ?', [fields, s.id, await uniqueSlug(c, s.id, name, 0)]);
        pid = r.insertId;
      }
      const [old] = await c.query<RowDataPacket[]>('SELECT id FROM product_variants WHERE product_id = ?', [pid]);
      const keep = new Set<number>();
      for (const [i, v] of variants.entries()) {
        const row = { title: String(v.title || 'Default').slice(0, 150), options: JSON.stringify(v.options || {}), price: Math.max(0, Math.round(Number(v.price) || price)), stock: Math.max(0, Math.round(Number(v.stock) || 0)), sku: String(v.sku || '').slice(0, 60), sort: i };
        if (v.id && old.some((o) => o.id === v.id)) { await c.query('UPDATE product_variants SET ? WHERE id = ?', [row, v.id]); keep.add(v.id); }
        else { const [r] = await c.query<ResultSetHeader>('INSERT INTO product_variants SET ?, product_id = ?, merchant_id = ?', [row, pid, s.id]); keep.add(r.insertId); }
      }
      const drop = old.map((o) => o.id as number).filter((x) => !keep.has(x));
      if (drop.length) await c.query('DELETE FROM product_variants WHERE id IN (?)', [drop]);
      const [oldImg] = await c.query<RowDataPacket[]>('SELECT id, url, file_key FROM product_images WHERE product_id = ?', [pid]);
      oldImg.filter((o) => !images.some((i) => i.url === o.url)).forEach((o) => removedKeys.push(o.url + '\n' + o.file_key));
      await c.query('DELETE FROM product_images WHERE product_id = ?', [pid]);
      for (const [i, img] of images.entries()) await c.query('INSERT INTO product_images (product_id, merchant_id, url, file_key, sort) VALUES (?, ?, ?, ?, ?)', [pid, s.id, img.url, img.key || '', i]);
      return pid;
    });
    for (const x of removedKeys) { const [url, key] = x.split('\n'); if (!(await q('SELECT 1 FROM product_images WHERE url = ? LIMIT 1', [url])).length) await deleteFile(key); }
    await activity(s.id, (id ? 'Updated ' : 'Added ') + name);
    refresh(pid);
    if (!id) created = pid;
    return ok(id ? 'Product saved' : 'Product added');
  });
  if (created) { await flash('Product added'); redirect('/products/' + created); }
  return res;
}

export async function duplicateProductAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let newId = 0;
  const res = await guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id');
    newId = await tx(async (c) => {
      const [p] = await c.query<RowDataPacket[]>('SELECT * FROM products WHERE id = ? AND merchant_id = ?', [id, s.id]);
      if (!p.length) throw new UserError('Product not found.');
      const { id: _i, created_at: _c, updated_at: _u, slug: _s, ...rest } = p[0]; void _i; void _c; void _u; void _s;
      const [r] = await c.query<ResultSetHeader>('INSERT INTO products SET ?, name = ?, slug = ?, status = ?', [rest, String(rest.name + ' (copy)').slice(0, 150), await uniqueSlug(c, s.id, rest.name + '-copy', 0), 'draft']);
      await c.query('INSERT INTO product_variants (product_id, merchant_id, title, options, price, stock, sku, sort) SELECT ?, merchant_id, title, options, price, 0, sku, sort FROM product_variants WHERE product_id = ?', [r.insertId, id]);
      await c.query("INSERT INTO product_images (product_id, merchant_id, url, file_key, sort) SELECT ?, merchant_id, url, '', sort FROM product_images WHERE product_id = ?", [r.insertId, id]);
      return r.insertId;
    });
    return ok('Duplicated');
  });
  if (newId) { await flash('Duplicated as a draft with 0 stock'); refresh(); redirect('/products/' + newId); }
  return res;
}

export async function deleteProductsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await guard(async () => {
    const s = await requireStore();
    const list = ids(fd);
    if (!list.length) return fail('Select products first.');
    const imgs = await q<{ file_key: string; url: string }>('SELECT file_key, url FROM product_images WHERE merchant_id = ? AND product_id IN (?)', [s.id, list]);
    const r = await exec('DELETE FROM products WHERE merchant_id = ? AND id IN (?)', [s.id, list]);
    for (const i of imgs) { const shared = await q('SELECT 1 FROM product_images WHERE url = ? LIMIT 1', [i.url]); if (!shared.length) await deleteFile(i.file_key); }
    await activity(s.id, `Deleted ${r.affectedRows} product(s)`);
    refresh();
    return ok(`Deleted ${r.affectedRows} product${r.affectedRows === 1 ? '' : 's'}`);
  });
  if (res?.ok && String(fd.get('back') || '') === '1') { await flash(res.ok); redirect('/products'); }
  return res;
}

export async function bulkProductsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const list = ids(fd), op = str(fd, 'op', 20);
    if (!list.length) return fail('Select products first.');
    if (op === 'active' || op === 'draft') {
      const r = await exec('UPDATE products SET status = ? WHERE merchant_id = ? AND id IN (?)', [op, s.id, list]);
      refresh(); return ok(`${r.affectedRows} product(s) set to ${op}`);
    }
    if (op === 'category') {
      const cat = int(fd, 'category_id');
      if (cat && !(await q('SELECT 1 FROM categories WHERE id = ? AND merchant_id = ?', [cat, s.id])).length) return fail('Category not found.');
      const r = await exec('UPDATE products SET category_id = ? WHERE merchant_id = ? AND id IN (?)', [cat || null, s.id, list]);
      refresh(); return ok(`Category changed for ${r.affectedRows} product(s)`);
    }
    return fail('Unknown action.');
  });
}

/* ---------- Bulk edit (spreadsheet) ---------- */
type BulkRow = { id: number; status?: string; category_id?: number | null; compare_at?: number; cost?: number; variants?: { id: number; price?: number; stock?: number; sku?: string }[] };
export async function bulkEditAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const rows = json<BulkRow[]>(fd, 'rows', []).slice(0, 500);
    if (!rows.length) return fail('Nothing changed.');
    const cats = new Set((await q<{ id: number }>('SELECT id FROM categories WHERE merchant_id = ?', [s.id])).map((c) => c.id));
    let n = 0;
    await tx(async (c) => {
      for (const r of rows) {
        const set: Record<string, unknown> = {};
        if (r.status === 'active' || r.status === 'draft') set.status = r.status;
        if (r.category_id !== undefined) set.category_id = r.category_id && cats.has(Number(r.category_id)) ? Number(r.category_id) : null;
        if (r.compare_at !== undefined) set.compare_at = Math.max(0, Math.round(Number(r.compare_at) || 0));
        if (r.cost !== undefined) set.cost = Math.max(0, Math.round(Number(r.cost) || 0));
        if (Object.keys(set).length) { const [u] = await c.query<ResultSetHeader>('UPDATE products SET ? WHERE id = ? AND merchant_id = ?', [set, r.id, s.id]); n += u.affectedRows ? 1 : 0; }
        for (const v of r.variants || []) {
          const vs: Record<string, unknown> = {};
          if (v.price !== undefined) { const p = Math.round(Number(v.price)); if (!(p > 0)) throw new UserError('Prices must be above 0.'); vs.price = p; }
          if (v.stock !== undefined) vs.stock = Math.max(0, Math.round(Number(v.stock) || 0));
          if (v.sku !== undefined) vs.sku = String(v.sku).slice(0, 60);
          if (Object.keys(vs).length) await c.query('UPDATE product_variants SET ? WHERE id = ? AND product_id = ? AND merchant_id = ?', [vs, v.id, r.id, s.id]);
        }
        // Product "from" price = lowest variant price
        await c.query('UPDATE products p SET price = (SELECT MIN(price) FROM product_variants WHERE product_id = p.id) WHERE p.id = ? AND p.merchant_id = ? AND EXISTS (SELECT 1 FROM product_variants WHERE product_id = p.id)', [r.id, s.id]);
      }
    });
    await activity(s.id, `Bulk edited ${rows.length} product(s)`);
    refresh();
    return ok(`Saved changes to ${rows.length} product${rows.length === 1 ? '' : 's'}`);
  });
}

/* ---------- CSV import ---------- */
export async function importProductsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const f = fd.get('file');
    if (!(f instanceof File) || !f.size) return fail('Choose a CSV file.');
    if (f.size > 2 * 1024 * 1024) return fail('CSV is over 2 MB.');
    const rows = parseCsv(await f.text());
    const head = (rows.shift() || []).map((h) => h.trim().toLowerCase());
    const col = (r: string[], n: string) => (head.indexOf(n) >= 0 ? (r[head.indexOf(n)] || '').trim() : '');
    if (!head.includes('name') || !head.includes('price')) return fail('The CSV needs at least Name and Price columns.');
    if (rows.length > 1000) return fail('Up to 1,000 rows at a time.');
    const cats = await q<{ id: number; name: string }>('SELECT id, name FROM categories WHERE merchant_id = ?', [s.id]);
    let n = 0, skipped = 0;
    await tx(async (c) => {
      for (const r of rows) {
        const name = col(r, 'name').slice(0, 150), price = Math.round(Number(col(r, 'price').replace(/[^\d.]/g, '')));
        if (!name || !(price > 0)) { skipped++; continue; }
        const cat = cats.find((x) => x.name.toLowerCase() === col(r, 'category').toLowerCase());
        const video = parseVideo(col(r, 'video'));
        const [ins] = await c.query<ResultSetHeader>('INSERT INTO products SET ?', [{ merchant_id: s.id, name, slug: await uniqueSlug(c, s.id, name, 0), description: col(r, 'description').slice(0, 20000), category_id: cat?.id || null, price, compare_at: Math.round(Number(col(r, 'compare at')) || 0), cost: Math.round(Number(col(r, 'cost')) || 0), sku: col(r, 'sku').slice(0, 60), status: col(r, 'status').toLowerCase() === 'draft' ? 'draft' : 'active', options: '[]', video_url: video?.url || null }]);
        await c.query('INSERT INTO product_variants (product_id, merchant_id, title, options, price, stock, sku) VALUES (?, ?, ?, ?, ?, ?, ?)', [ins.insertId, s.id, 'Default', '{}', price, Math.max(0, Math.round(Number(col(r, 'stock')) || 0)), col(r, 'sku').slice(0, 60)]);
        n++;
      }
    });
    await activity(s.id, `Imported ${n} product(s)`);
    refresh();
    return n ? ok(`Imported ${n} product${n === 1 ? '' : 's'}` + (skipped ? ` · ${skipped} row(s) skipped (missing name or price)` : '')) : fail('No valid rows found.');
  });
}
