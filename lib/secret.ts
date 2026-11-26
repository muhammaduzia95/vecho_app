import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/* AES-256-GCM encryption for secrets kept in the database (AI keys, courier passwords).
   APP_SECRET must be the same long random value in the admin, dashboard and storefront. */
function key() {
  const s = process.env.APP_SECRET || '';
  if (s.length < 24) throw new Error('APP_SECRET is not set. Add a long random value (same in admin, dashboard and storefront).');
  return createHash('sha256').update(s).digest();
}
export const secretReady = () => (process.env.APP_SECRET || '').length >= 24;

export function encrypt(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}
export function decrypt(blob: string | null | undefined) {
  if (!blob) return '';
  const [v, iv, tag, ct] = blob.split('.');
  if (v !== 'v1' || !iv || !tag || !ct) return '';
  try {
    const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
  } catch { return ''; }
}
