import 'server-only';
import { instagramToken } from './ai';

/* Fetches title, author and thumbnail for a pasted video link (YouTube, TikTok; Instagram with a Meta token). */
export type VideoMeta = { title: string; author: string; thumbnail: string };
export async function fetchVideoMeta(platform: string, url: string): Promise<VideoMeta | null> {
  let api = '';
  if (platform === 'youtube') api = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url);
  else if (platform === 'tiktok') api = 'https://www.tiktok.com/oembed?url=' + encodeURIComponent(url);
  else if (platform === 'instagram') { const t = await instagramToken(); if (t) api = 'https://graph.facebook.com/v21.0/instagram_oembed?omitscript=true&url=' + encodeURIComponent(url) + '&access_token=' + encodeURIComponent(t); }
  if (!api) return null;
  try {
    const r = await fetch(api, { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } });
    if (!r.ok) return null;
    const j = (await r.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    const thumb = String(j.thumbnail_url || '');
    return { title: String(j.title || '').slice(0, 120), author: String(j.author_name || '').slice(0, 120), thumbnail: /^https:\/\//.test(thumb) ? thumb.slice(0, 500) : '' };
  } catch { return null; }
}
