'use server';
import { requireStore } from '@/lib/auth';
import { aiEnabled, aiGenerate } from '@/lib/ai';
import { getSettings, setSettings } from '@/lib/settings';
import { one } from '@/lib/db';
import { fail, guard, int, ok, str, type ActionState } from '@/lib/action';
import { rs } from '@/lib/format';

/** Monthly AI requests per plan (plans.ai_usage): None = not included. */
export async function aiLimit(usage: string) { return /none/i.test(usage) ? 0 : /high/i.test(usage) ? 1000 : 300; }

const LANG: Record<string, string> = { en: 'simple English', roman: 'Roman Urdu (Urdu written in English letters)', urdu: 'Urdu script' };
const TONE: Record<string, string> = { friendly: 'warm and friendly', premium: 'premium and elegant', bold: 'bold and energetic' };

export async function aiProductAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const s = await requireStore();
    if (!(await aiEnabled())) return fail('AI writing is coming soon.');
    const limit = await aiLimit(s.aiUsage);
    if (!limit) return fail('Product Studio is on the Grow and Scale plans. Upgrade in Plan & billing.');
    const month = new Date().toISOString().slice(0, 7);
    const use = await getSettings(s.id, 'ai');
    const used = use.month === month ? use.used : 0;
    if (used >= limit) return fail(`You’ve used all ${limit} AI writes this month.`);
    let name = str(fd, 'name', 150), notes = str(fd, 'description', 3000), price = int(fd, 'price'), opts = str(fd, 'options', 500), cat = str(fd, 'category', 80);
    const pid = int(fd, 'product_id');
    if (pid) {
      const p = await one<{ name: string; description: string | null; short_description: string | null; price: number; options: string | null; cat: string | null }>('SELECT p.name, p.description, p.short_description, p.price, p.options, c.name AS cat FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ? AND p.merchant_id = ?', [pid, s.id]);
      if (!p) return fail('Product not found.');
      name = p.name; notes = [p.short_description, p.description].filter(Boolean).join('\n'); price = p.price; cat = p.cat || '';
      try { opts = (JSON.parse(p.options || '[]') as { name: string; values: string[] }[]).map((o) => o.name + ': ' + o.values.join(', ')).join('; '); } catch { opts = ''; }
    }
    if (!name) return fail('Add a product title first.');
    const kind = str(fd, 'kind', 10);
    if (!['desc', 'seo', 'caption'].includes(kind)) return fail('Unknown tool.');
    const data = await aiGenerate(kind as 'desc' | 'seo' | 'caption', {
      product: name, price: rs(price), store: s.name, category: cat, options: opts, notes: notes.slice(0, 2500), extra: str(fd, 'extra', 300),
      language: LANG[str(fd, 'lang', 10)] || LANG.en, tone: TONE[str(fd, 'tone', 10)] || TONE.friendly,
    });
    await setSettings(s.id, 'ai', { used: used + 1, month });
    return ok('Written. Check it before saving', data);
  });
}
