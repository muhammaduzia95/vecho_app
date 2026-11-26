import 'server-only';

/* Adds/removes a merchant's custom domain on the storefront's Vercel project, so Vercel issues SSL for it.
   Needs VERCEL_TOKEN and VERCEL_STORE_PROJECT_ID (and VERCEL_TEAM_ID if the project is in a team). */
export const vercelReady = () => !!(process.env.VERCEL_TOKEN && process.env.VERCEL_STORE_PROJECT_ID);
const api = (path: string) => 'https://api.vercel.com' + path + (process.env.VERCEL_TEAM_ID ? (path.includes('?') ? '&' : '?') + 'teamId=' + process.env.VERCEL_TEAM_ID : '');
const H = () => ({ authorization: 'Bearer ' + process.env.VERCEL_TOKEN, 'content-type': 'application/json' });

export async function vercelAddDomain(domain: string) {
  if (!vercelReady()) return { ok: true, skipped: true };
  const pid = process.env.VERCEL_STORE_PROJECT_ID!;
  for (const name of [domain, 'www.' + domain]) {
    const r = await fetch(api(`/v10/projects/${pid}/domains`), { method: 'POST', headers: H(), body: JSON.stringify(name.startsWith('www.') ? { name, redirect: domain } : { name }), signal: AbortSignal.timeout(15000) });
    if (!r.ok && r.status !== 409) {
      const j = (await r.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
      if (j.error?.code !== 'domain_already_in_use_by_project' && j.error?.code !== 'domain_already_exists') return { ok: false, message: j.error?.message || 'Vercel refused the domain (' + r.status + ')' };
    }
  }
  return { ok: true, skipped: false };
}
export async function vercelRemoveDomain(domain: string) {
  if (!vercelReady() || !domain) return;
  const pid = process.env.VERCEL_STORE_PROJECT_ID!;
  for (const name of ['www.' + domain, domain]) await fetch(api(`/v9/projects/${pid}/domains/${encodeURIComponent(name)}`), { method: 'DELETE', headers: H(), signal: AbortSignal.timeout(15000) }).catch(() => null);
}
