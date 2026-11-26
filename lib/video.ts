/* Video links: YouTube, Instagram, TikTok, Facebook. Shared by server and client. */
export type VideoInfo = { platform: 'youtube' | 'instagram' | 'tiktok' | 'facebook'; id: string; url: string; embed: string | null };

export function parseVideo(raw: string): VideoInfo | null {
  let u: URL;
  try { u = new URL(raw.trim().startsWith('http') ? raw.trim() : 'https://' + raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const h = u.hostname.replace(/^(www\.|m\.)/, '');
  const p = u.pathname;
  let m: RegExpMatchArray | null;
  if (h === 'youtu.be' && (m = p.match(/^\/([\w-]{6,})/))) return yt(m[1]);
  if (h === 'youtube.com' || h === 'music.youtube.com') {
    const v = u.searchParams.get('v');
    if (v && /^[\w-]{6,}$/.test(v)) return yt(v);
    if ((m = p.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/))) return yt(m[1]);
  }
  if (h === 'instagram.com' && (m = p.match(/^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/))) {
    const kind = m[1] === 'reels' ? 'reel' : m[1];
    return { platform: 'instagram', id: m[2], url: `https://www.instagram.com/${kind}/${m[2]}/`, embed: `https://www.instagram.com/${kind}/${m[2]}/embed` };
  }
  if (h === 'tiktok.com' && (m = p.match(/^\/@[\w.-]+\/video\/(\d+)/))) return { platform: 'tiktok', id: m[1], url: u.origin + p, embed: `https://www.tiktok.com/embed/v2/${m[1]}` };
  if ((h === 'vm.tiktok.com' || h === 'vt.tiktok.com') && (m = p.match(/^\/([\w]+)/))) return { platform: 'tiktok', id: m[1], url: `https://${h}/${m[1]}/`, embed: null };
  if ((h === 'facebook.com' || h === 'fb.watch') && p.length > 1) return { platform: 'facebook', id: p, url: u.toString(), embed: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.toString())}` };
  return null;
  function yt(id: string): VideoInfo { return { platform: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}`, embed: `https://www.youtube-nocookie.com/embed/${id}` }; }
}
export const PLATFORM_LABEL: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook' };
