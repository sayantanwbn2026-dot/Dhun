import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { APART, DATA, env } from "./env.server";
import { SUPABASE_CA } from "./supabase-ca";

export type Row = Record<string, any>;
export type Q = <T extends Row = Row>(sql: string, params?: unknown[]) => Promise<T[]>;
type Db = { q: Q; tx: <T>(work: (q: Q) => Promise<T>) => Promise<T>; exec: (sql: string) => Promise<void> };

const files = import.meta.glob<string>("../../migrations/*.sql", { query: "?raw", import: "default", eager: true });

/** Postgres when DATABASE_URL is set. Otherwise the same Postgres, running inside this process. */
async function connect(): Promise<Db> {
  const url = env("DATABASE_URL");
  if (url) {
    const { default: pg } = await import("pg");
    const at = new URL(url), supabase = /\.supabase\.(com|co)$/.test(at.hostname);
    if (supabase) at.searchParams.delete("sslmode"); // it would override the check below
    const pool = new pg.Pool({ connectionString: at.href, ...(supabase ? { ssl: { ca: SUPABASE_CA } } : {}), max: Number(env("DATABASE_POOL") ?? 10), connectionTimeoutMillis: 5000, statement_timeout: 8000 });
    pool.on("error", (e) => console.error("[db]", e.message));
    return {
      q: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
      exec: async (sql) => void (await pool.query(sql)),
      tx: async (work) => {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const out = await work(async (sql, params) => (await c.query(sql, params as unknown[])).rows);
          await c.query("commit");
          return out;
        } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite"), blank = env("BLANK_DB");
  if (!APART) mkdirSync(DATA, { recursive: true });
  // A copy on Vercel keeps nothing for long, so its database stays in memory. Starting from a ready-made blank one takes a fraction of the time.
  const lite = APART ? new PGlite(blank ? { loadDataDir: new Blob([readFileSync(blank)], { type: "application/x-gzip" }) } : {}) : new PGlite(join(DATA, "postgres"));
  await lite.waitReady;
  return {
    q: async (sql, params) => (await lite.query(sql, params as unknown[])).rows as never,
    exec: async (sql) => void (await lite.exec(sql)),
    tx: (work) => lite.transaction((t) => work(async (sql, params) => (await t.query(sql, params as unknown[])).rows as never)) as never,
  };
}

async function migrate(db: Db) {
  await db.exec("create table if not exists migrations (name text primary key, at timestamptz not null default now())");
  const done = new Set((await db.q("select name from migrations")).map((r) => r.name));
  for (const [path, sql] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const name = path.split("/").pop()!;
    if (done.has(name)) continue;
    await db.exec(`begin;\n${sql}\ninsert into migrations (name) values ('${name}');\ncommit;`);
  }
}

// Kept on globalThis so a dev reload does not open the same files twice.
const g = globalThis as unknown as { __db?: Promise<Db> };
export const db = () => (g.__db ??= connect().then(async (d) => { await migrate(d); return d; }).catch((e) => { g.__db = undefined; throw e; }));
export const q: Q = async (sql, params) => (await db()).q(sql, params);
export const tx = async <T>(work: (q: Q) => Promise<T>) => (await db()).tx(work);
