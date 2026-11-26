/* Page-builder section library, shared by the dashboard editor and the storefront.
   A page is a list of sections: { id, type, on, data }. Merchants turn any section on/off and reorder them. */

export type FieldKind = 'text' | 'textarea' | 'image' | 'url' | 'select' | 'number' | 'list';
export type Field = { key: string; label: string; kind: FieldKind; help?: string; options?: [string, string][]; fields?: Field[]; max?: number };
export type SectionDef = { type: string; name: string; desc: string; fields: Field[]; defaults: Record<string, unknown> };
export type Section = { id: string; type: string; on: boolean; data: Record<string, unknown> };

const heading = (d = ''): Field => ({ key: 'heading', label: 'Heading', kind: 'text', help: d });
const btn: Field[] = [{ key: 'buttonText', label: 'Button text', kind: 'text' }, { key: 'buttonLink', label: 'Button link', kind: 'url', help: 'e.g. /collections/all or https://…' }];

export const SECTION_LIBRARY: SectionDef[] = [
  { type: 'hero', name: 'Hero image', desc: 'Big image with heading and button', fields: [{ key: 'image', label: 'Image', kind: 'image' }, heading(), { key: 'text', label: 'Text', kind: 'textarea' }, ...btn, { key: 'height', label: 'Height', kind: 'select', options: [['md', 'Medium'], ['lg', 'Large'], ['sm', 'Small']] }], defaults: { heading: 'Our story', text: '', buttonText: 'Shop now', buttonLink: '/collections/all', height: 'md' } },
  { type: 'imageText', name: 'Image + text', desc: 'Photo beside a block of text', fields: [{ key: 'image', label: 'Image', kind: 'image' }, heading(), { key: 'text', label: 'Text', kind: 'textarea' }, { key: 'imageSide', label: 'Image side', kind: 'select', options: [['left', 'Left'], ['right', 'Right']] }, ...btn], defaults: { heading: 'Who we are', text: 'Tell customers who you are and why you started.', imageSide: 'left' } },
  { type: 'text', name: 'Text block', desc: 'Heading and paragraphs', fields: [heading(), { key: 'text', label: 'Text', kind: 'textarea', help: 'Start lines with • for bullets' }, { key: 'align', label: 'Alignment', kind: 'select', options: [['left', 'Left'], ['center', 'Center']] }], defaults: { heading: '', text: '', align: 'left' } },
  { type: 'slider', name: 'Image slider', desc: 'Slides that move automatically', fields: [{ key: 'slides', label: 'Slides', kind: 'list', max: 8, fields: [{ key: 'image', label: 'Image', kind: 'image' }, heading(), { key: 'text', label: 'Text', kind: 'text' }, { key: 'link', label: 'Link', kind: 'url' }] }], defaults: { slides: [] } },
  { type: 'gallery', name: 'Photo gallery', desc: 'Grid of photos', fields: [heading(), { key: 'images', label: 'Photos', kind: 'list', max: 12, fields: [{ key: 'image', label: 'Image', kind: 'image' }, { key: 'caption', label: 'Caption', kind: 'text' }] }], defaults: { heading: '', images: [] } },
  { type: 'features', name: 'Features', desc: 'Three or four reasons to buy', fields: [heading(), { key: 'items', label: 'Items', kind: 'list', max: 6, fields: [{ key: 'title', label: 'Title', kind: 'text' }, { key: 'text', label: 'Text', kind: 'text' }] }], defaults: { heading: 'Why shop with us', items: [{ title: 'Cash on Delivery', text: 'Pay when your order arrives.' }, { title: 'Nationwide delivery', text: 'We deliver all over Pakistan.' }, { title: 'Easy exchanges', text: 'Message us on WhatsApp.' }] } },
  { type: 'stats', name: 'Numbers', desc: 'Highlights like “5,000+ orders”', fields: [{ key: 'items', label: 'Numbers', kind: 'list', max: 4, fields: [{ key: 'value', label: 'Number', kind: 'text' }, { key: 'label', label: 'Label', kind: 'text' }] }], defaults: { items: [] } },
  { type: 'quotes', name: 'Customer quotes', desc: 'Quotes you add yourself', fields: [heading(), { key: 'items', label: 'Quotes', kind: 'list', max: 6, fields: [{ key: 'quote', label: 'Quote', kind: 'textarea' }, { key: 'name', label: 'Name', kind: 'text' }] }], defaults: { heading: 'What customers say', items: [] } },
  { type: 'reviews', name: 'Product reviews', desc: 'Your best published reviews (automatic)', fields: [heading(), { key: 'count', label: 'How many', kind: 'number' }], defaults: { heading: 'Customer reviews', count: 6 } },
  { type: 'faq', name: 'FAQ', desc: 'Questions and answers', fields: [heading(), { key: 'items', label: 'Questions', kind: 'list', max: 15, fields: [{ key: 'q', label: 'Question', kind: 'text' }, { key: 'a', label: 'Answer', kind: 'textarea' }] }], defaults: { heading: 'Questions', items: [{ q: 'Do you offer Cash on Delivery?', a: 'Yes, all over Pakistan.' }] } },
  { type: 'cta', name: 'Call to action', desc: 'Coloured banner with a button', fields: [heading(), { key: 'text', label: 'Text', kind: 'text' }, ...btn], defaults: { heading: 'New arrivals are in', text: '', buttonText: 'Shop now', buttonLink: '/collections/all' } },
  { type: 'video', name: 'Video', desc: 'One YouTube, Instagram or TikTok video', fields: [heading(), { key: 'url', label: 'Video link', kind: 'url' }, { key: 'text', label: 'Text', kind: 'textarea' }], defaults: { heading: '', url: '', text: '' } },
  { type: 'socialVideos', name: 'Social videos', desc: 'Your videos from Social videos (automatic)', fields: [heading()], defaults: { heading: 'Watch us on social' } },
  { type: 'products', name: 'Products', desc: 'Best sellers, new arrivals or a category', fields: [heading(), { key: 'source', label: 'Show', kind: 'select', options: [['bestsellers', 'Best sellers'], ['new', 'New arrivals'], ['sale', 'On sale'], ['category', 'A category']] }, { key: 'category', label: 'Category (if “A category”)', kind: 'text', help: 'Category link name, e.g. women' }, { key: 'count', label: 'How many', kind: 'number' }], defaults: { heading: 'Best sellers', source: 'bestsellers', category: '', count: 8 } },
  { type: 'categories', name: 'Categories', desc: 'Your categories with images (automatic)', fields: [heading()], defaults: { heading: 'Shop by category' } },
  { type: 'marquee', name: 'Scrolling text', desc: 'A moving strip of short messages', fields: [{ key: 'items', label: 'Messages', kind: 'list', max: 8, fields: [{ key: 'text', label: 'Text', kind: 'text' }] }], defaults: { items: [{ text: 'Cash on Delivery all over Pakistan' }, { text: 'Easy exchanges' }] } },
  { type: 'team', name: 'Team', desc: 'People behind the store', fields: [heading(), { key: 'members', label: 'People', kind: 'list', max: 8, fields: [{ key: 'image', label: 'Photo', kind: 'image' }, { key: 'name', label: 'Name', kind: 'text' }, { key: 'role', label: 'Role', kind: 'text' }] }], defaults: { heading: 'Meet the team', members: [] } },
  { type: 'contact', name: 'Contact details', desc: 'Your phone, WhatsApp and address (automatic)', fields: [heading()], defaults: { heading: 'Get in touch' } },
  { type: 'map', name: 'Map', desc: 'Google Map of your shop or city', fields: [heading(), { key: 'query', label: 'Address or place', kind: 'text', help: 'e.g. Liberty Market, Lahore' }], defaults: { heading: 'Find us', query: '' } },
  { type: 'spacer', name: 'Spacer', desc: 'Empty space between sections', fields: [{ key: 'size', label: 'Size', kind: 'select', options: [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']] }], defaults: { size: 'md' } },
];
export const sectionDef = (t: string) => SECTION_LIBRARY.find((d) => d.type === t);
export const newSection = (type: string): Section => ({ id: Math.random().toString(36).slice(2, 10), type, on: true, data: structuredClone(sectionDef(type)?.defaults || {}) });

/** Starting sections for the About page. */
export const ABOUT_TEMPLATE = (): Section[] => [newSection('hero'), newSection('imageText'), newSection('features'), newSection('reviews')];

/** Clean what the browser sends: known types and fields only, strings trimmed. */
export function cleanSections(raw: unknown): Section[] {
  if (!Array.isArray(raw)) return [];
  const str = (v: unknown, max: number) => String(v ?? '').slice(0, max);
  const cleanField = (f: Field, v: unknown): unknown => {
    if (f.kind === 'list') return Array.isArray(v) ? v.slice(0, f.max || 10).map((row) => Object.fromEntries((f.fields || []).map((sf) => [sf.key, cleanField(sf, (row as Record<string, unknown>)?.[sf.key])]))) : [];
    if (f.kind === 'number') return Math.max(1, Math.min(24, Math.round(Number(v) || 0))) || 6;
    if (f.kind === 'url' || f.kind === 'image') { const u = str(v, 500).trim(); return /^(https?:\/\/|\/)/.test(u) && !/^\/\//.test(u) ? u : ''; }
    if (f.kind === 'select') { const x = str(v, 40); return f.options?.some((o) => o[0] === x) ? x : f.options?.[0]?.[0] || ''; }
    return str(v, f.kind === 'textarea' ? 5000 : 200);
  };
  return raw.slice(0, 30).flatMap((s) => {
    const r = s as Partial<Section>;
    const def = sectionDef(String(r.type));
    if (!def) return [];
    const data = Object.fromEntries(def.fields.map((f) => [f.key, cleanField(f, (r.data || {})[f.key])]));
    return [{ id: str(r.id, 20).replace(/[^\w-]/g, '') || Math.random().toString(36).slice(2, 10), type: def.type, on: !!r.on, data }];
  });
}
