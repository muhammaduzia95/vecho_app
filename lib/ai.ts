import 'server-only';
import { one } from './db';
import { decrypt } from './secret';
import { callLLM, DEFAULT_PROMPTS, type Prompts, type Provider } from './llm';

/* Product Studio AI. The provider, encrypted key and prompts are set by Vecho in Admin → AI & Studio. */
type AiCfg = { provider: Provider; model: string; keyEnc: string; prompts: Prompts; oembedEnc: string };

async function cfg(): Promise<AiCfg | null> {
  try {
    const r = await one<{ v: string }>("SELECT v FROM settings WHERE k = 'ai'");
    if (!r) return null;
    const a = JSON.parse(r.v) as Partial<AiCfg>;
    return { provider: a.provider === 'openai' ? 'openai' : 'anthropic', model: a.model || '', keyEnc: a.keyEnc || '', prompts: { ...DEFAULT_PROMPTS, ...(a.prompts || {}) }, oembedEnc: a.oembedEnc || '' };
  } catch { return null; }
}
export async function aiEnabled() { const c = await cfg(); return !!(c && c.keyEnc && decrypt(c.keyEnc)); }
export async function instagramToken() { const c = await cfg(); return c ? decrypt(c.oembedEnc) : ''; }

const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] || '–' : m));
const FORMAT: Record<keyof Prompts, string> = {
  desc: '\n\nReply in exactly this format, nothing else:\nSHORT:\n<bullet points, each starting with "• ">\nLONG:\n<the long description>',
  seo: '\n\nReply in exactly this format, nothing else:\nTITLE: <page title>\nDESC: <meta description>\nTAGS: <comma separated meta tags>',
  caption: '',
};

export async function aiGenerate(kind: keyof Prompts, vars: Record<string, string>) {
  const c = await cfg();
  const key = c ? decrypt(c.keyEnc) : '';
  if (!c || !key) throw new Error('AI is not set up yet.');
  const text = await callLLM({ provider: c.provider, key, model: c.model, prompt: fill(c.prompts[kind], vars) + FORMAT[kind], maxTokens: kind === 'desc' ? 900 : 400 });
  if (kind === 'desc') {
    const short = (text.match(/SHORT:\s*([\s\S]*?)\n\s*LONG:/i)?.[1] || '').trim();
    const long = (text.match(/LONG:\s*([\s\S]*)$/i)?.[1] || '').trim();
    return { short: short || '', long: long || text.trim() };
  }
  if (kind === 'seo') {
    return {
      title: (text.match(/TITLE:\s*(.+)/i)?.[1] || '').trim().slice(0, 70),
      desc: (text.match(/DESC:\s*(.+)/i)?.[1] || '').trim().slice(0, 160),
      tags: (text.match(/TAGS:\s*(.+)/i)?.[1] || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 15).join(', ').slice(0, 500),
    };
  }
  return { text };
}
