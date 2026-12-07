import { createCache, type CacheStore, ttl } from "./cache";
import type { Env } from "../types";

export interface AppContext {
  env: Env;
  cache: CacheStore;
  fetch: typeof fetch;
  region: string;
  ttlFactor: number;
  now: number;
  /** Providers that responded successfully during this request. */
  usedProviders: Set<"anilist" | "tmdb">;
  /** Set when a provider degraded (blocked, timed out, unconfigured). */
  degraded: boolean;
}

export function createContext(env: Env): AppContext {
  const factor = Number(env.CACHE_TTL_FACTOR ?? "1");
  return {
    env,
    cache: createCache(env.DB),
    // Resolved lazily so tests can stub globalThis.fetch.
    fetch: ((input: RequestInfo | URL, init?: RequestInit) =>
      globalThis.fetch(input as RequestInfo, init)) as typeof fetch,
    region: (env.DEFAULT_REGION ?? "US").toUpperCase(),
    ttlFactor: Number.isFinite(factor) && factor > 0 ? factor : 1,
    now: Date.now(),
    usedProviders: new Set(),
    degraded: false,
  };
}

export function cacheTtl(ctx: AppContext, base: number): number {
  return ttl(base, ctx.ttlFactor);
}
