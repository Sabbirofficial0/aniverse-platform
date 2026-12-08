// Server-only database access. In production this is the Cloudflare D1 binding `DB`.
// In the local/preview dev server (no Workers runtime) it falls back to a SQLite file
// with the same schema, so the app can be exercised before deploying.
export interface Stmt {
  bind(...values: unknown[]): Stmt;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface DB {
  prepare(sql: string): Stmt;
}

let cached: Promise<DB> | null = null;

export function getDB(): Promise<DB> {
  if (!cached) cached = resolveDB().catch((e) => { cached = null; throw e; });
  return cached;
}

async function resolveDB(): Promise<DB> {
  const g = globalThis as unknown as { __env__?: { DB?: DB } };
  if (g.__env__?.DB) return g.__env__.DB;
  try {
    const spec = "cloudflare:workers";
    const mod = (await import(/* @vite-ignore */ spec)) as { env?: { DB?: DB } };
    if (mod.env?.DB) return mod.env.DB;
  } catch {
    /* not on Workers */
  }
  if (import.meta.env.DEV) return devSqlite();
  throw new Error("D1 binding 'DB' is not configured for this deployment.");
}

async function devSqlite(): Promise<DB> {
  const sqliteSpec = "node:sqlite";
  const fsSpec = "node:fs";
  const { DatabaseSync } = (await import(/* @vite-ignore */ sqliteSpec)) as any;
  const fs = (await import(/* @vite-ignore */ fsSpec)) as any;
  fs.mkdirSync(".data", { recursive: true });
  const db = new DatabaseSync(".data/dev.sqlite");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(fs.readFileSync("migrations/0001_init.sql", "utf8"));
  const make = (sql: string, params: unknown[] = []): Stmt => ({
    bind: (...v) => make(sql, v),
    first: async <T,>() => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T,>() => ({ results: db.prepare(sql).all(...params) as T[] }),
    run: async () => db.prepare(sql).run(...params),
  });
  return { prepare: (sql) => make(sql) };
}
