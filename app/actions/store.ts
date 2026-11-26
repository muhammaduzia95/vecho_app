'use server';
import { revalidatePath } from 'next/cache';
import type { ResultSetHeader } from 'mysql2/promise';
import { requireStore } from '@/lib/auth';
import { exec, one, q, tx } from '@/lib/db';
import { getSettings, setSettings, DEFAULTS } from '@/lib/settings';
import { saveFile } from '@/lib/storage';
import { ABOUT_TEMPLATE, cleanSections } from '@/lib/sections';
import { redirect } from 'next/navigation';
import { flash } from '@/lib/action';
import { parseVideo } from '@/lib/video';
import { fetchVideoMeta } from '@/lib/oembed';
import { slugify } from '@/lib/format';
import { activity, bool, fail, guard, int, json, ok, str, UserError, type ActionState } from '@/lib/action';

/* ---------- Menus ---------- */
type MenuItem = { label: string; type: string; ref: string; child: boolean };
const TYPES = ['home', 'all', 'category', 'page', 'product', 'url'];
export async function saveMenuAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const menu = str(fd, 'menu') === 'footer' ? 'footer' : 'header';
    const items = json<MenuItem[]>(fd, 'items', []).slice(0, 60);
    const cats = new Set((await q<{ id: number }>('SELECT id FROM categories WHERE merchant_id = ?', [s.id])).map((x) => String(x.id)));
    const pages = new Set((await q<{ slug: string }>('SELECT slug FROM store_pages WHERE merchant_id = ?', [s.id])).map((x) => x.slug));
    const prods = new Set((await q<{ id: number }>('SELECT id FROM products WHERE merchant_id = ?', [s.id])).map((x) => String(x.id)));
    for (const [i, it] of items.entries()) {
      it.label = String(it.label || '').trim().slice(0, 60); it.ref = String(it.ref || '').trim().slice(0, 500);
      if (!it.label) return fail(`Item ${i + 1} needs a name.`);
      if (!TYPES.includes(it.type)) return fail(`Item “${it.label}” has an unknown link.`);
      if (it.type === 'category' && !cats.has(it.ref)) return fail(`Choose a category for “${it.label}”.`);
      if (it.type === 'page' && !pages.has(it.ref)) return fail(`Choose a page for “${it.label}”.`);
      if (it.type === 'product' && !prods.has(it.ref)) return fail(`Choose a product for “${it.label}”.`);
      if (it.type === 'url' && !/^(https?:\/\/[^\s]+|\/[^\s]*)$/.test(it.ref)) return fail(`“${it.label}”: enter a link starting with https:// or /`);
      if (it.child && (i === 0 || menu === 'footer')) it.child = false;
    }
    await tx(async (c) => {
      await c.query('DELETE FROM menu_items WHERE merchant_id = ? AND menu = ?', [s.id, menu]);
      let parent: number | null = null;
      for (const [i, it] of items.entries()) {
        const [r]: [ResultSetHeader, unknown] = await c.query<ResultSetHeader>('INSERT INTO menu_items (merchant_id, menu, parent_id, label, link_type, link_ref, sort) VALUES (?, ?, ?, ?, ?, ?, ?)', [s.id, menu, it.child ? parent : null, it.label, it.type, it.ref, i]);
        if (!it.child) parent = r.insertId;
      }
    });
    revalidatePath('/menus');
    return ok((menu === 'header' ? 'Main menu' : 'Footer menu') + ' saved');
  });
}

/* ---------- Reviews ---------- */
export async function reviewOpAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), op = str(fd, 'op', 10);
    if (op === 'approved' || op === 'hidden' || op === 'pending') await exec('UPDATE reviews SET status = ? WHERE id = ? AND merchant_id = ?', [op, id, s.id]);
    else if (op === 'delete') await exec('DELETE FROM reviews WHERE id = ? AND merchant_id = ?', [id, s.id]);
    else if (op === 'reply') await exec('UPDATE reviews SET reply = ? WHERE id = ? AND merchant_id = ?', [str(fd, 'reply', 1000) || null, id, s.id]);
    else return fail('Unknown action.');
    revalidatePath('/reviews'); revalidatePath('/', 'layout');
    return ok({ approved: 'Review published', hidden: 'Review hidden', pending: 'Moved back to pending', delete: 'Review deleted', reply: 'Reply saved' }[op]!);
  });
}
export async function bulkApproveAction(): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const r = await exec("UPDATE reviews SET status = 'approved' WHERE merchant_id = ? AND status = 'pending'", [s.id]);
    revalidatePath('/reviews'); revalidatePath('/', 'layout');
    return ok(`${r.affectedRows} review${r.affectedRows === 1 ? '' : 's'} published`);
  });
}
export async function addReviewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const pid = int(fd, 'product_id'), rating = int(fd, 'rating', 1, 5), name = str(fd, 'name', 80);
    if (!name) return fail('Enter the customer’s name.');
    if (pid && !(await one('SELECT id FROM products WHERE id = ? AND merchant_id = ?', [pid, s.id]))) return fail('Product not found.');
    await exec("INSERT INTO reviews (merchant_id, product_id, name, city, rating, body, status, source) VALUES (?, ?, ?, ?, ?, ?, 'approved', 'manual')", [s.id, pid || null, name, str(fd, 'city', 60), rating, str(fd, 'body', 2000)]);
    revalidatePath('/reviews');
    return ok('Review added');
  });
}
export async function saveReviewSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    await setSettings(s.id, 'reviews', { enabled: bool(fd, 'enabled'), autoApprove: bool(fd, 'autoApprove'), onlyBuyers: bool(fd, 'onlyBuyers'), showOnHome: bool(fd, 'showOnHome') });
    revalidatePath('/reviews');
    return ok('Review settings saved');
  });
}

/* ---------- Social videos & profiles ---------- */
export async function addVideoAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const v = parseVideo(str(fd, 'url', 500));
    if (!v) return fail('Paste a YouTube, Instagram, TikTok or Facebook video link.');
    const n = await one<{ n: number }>('SELECT COUNT(*) AS n FROM social_videos WHERE merchant_id = ?', [s.id]);
    if (Number(n?.n) >= 30) return fail('Up to 30 videos. Remove one first.');
    if (await one('SELECT id FROM social_videos WHERE merchant_id = ? AND url = ?', [s.id, v.url])) return fail('This video is already added.');
    const pid = int(fd, 'product_id');
    if (pid && !(await one('SELECT id FROM products WHERE id = ? AND merchant_id = ?', [pid, s.id]))) return fail('Product not found.');
    const meta = await fetchVideoMeta(v.platform, v.url);
    await exec('INSERT INTO social_videos (merchant_id, platform, url, title, thumbnail_url, author, product_id, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [s.id, v.platform, v.url, str(fd, 'title', 120) || meta?.title || '', meta?.thumbnail || null, meta?.author || '', pid || null, Number(n?.n || 0)]);
    revalidatePath('/videos');
    return ok(meta ? 'Video added with its title and thumbnail' : 'Video added');
  });
}
export async function videoOpAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), op = str(fd, 'op', 10);
    if (op === 'toggle') await exec('UPDATE social_videos SET visible = 1 - visible WHERE id = ? AND merchant_id = ?', [id, s.id]);
    else if (op === 'delete') await exec('DELETE FROM social_videos WHERE id = ? AND merchant_id = ?', [id, s.id]);
    else if (op === 'edit') {
      const pid = int(fd, 'product_id');
      if (pid && !(await one('SELECT id FROM products WHERE id = ? AND merchant_id = ?', [pid, s.id]))) return fail('Product not found.');
      await exec('UPDATE social_videos SET title = ?, product_id = ? WHERE id = ? AND merchant_id = ?', [str(fd, 'title', 120), pid || null, id, s.id]);
    } else if (op === 'refresh') {
      const v = await one<{ platform: string; url: string }>('SELECT platform, url FROM social_videos WHERE id = ? AND merchant_id = ?', [id, s.id]);
      const meta = v ? await fetchVideoMeta(v.platform, v.url) : null;
      if (!meta) return fail('Couldn’t fetch details for this video. Instagram needs Vecho’s Meta token; private videos can’t be read.');
      await exec("UPDATE social_videos SET title = IF(title = '', ?, title), thumbnail_url = ?, author = ? WHERE id = ?", [meta.title, meta.thumbnail || null, meta.author, id]);
    } else if (op === 'up' || op === 'down') {
      const all = await q<{ id: number }>('SELECT id FROM social_videos WHERE merchant_id = ? ORDER BY sort, id', [s.id]);
      const i = all.findIndex((x) => x.id === id), j = op === 'up' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= all.length) return ok('');
      [all[i], all[j]] = [all[j], all[i]];
      for (const [k, x] of all.entries()) await exec('UPDATE social_videos SET sort = ? WHERE id = ?', [k, x.id]);
    } else return fail('Unknown action.');
    revalidatePath('/videos');
    return ok({ toggle: 'Video updated', delete: 'Video removed', edit: 'Video saved', refresh: 'Video details updated', up: 'Order updated', down: 'Order updated' }[op]!);
  });
}
export async function saveSocialAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const HOST: Record<string, RegExp> = { instagram: /(^|\.)instagram\.com$/, facebook: /(^|\.)(facebook|fb)\.com$/, tiktok: /(^|\.)tiktok\.com$/, youtube: /(^|\.)(youtube\.com|youtu\.be)$/ };
    const out: Record<string, string> = {};
    for (const k of Object.keys(HOST)) {
      let v = str(fd, k, 300);
      if (!v) { out[k] = ''; continue; }
      if (/^@?[\w.]{2,30}$/.test(v) && k !== 'facebook') v = { instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/@', youtube: 'https://www.youtube.com/@' }[k as 'instagram'] + v.replace(/^@/, '');
      if (!/^https?:\/\//.test(v)) v = 'https://' + v;
      try { const u = new URL(v); if (!HOST[k].test(u.hostname)) throw new Error(); out[k] = u.toString(); }
      catch { return fail(`That ${k === 'youtube' ? 'YouTube' : k.charAt(0).toUpperCase() + k.slice(1)} link doesn’t look right.`); }
    }
    await setSettings(s.id, 'social', { ...out, showVideos: bool(fd, 'showVideos'), videosTitle: str(fd, 'videosTitle', 60) || DEFAULTS.social.videosTitle });
    revalidatePath('/videos');
    return ok('Social profiles saved');
  });
}

/* ---------- Pages (page builder) ---------- */
export async function uploadSectionImageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const f = fd.get('file');
    if (!(f instanceof File)) return fail('Choose an image.');
    try { const r = await saveFile(s.id, 'pages', f, { maxMb: 5 }); return ok('Image uploaded', r); }
    catch (e) { throw new UserError((e as Error).message); }
  });
}
export async function savePageBuilderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), title = str(fd, 'title', 120);
    if (!title) return fail('Enter a page title.');
    const sections = cleanSections(json<unknown>(fd, 'sections', []));
    const r = await exec("UPDATE store_pages SET title = ?, sections = ?, visible = ? WHERE id = ? AND merchant_id = ? AND kind = 'page'", [title, JSON.stringify(sections), bool(fd, 'visible') ? 1 : 0, id, s.id]);
    if (!r.affectedRows) return fail('Page not found.');
    await activity(s.id, 'Edited page ' + title);
    revalidatePath('/pages'); revalidatePath('/pages/' + id);
    return ok('Page saved');
  });
}
export async function createPageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = 0;
  const res = await guard(async () => {
    const s = await requireStore();
    const title = str(fd, 'title', 120);
    if (!title) return fail('Enter a title.');
    let slug = slugify(title).slice(0, 80);
    if (['products', 'collections', 'cart', 'checkout', 'policy', 'policies', 'account', 'search', 'contact', 'orders', 'track', 'pages', 'api', 'files'].includes(slug)) slug += '-page';
    for (let i = 2; await one('SELECT id FROM store_pages WHERE merchant_id = ? AND slug = ?', [s.id, slug]); i++) slug = slugify(title).slice(0, 75) + '-' + i;
    const tpl = str(fd, 'template', 20);
    const sections = tpl === 'about' ? ABOUT_TEMPLATE() : tpl === 'faq' ? cleanSections([{ type: 'faq', on: true, data: {} }]) : cleanSections([{ type: 'text', on: true, data: { heading: title } }]);
    const r = await exec("INSERT INTO store_pages (merchant_id, kind, slug, title, body, sections, visible) VALUES (?, 'page', ?, ?, '', ?, 1)", [s.id, slug, title, JSON.stringify(sections)]);
    id = r.insertId;
    return ok('Page created');
  });
  if (id) { await flash('Page created. Add and edit sections below'); revalidatePath('/pages'); redirect('/pages/' + id); }
  return res;
}

/* ---------- Pages ---------- */
export async function savePageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), title = str(fd, 'title', 120);
    if (!title) return fail('Enter a title.');
    if (id) {
      const r = await exec("UPDATE store_pages SET title = ?, body = ?, visible = ? WHERE id = ? AND merchant_id = ? AND kind = 'page'", [title, str(fd, 'body', 30000), bool(fd, 'visible') ? 1 : 0, id, s.id]);
      if (!r.affectedRows) return fail('Page not found.');
    } else {
      let slug = slugify(title).slice(0, 80);
      if (['products', 'collections', 'cart', 'checkout', 'policy', 'account', 'search'].includes(slug)) slug += '-page';
      for (let i = 2; await one('SELECT id FROM store_pages WHERE merchant_id = ? AND slug = ?', [s.id, slug]); i++) slug = slugify(title).slice(0, 75) + '-' + i;
      await exec("INSERT INTO store_pages (merchant_id, kind, slug, title, body, visible) VALUES (?, 'page', ?, ?, ?, ?)", [s.id, slug, title, str(fd, 'body', 30000), bool(fd, 'visible') ? 1 : 0]);
    }
    revalidatePath('/pages');
    return ok('Page saved');
  });
}
export async function deletePageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const p = await one<{ slug: string }>("SELECT slug FROM store_pages WHERE id = ? AND merchant_id = ? AND kind = 'page'", [int(fd, 'id'), s.id]);
    if (!p) return fail('Page not found.');
    await exec('DELETE FROM store_pages WHERE id = ?', [int(fd, 'id')]);
    await exec("DELETE FROM menu_items WHERE merchant_id = ? AND link_type = 'page' AND link_ref = ?", [s.id, p.slug]);
    revalidatePath('/pages');
    return ok('Page deleted');
  });
}

/* ---------- Store design ---------- */
type Section = { key: string; name: string; on: boolean };
export async function saveThemeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const color = str(fd, 'color', 7);
    if (!/^#[0-9a-f]{6}$/i.test(color)) return fail('Choose a colour.');
    const cur = await getSettings(s.id, 'theme');
    const upload = async (k: string, folder: string) => { const f = fd.get(k); if (f instanceof File && f.size) { try { return (await saveFile(s.id, folder, f, { maxMb: 5 })).url; } catch (e) { throw new UserError((e as Error).message); } } return null; };
    const logo = bool(fd, 'removeLogo') ? '' : (await upload('logo', 'brand')) ?? cur.logo;
    const heroImage = bool(fd, 'removeHero') ? '' : (await upload('heroImage', 'brand')) ?? cur.heroImage;
    const keys = new Set(DEFAULTS.theme.sections.map((x) => x.key));
    const secs = json<Section[]>(fd, 'sections', cur.sections).filter((x) => keys.has(x.key)).map((x) => ({ key: x.key, name: DEFAULTS.theme.sections.find((d) => d.key === x.key)!.name, on: !!x.on }));
    DEFAULTS.theme.sections.forEach((d) => { if (!secs.some((x) => x.key === d.key)) secs.push(d); });
    await setSettings(s.id, 'theme', {
      color, font: ['Inter', 'Poppins', 'Lora', 'Montserrat', 'Noto Nastaliq Urdu'].includes(str(fd, 'font')) ? str(fd, 'font') : 'Inter', radius: [0, 6, 12].includes(int(fd, 'radius')) ? int(fd, 'radius') : 12,
      marquee: json<string[]>(fd, 'marquee', cur.marquee).map((x) => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 10),
      logo, heroImage, announcement: str(fd, 'announcement', 120), heroTitle: str(fd, 'heroTitle', 80), heroText: str(fd, 'heroText', 160), heroButton: str(fd, 'heroButton', 30) || 'Shop now', sections: secs,
    });
    await activity(s.id, 'Published store design');
    revalidatePath('/store'); revalidatePath('/');
    return ok('Store design published');
  });
}

/* ---------- Contact messages ---------- */
export async function messageOpAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    const id = int(fd, 'id'), op = str(fd, 'op', 10);
    if (op === 'read') await exec('UPDATE contact_messages SET is_read = 1 - is_read WHERE id = ? AND merchant_id = ?', [id, s.id]);
    else if (op === 'delete') await exec('DELETE FROM contact_messages WHERE id = ? AND merchant_id = ?', [id, s.id]);
    else if (op === 'allread') await exec('UPDATE contact_messages SET is_read = 1 WHERE merchant_id = ?', [s.id]);
    else return fail('Unknown action.');
    revalidatePath('/messages'); revalidatePath('/', 'layout');
    return ok(op === 'delete' ? 'Message deleted' : 'Updated');
  });
}
