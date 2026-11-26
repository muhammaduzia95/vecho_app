import 'server-only';
import mysql, { type Pool, type PoolConnection, type RowDataPacket, type ResultSetHeader } from 'mysql2/promise';

const g = globalThis as unknown as { __vechoAppPool?: Pool };

export function pool() {
  if (!g.__vechoAppPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
    g.__vechoAppPool = mysql.createPool({
      uri: url, dateStrings: false, timezone: 'Z', charset: 'utf8mb4',
      // Small pool for serverless (Vercel): many short-lived instances share one database.
      connectionLimit: Number(process.env.DB_POOL || 3), maxIdle: 1, idleTimeout: 30000, enableKeepAlive: true, connectTimeout: 10000,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: process.env.DATABASE_SSL_STRICT === 'true' } : undefined,
    });
    // Store and read all times in UTC, whatever the server's own time zone is.
    (g.__vechoAppPool as unknown as { on: (e: string, f: (c: { query: (s: string) => void }) => void) => void }).on('connection', (c) => { c.query("SET time_zone = '+00:00'"); });
  }
  return g.__vechoAppPool;
}

export async function q<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool().query<RowDataPacket[]>(sql, params);
  return rows as unknown as T[];
}
export async function one<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await q<T>(sql, params))[0] ?? null;
}
export async function exec(sql: string, params: unknown[] = []) {
  const [res] = await pool().query<ResultSetHeader>(sql, params);
  return res;
}

/** Run several statements in one transaction. */
export async function tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
  const c = await pool().getConnection();
  try {
    await c.beginTransaction();
    const r = await fn(c);
    await c.commit();
    return r;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
