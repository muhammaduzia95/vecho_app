import 'server-only';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

/* File uploads → Cloudflare R2 (S3 API, signed with AWS Signature V4, no SDK needed).
   Without R2 settings (local testing only) files go to ./uploads and are served by /files/... */

const env = (k: string) => process.env[k] || '';
export const r2Enabled = () => !!(env('R2_ACCOUNT_ID') && env('R2_ACCESS_KEY_ID') && env('R2_SECRET_ACCESS_KEY') && env('R2_BUCKET') && env('R2_PUBLIC_URL'));
export const LOCAL_DIR = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(process.cwd(), 'uploads');

const TYPES: Record<string, { ext: string; sig: (b: Buffer) => boolean }> = {
  'image/jpeg': { ext: 'jpg', sig: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': { ext: 'png', sig: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { ext: 'webp', sig: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  'image/gif': { ext: 'gif', sig: (b) => b.subarray(0, 4).toString() === 'GIF8' },
  'application/pdf': { ext: 'pdf', sig: (b) => b.subarray(0, 5).toString() === '%PDF-' },
};
/** Real file type from the first bytes (never trust the browser's type). */
export function sniff(buf: Buffer, allowPdf = false) {
  for (const [mime, t] of Object.entries(TYPES)) if ((allowPdf || mime !== 'application/pdf') && t.sig(buf)) return { mime, ext: t.ext };
  return null;
}

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const hmac = (k: Buffer | string, s: string) => createHmac('sha256', k).update(s).digest();

async function r2(method: 'PUT' | 'DELETE', key: string, body?: Buffer, type?: string) {
  const host = `${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`;
  const p = '/' + env('R2_BUCKET') + '/' + key.split('/').map(encodeURIComponent).join('/');
  const amz = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amz.slice(0, 8);
  const payload = sha(body || '');
  const h: Record<string, string> = { host, 'x-amz-content-sha256': payload, 'x-amz-date': amz };
  if (type) h['content-type'] = type;
  if (method === 'PUT') h['cache-control'] = 'public, max-age=31536000, immutable';
  const names = Object.keys(h).sort();
  const canon = [method, p, '', names.map((n) => n + ':' + h[n] + '\n').join(''), names.join(';'), payload].join('\n');
  const scope = `${day}/auto/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amz, scope, sha(canon)].join('\n');
  const kSign = hmac(hmac(hmac(hmac('AWS4' + env('R2_SECRET_ACCESS_KEY'), day), 'auto'), 's3'), 'aws4_request');
  const auth = `AWS4-HMAC-SHA256 Credential=${env('R2_ACCESS_KEY_ID')}/${scope}, SignedHeaders=${names.join(';')}, Signature=${createHmac('sha256', kSign).update(toSign).digest('hex')}`;
  const { host: _h, ...send } = h; void _h;
  const res = await fetch('https://' + host + p, { method, headers: { ...send, authorization: auth }, body: body ? new Uint8Array(body) : undefined });
  if (!res.ok && !(method === 'DELETE' && res.status === 404)) throw new Error('R2 ' + method + ' failed: ' + res.status + ' ' + (await res.text()).slice(0, 200));
}

/** Save a file for a store. Returns its public URL and key. */
export async function saveFile(mid: number, folder: string, file: File, opts: { maxMb?: number; allowPdf?: boolean } = {}) {
  const max = (opts.maxMb || 5) * 1024 * 1024;
  if (!file || !file.size) throw new Error('Choose a file.');
  if (file.size > max) throw new Error(`File is over ${opts.maxMb || 5} MB.`);
  const buf = Buffer.from(await file.arrayBuffer());
  const t = sniff(buf, opts.allowPdf);
  if (!t) throw new Error(opts.allowPdf ? 'Use a JPG, PNG, WebP or PDF file.' : 'Use a JPG, PNG or WebP image.');
  const key = `stores/${mid}/${folder}/${Date.now().toString(36)}-${randomBytes(5).toString('hex')}.${t.ext}`;
  if (r2Enabled()) {
    await r2('PUT', key, buf, t.mime);
    return { key, url: env('R2_PUBLIC_URL').replace(/\/$/, '') + '/' + key };
  }
  // Vercel (and other serverless hosts) can't keep files on disk: R2 is required there.
  if (process.env.VERCEL || process.env.REQUIRE_R2 === 'true') throw new Error('Photo storage isn’t set up yet. Please contact Vecho support.');
  const full = path.join(LOCAL_DIR, key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf);
  return { key, url: '/files/' + key };
}

export async function deleteFile(key: string) {
  if (!key || !key.startsWith('stores/')) return;
  try {
    if (r2Enabled()) await r2('DELETE', key);
    else await unlink(path.join(LOCAL_DIR, key));
  } catch { /* already gone */ }
}
