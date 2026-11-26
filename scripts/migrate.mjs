// Creates/updates the dashboard tables: db/003-merchant-app.sql then db/004-action-plan.sql.
// Safe to run more than once: "already exists" errors are skipped.
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

const url = process.env.DATABASE_URL || (() => { try { return readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)?.[1]; } catch { return ''; } })();
if (!url) { console.error('Set DATABASE_URL first.'); process.exit(1); }
const ssl = process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined;
const c = await mysql.createConnection({ uri: url.trim(), ssl });
const SKIP = new Set([1050, 1060, 1061, 1091]); // table/column/key exists, can't drop
for (const f of ['003-merchant-app.sql', '004-action-plan.sql']) {
  const sql = readFileSync(new URL('../db/' + f, import.meta.url), 'utf8').replace(/--[^\n]*/g, '');
  for (const stmt of sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    try { await c.query(stmt); } catch (e) { if (!SKIP.has(e.errno)) throw e; }
  }
  console.log('✓', f);
}
await c.end();
