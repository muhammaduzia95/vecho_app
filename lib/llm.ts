import 'server-only';

/* Calls the AI provider chosen in Admin → AI. Keys never reach the browser. */
export type Provider = 'anthropic' | 'openai';
export { DEFAULT_MODEL } from './llm-defaults';
import { DEFAULT_MODEL } from './llm-defaults';

export const DEFAULT_PROMPTS = {
  desc: 'Write a product description for {product} sold by {store} at {price}.\nCategory: {category}\nOptions: {options}\nMerchant notes: {notes}\nAlso mention: {extra}\nLanguage: {language}. Tone: {tone}.\nShort description: 3–5 short bullet points with the key highlights (fabric, fit, use, care), each starting with "• ".\nLong description: 2–3 short paragraphs a customer can read before buying. Mention Cash on Delivery across Pakistan once.',
  seo: 'Write SEO for the product page of {product} ({price}) on {store}, an online store in Pakistan.\nCategory: {category}\nNotes: {notes}\nPage title: max 60 characters. Meta description: max 155 characters. Meta tags: 6–10 comma-separated search keywords people in Pakistan would type (English, can include Roman Urdu).',
  caption: 'Write one Instagram/Facebook caption for {product} ({price}) from {store}.\nNotes: {notes}\nAlso mention: {extra}\nLanguage: {language}. Tone: {tone}. Under 60 words, mention ordering on WhatsApp or the link in bio, end with 4–6 hashtags.',
};
export type Prompts = typeof DEFAULT_PROMPTS;
export const SYSTEM = 'You write short, honest ecommerce copy for small online stores in Pakistan. Never invent facts (materials, sizes, guarantees, discounts) that are not given. Prices are in Pakistani Rupees written like "Rs 2,990". Reply with the requested text only, no preamble, no markdown headings.';

export async function callLLM(o: { provider: Provider; key: string; model?: string; prompt: string; maxTokens?: number }): Promise<string> {
  const model = o.model || DEFAULT_MODEL[o.provider];
  const signal = AbortSignal.timeout(45000);
  if (o.provider === 'openai') {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + o.key },
      body: JSON.stringify({ model, max_tokens: o.maxTokens || 700, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: o.prompt }] }),
    });
    if (!r.ok) throw new Error(r.status === 401 ? 'The AI key was rejected.' : 'AI request failed (' + r.status + ').');
    const j = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    return (j.choices?.[0]?.message?.content || '').trim();
  }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': o.key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: o.maxTokens || 700, system: SYSTEM, messages: [{ role: 'user', content: o.prompt }] }),
  });
  if (!r.ok) throw new Error(r.status === 401 ? 'The AI key was rejected.' : 'AI request failed (' + r.status + ').');
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  return (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
}
