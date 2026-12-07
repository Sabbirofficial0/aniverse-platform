export interface CacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  remove(key: string): Promise<void>;
  /** True when writes are durable across requests (D1). */
  readonly durable: boolean;
}

export const TTL = {
  search: 600,
  media: 6 * 60 * 60,
  season: 12 * 60 * 60,
  airing: 30 * 60,
  trending: 60 * 60,
  mapping: 30 * 24 * 60 * 60,
  genres: 7 * 24 * 60 * 60,
} as const;

export function ttl(base: number, factor: number): number {
  return Math.max(30, Math.round(base * factor));
}

class MemoryCache implements CacheStore {
  readonly durable = false;
  private readonly entries = new Map<string, { value: unknown; expiresAt: number }>();

  async get<T>(key: string): Promise<T | null> {
    const hit = this.entries.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return hit.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async remove(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async clear(): Promise<void> {
    this.entries.clear();
  }
}

class D1Cache implements CacheStore {
  readonly durable = true;
  private readonly fallback = new MemoryCache();

  constructor(private readonly db: D1Database) {}

  async get<T>(key: string): Promise<T | null> {
    try {
      const row = await this.db
        .prepare("SELECT payload FROM provider_cache WHERE key = ?1 AND expires_at > ?2")
        .bind(key, Date.now())
        .first<{ payload: string }>();
      if (!row) return null;
      return JSON.parse(row.payload) as T;
    } catch {
      // A cache failure must never fail the request.
      return this.fallback.get<T>(key);
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const now = Date.now();
    try {
      await this.db
        .prepare(
          "INSERT INTO provider_cache (key, payload, fetched_at, expires_at) VALUES (?1, ?2, ?3, ?4) " +
            "ON CONFLICT(key) DO UPDATE SET payload = ?2, fetched_at = ?3, expires_at = ?4",
        )
        .bind(key, JSON.stringify(value), now, now + ttlSeconds * 1000)
        .run();
    } catch {
      await this.fallback.set(key, value, ttlSeconds);
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await this.db.prepare("DELETE FROM provider_cache WHERE key = ?1").bind(key).run();
    } catch {
      /* ignore */
    }
  }
}

export function createCache(db?: D1Database): CacheStore {
  return db ? new D1Cache(db) : sharedMemory;
}

/**
 * Module scope survives between requests inside a Worker isolate, so the
 * memory cache must be shared — a per-request Map would cache nothing.
 */
const sharedMemory = new MemoryCache();

/** Test helper: drop all in-memory entries. */
export async function resetMemoryCache(): Promise<void> {
  await sharedMemory.clear();
}
