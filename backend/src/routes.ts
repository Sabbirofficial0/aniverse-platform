import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ApiError, badRequest, failure, notFound, success } from "./lib/http";
import { createContext, type AppContext } from "./lib/context";
import { Catalog } from "./services/catalog";
import { parseEpisodeId, parseMediaId, parseSeasonId } from "./lib/ids";
import { MEDIA_KINDS, type Env, type MediaKind } from "./types";

type Bindings = { Bindings: Env };

export const API_VERSION = "0.1.0";

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 120;
const buckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(c: Context<Bindings>): void {
  const key =
    c.req.header("cf-connecting-ip") ??
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    c.req.header("x-app-key") ??
    "local";
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return;
  }
  bucket.count += 1;
  if (bucket.count > RATE_LIMIT) {
    throw new ApiError("RATE_LIMITED", "Too many requests", 429, {
      retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000),
    });
  }
}

function parseKind(raw: string | undefined, fallback: MediaKind = "ANIME"): MediaKind {
  if (!raw) return fallback;
  const kind = raw.toUpperCase() as MediaKind;
  if (!MEDIA_KINDS.includes(kind)) {
    throw badRequest(`kind must be one of ${MEDIA_KINDS.join(", ")}`);
  }
  return kind;
}

function parsePage(raw: string | undefined): number {
  const value = Number(raw ?? "1");
  if (!Number.isInteger(value) || value < 1 || value > 500) {
    throw badRequest("page must be an integer between 1 and 500");
  }
  return value;
}

function parsePerPage(raw: string | undefined): number {
  const value = Number(raw ?? "24");
  if (!Number.isInteger(value) || value < 1 || value > 50) {
    throw badRequest("perPage must be an integer between 1 and 50");
  }
  return value;
}

function newRequestId(): string {
  return `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

/**
 * Runs a handler with a fresh request context and a consistent envelope:
 * `data` is always the resource itself, pagination/provenance live in `meta`.
 */
async function serve<T>(
  c: Context<Bindings>,
  fn: (catalog: Catalog, ctx: AppContext) => Promise<T>,
  meta: (data: T, catalog: Catalog, ctx: AppContext) => Record<string, unknown> = () => ({}),
) {
  const id = newRequestId();
  const ctx = createContext(c.env);
  const catalog = new Catalog(ctx);
  const data = await fn(catalog, ctx);
  return c.json(success(data, id, meta(data, catalog, ctx)), 200, {
    "Cache-Control": "public, max-age=30",
  });
}

const provenance = (catalog: Catalog, ctx: AppContext) => ({
  sources: catalog.providersUsed,
  degraded: ctx.degraded,
});

export const app = new Hono<Bindings>();

app.use("*", cors({ origin: "*", allowMethods: ["GET", "OPTIONS"] }));
app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-AniVerse-Api-Version", "v1");
});

app.get("/", (c) => c.redirect("/v1/health"));

app.get("/v1/health", (c) =>
  c.json(
    success(
      {
        status: "ok",
        version: API_VERSION,
        providers: {
          tmdb: { configured: Boolean(c.env.TMDB_TOKEN) },
          anilist: {
            transport: c.env.ANILIST_RELAY_URL ? "relay" : "direct",
            note: c.env.ANILIST_RELAY_URL
              ? undefined
              : "Direct AniList calls may be blocked from Cloudflare egress IPs",
          },
        },
        playback: "authorized sources only",
        time: new Date().toISOString(),
      },
      newRequestId(),
    ),
  ),
);

app.get("/v1/search", async (c) => {
  rateLimit(c);
  const q = c.req.query("q")?.trim() ?? "";
  if (!q) throw badRequest("q is required");
  const kind = parseKind(c.req.query("kind"));
  const page = parsePage(c.req.query("page"));
  const perPage = parsePerPage(c.req.query("perPage"));

  let total = 0;
  return serve(
    c,
    async (catalog) => {
      const result = await catalog.search(q, kind, page, perPage);
      total = result.total;
      return result.items;
    },
    (_items, catalog, ctx) => ({ ...provenance(catalog, ctx), kind, page, perPage, total }),
  );
});

app.get("/v1/trending", async (c) => {
  rateLimit(c);
  const kind = parseKind(c.req.query("kind"));
  const page = parsePage(c.req.query("page"));

  let total = 0;
  return serve(
    c,
    async (catalog) => {
      const result = await catalog.trending(kind, page);
      total = result.total;
      return result.items;
    },
    (_items, catalog, ctx) => ({ ...provenance(catalog, ctx), kind, page, total }),
  );
});

app.get("/v1/discover", async (c) => {
  rateLimit(c);
  const kind = parseKind(c.req.query("kind"));
  const page = parsePage(c.req.query("page"));
  const genre = c.req.query("genre") ? Number(c.req.query("genre")) : undefined;
  const year = c.req.query("year") ? Number(c.req.query("year")) : undefined;
  if (genre !== undefined && (!Number.isInteger(genre) || genre <= 0)) {
    throw badRequest("genre must be a positive integer");
  }
  if (year !== undefined && (!Number.isInteger(year) || year < 1900)) {
    throw badRequest("year must be a valid year");
  }

  let total = 0;
  return serve(
    c,
    async (catalog) => {
      const result = await catalog.discover(kind, { genre, year, page });
      total = result.total;
      return result.items;
    },
    (_items, catalog, ctx) => ({ ...provenance(catalog, ctx), kind, page, total }),
  );
});

app.get("/v1/genres", async (c) => {
  rateLimit(c);
  const kind = parseKind(c.req.query("kind"));
  return serve(c, (catalog) => catalog.genres(kind), (data) => ({ kind, count: data.length }));
});

app.get("/v1/media/:id", async (c) => {
  rateLimit(c);
  const ref = parseMediaId(c.req.param("id"));
  if (!ref) throw badRequest("Invalid media id — expected e.g. anime:anilist:154587");
  return serve(c, (catalog) => catalog.getMedia(ref), (_data, catalog, ctx) =>
    provenance(catalog, ctx),
  );
});

app.get("/v1/media/:id/seasons", async (c) => {
  rateLimit(c);
  const ref = parseMediaId(c.req.param("id"));
  if (!ref) throw badRequest("Invalid media id");
  return serve(c, (catalog) => catalog.getSeasons(ref), (data, catalog, ctx) => ({
    ...provenance(catalog, ctx),
    count: data.length,
  }));
});

app.get("/v1/seasons/:id/episodes", async (c) => {
  rateLimit(c);
  const parsed = parseSeasonId(c.req.param("id"));
  if (!parsed) throw badRequest("Invalid season id — expected <media id>:s<N>");
  return serve(c, (catalog) => catalog.getEpisodes(parsed.media, parsed.number), (data, catalog, ctx) => ({
    ...provenance(catalog, ctx),
    season: parsed.number,
    count: data.length,
  }));
});

app.get("/v1/episodes/:id", async (c) => {
  rateLimit(c);
  const parsed = parseEpisodeId(c.req.param("id"));
  if (!parsed) throw badRequest("Invalid episode id — expected <media id>:s<N>:e<M>");
  return serve(c, (catalog) => catalog.getEpisode(c.req.param("id")), (_data, catalog, ctx) =>
    provenance(catalog, ctx),
  );
});

app.get("/v1/episodes/:id/sources", async (c) => {
  rateLimit(c);
  const parsed = parseEpisodeId(c.req.param("id"));
  if (!parsed) throw badRequest("Invalid episode id");
  return serve(
    c,
    async (catalog) => ({
      episodeId: c.req.param("id"),
      season: parsed.season,
      episode: parsed.episode,
      sources: await catalog.getSources(parsed.media, parsed.season),
    }),
    (_data, catalog, ctx) => provenance(catalog, ctx),
  );
});

app.get("/v1/media/:id/sources", async (c) => {
  rateLimit(c);
  const ref = parseMediaId(c.req.param("id"));
  if (!ref) throw badRequest("Invalid media id");
  return serve(
    c,
    async (catalog) => ({ mediaId: c.req.param("id"), sources: await catalog.getSources(ref) }),
    (_data, catalog, ctx) => provenance(catalog, ctx),
  );
});

app.get("/v1/attribution", (c) =>
  c.json(
    success(
      {
        tmdb: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
        anilist: "Metadata provided by AniList (https://anilist.co).",
        playback:
          "AniVerse links only to official, licensed destinations. It does not host, proxy or resolve video streams.",
      },
      newRequestId(),
    ),
  ),
);

app.notFound((c) => c.json(failure(notFound("Unknown endpoint"), newRequestId()), 404));

app.onError((error, c) => {
  const id = newRequestId();
  if (error instanceof ApiError) {
    return c.json(failure(error, id), error.status as ContentfulStatusCode);
  }
  console.error("unhandled", error);
  return c.json(failure(new ApiError("INTERNAL_ERROR", "Unexpected error", 500), id), 500);
});
