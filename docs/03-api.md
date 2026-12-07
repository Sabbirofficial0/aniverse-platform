# AniVerse API v1 — implemented contract

This document describes what the Worker in `backend/` actually serves today.
The roadmap in `02-architecture-and-plan.md` mentions a few endpoints that are
**not** implemented yet; they are listed at the end so the gap is explicit.

Base path: `/v1`. JSON only, UTF-8. No authentication in v1 — rate limiting is
per client IP/`X-App-Key`.

## 1. Envelope

Every response, success or failure, uses one shape:

```json
{
  "data": {},
  "meta": { "requestId": "req_3f2b9c1a5e7d4a6b" },
  "error": null
}
```

```json
{
  "data": null,
  "meta": { "requestId": "req_a1b2c3d4e5f6a7b8" },
  "error": {
    "code": "BAD_REQUEST",
    "message": "kind must be one of ANIME, MOVIE, TV, KDRAMA",
    "details": null
  }
}
```

- `data` is the resource itself. For collections it is a **JSON array**, not
  `{ "items": [] }`.
- `meta` always carries `requestId`. List endpoints add `kind`, `page`,
  `perPage`, `total`, `sources` and `degraded`.
- `error.details` is present only when a handler attaches context (for example
  the offending provider or host).

Error codes currently emitted:

| Code | Status | Meaning |
| --- | --- | --- |
| `BAD_REQUEST` | 400 | malformed id, unknown `kind`, bad page, `q` too short |
| `NOT_FOUND` | 404 | unknown route, unknown episode |
| `RATE_LIMITED` | 429 | more than 120 requests/minute from one client |
| `SOURCE_NOT_AUTHORIZED` | 422 | a playback URL is not on the licensed-host allowlist |
| `UPSTREAM_ERROR` | 502 | a metadata provider failed (also used by provider clients) |
| `INTERNAL_ERROR` | 500 | unexpected server fault |

Every response also sets:

```
X-AniVerse-Api-Version: v1
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cache-Control: public, max-age=30     # on catalog responses
```

CORS is open (`GET`, `OPTIONS`) because the API is read-only and keyless.

## 2. Kinds

`ANIME`, `MOVIE`, `TV`, `KDRAMA`. `kind` is a presentation filter, not a silo:
an anime film is a `MOVIE` backed by TMDB with the AniList id kept as an
external id.

`KDRAMA` is TMDB TV filtered to `origin_country` containing `KR`. Search
results are filtered again server-side, so the client cannot accidentally show
a US sitcom in the K-drama tab.

## 3. IDs

IDs are self-describing and stateless; nothing is looked up to parse them.

```
anime:anilist:154587
movie:tmdb:603
kdrama:tmdb:87739
anime:anilist:154587:s1
anime:anilist:154587:s1:e3
```

| Segment | Allowed values |
| --- | --- |
| kind | `anime`, `movie`, `tv`, `kdrama` |
| provider | `anilist`, `tmdb` |
| external id | digits |
| season / episode | `s<N>` / `e<M>`, 1-based |

An invalid id is a `400`, never a silent fallback.

## 4. Endpoints

### `GET /v1/health`

```json
{
  "data": {
    "status": "ok",
    "version": "0.1.0",
    "providers": {
      "tmdb": { "configured": true },
      "anilist": {
        "transport": "direct",
        "note": "Direct AniList calls may be blocked from Cloudflare egress IPs"
      }
    },
    "playback": "authorized sources only",
    "time": "2026-12-07T12:00:00.000Z"
  },
  "meta": { "requestId": "req_…" },
  "error": null
}
```

`providers.anilist.transport` is `relay` when `ANILIST_RELAY_URL` is set.

### `GET /v1/search?q=&kind=&page=&perPage=`

- `q` is required, trimmed, minimum 2 characters.
- `kind` defaults to `ANIME`.
- `page` 1–500 (default 1), `perPage` 1–50 (default 24).

Anime is served by AniList. If AniList is blocked or rate-limited the handler
falls back to TMDB and sets `meta.degraded: true`; `meta.sources` shows what was
actually used.

```json
{
  "data": [
    {
      "id": "anime:anilist:154587",
      "kind": "ANIME",
      "title": {
        "display": "Frieren: Beyond Journey's End",
        "romaji": "Sousou no Frieren",
        "english": "Frieren: Beyond Journey's End",
        "native": "葬送のフリーレン"
      },
      "year": 2023,
      "status": "FINISHED",
      "format": "TV",
      "synopsis": "A mage and her companions…",
      "genres": ["Adventure", "Drama", "Fantasy"],
      "score": { "value": 8.9, "source": "anilist", "votes": 210344 },
      "artwork": {
        "poster": "https://s4.anilist.co/file/…/abc.jpg",
        "backdrop": null,
        "logo": null,
        "color": "#2B3A55"
      },
      "episodeCount": 28,
      "runtimeMinutes": 24,
      "confidence": 0.94
    }
  ],
  "meta": {
    "requestId": "req_…",
    "sources": ["anilist"],
    "degraded": false,
    "kind": "ANIME",
    "page": 1,
    "perPage": 24,
    "total": 1
  },
  "error": null
}
```

TMDB-backed search adds a `confidence` score from title/year matching. Weak
matches are ranked lower rather than dropped, because a search box should show
something.

### `GET /v1/trending?kind=&page=`

Same item shape as search, 24 per page. Anime uses AniList trending, everything
else TMDB `/discover` sorted by popularity. Falls back to TMDB for anime when
AniList is unavailable (`degraded: true`).

### `GET /v1/discover?kind=&genre=&year=&page=`

TMDB `/discover` for every kind (anime included, so it can be browsed by TMDB
genre). `genre` is a numeric TMDB genre id, `year` must be ≥ 1900.

### `GET /v1/genres?kind=`

```json
{
  "data": [{ "id": 16, "name": "Animation" }],
  "meta": { "requestId": "req_…", "kind": "TV", "count": 19 },
  "error": null
}
```

Anime returns a stable AniList genre vocabulary (ids 1–17); TMDB kinds return
TMDB's genre list for that medium.

### `GET /v1/media/{id}`

Full detail. For an AniList anime the response is merged with its TMDB
counterpart:

- TMDB artwork (poster/backdrop) fills gaps left by AniList.
- `seasonCount`, `episodeCount`, `runtimeMinutes` prefer AniList and fall back
  to TMDB.
- `externalIds` gains `tmdb`; AniList keeps `anilist` and `mal`.

```json
{
  "data": {
    "id": "anime:anilist:154587",
    "kind": "ANIME",
    "title": { "display": "Frieren: Beyond Journey's End", "romaji": "Sousou no Frieren" },
    "adult": false,
    "genres": ["Adventure", "Drama", "Fantasy"],
    "artwork": {
      "poster": "https://image.tmdb.org/t/p/w500/poster.jpg",
      "backdrop": "https://image.tmdb.org/t/p/w1280/backdrop.jpg",
      "color": "#2B3A55"
    },
    "seasonCount": 1,
    "episodeCount": 28,
    "externalIds": { "anilist": 154587, "mal": 52991, "tmdb": 209867, "imdb": "tt22248376" }
  },
  "meta": { "requestId": "req_…", "sources": ["anilist", "tmdb"], "degraded": false },
  "error": null
}
```

Matching is conservative: title/year scoring with a `0.82` accept threshold;
accepted pairs are cached for 30 days and persisted in `media_external_ids`.

### `GET /v1/media/{id}/seasons`

```json
{
  "data": [
    {
      "id": "anime:anilist:154587:s1",
      "mediaId": "anime:anilist:154587",
      "number": 1,
      "title": "Season 1",
      "year": 2023,
      "episodeCount": 28,
      "overview": null,
      "poster": "https://image.tmdb.org/t/p/w500/s1.jpg"
    }
  ],
  "meta": { "requestId": "req_…", "count": 1, "sources": ["anilist", "tmdb"], "degraded": false },
  "error": null
}
```

A film gets one synthetic season (`title: "Movie"`). An anime without a TMDB
match gets one synthetic season too, sized from AniList's `episodes`.

### `GET /v1/seasons/{id}/episodes`

```json
{
  "data": [
    {
      "id": "anime:anilist:154587:s1:e1",
      "seasonId": "anime:anilist:154587:s1",
      "number": 1,
      "absoluteNumber": 1,
      "title": "The Journey's End",
      "synopsis": "Prologue.",
      "airDate": "2023-09-29",
      "runtimeMinutes": 24,
      "still": "https://image.tmdb.org/t/p/w300/e1.jpg"
    }
  ],
  "meta": { "requestId": "req_…", "season": 1, "count": 1, "sources": ["tmdb"], "degraded": false },
  "error": null
}
```

Episode ids always use the parent media id (`anime:anilist:…`) even when the
episode metadata came from TMDB, so the client keeps one canonical identity.

### `GET /v1/episodes/{id}`

Returns `{ episode, media }` — the same episode object plus the parent detail.

### `GET /v1/media/{id}/sources` and `GET /v1/episodes/{id}/sources`

```json
{
  "data": {
    "episodeId": "anime:anilist:154587:s1:e1",
    "season": 1,
    "episode": 1,
    "sources": [
      {
        "id": "trailer:youtube:trailerKey",
        "type": "TRAILER",
        "provider": "YouTube",
        "label": "Official trailer",
        "url": "https://www.youtube.com/watch?v=trailerKey",
        "audio": "UNKNOWN",
        "quality": null,
        "requiresAuth": false,
        "license": "official-trailer"
      },
      {
        "id": "deeplink:anilist:154587:0",
        "type": "OFFICIAL_DEEPLINK",
        "provider": "Crunchyroll",
        "label": "Watch on Crunchyroll",
        "url": "https://www.crunchyroll.com/series/…",
        "audio": "UNKNOWN",
        "quality": null,
        "requiresAuth": true,
        "license": "official-provider"
      }
    ]
  },
  "meta": { "requestId": "req_…", "sources": ["anilist"], "degraded": false },
  "error": null
}
```

Source semantics:

| `type` | Where it comes from | Client behaviour |
| --- | --- | --- |
| `TRAILER` | AniList trailer, TMDB videos | open externally (YouTube) |
| `OFFICIAL_EMBED` | licensed provider embed (when present) | may play in an in-app player |
| `OFFICIAL_DEEPLINK` | AniList external links, TMDB watch providers | open the provider app/browser |

Every URL is checked against the allowlist in `services/sources.ts`
(YouTube, Crunchyroll, Netflix, Prime Video, HIDIVE, Disney+, Hulu, Apple TV+,
Bilibili, iQIYI, Viu, WeTV). Unlisted hosts are dropped, duplicates collapse,
and the list is sorted by type then label. There is no stream resolver, no HLS
proxy and no embed extractor anywhere in the request path — the CI test
`test/sources.test.ts` fails if one is added.

### `GET /v1/attribution`

```json
{
  "data": {
    "tmdb": "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    "anilist": "Metadata provided by AniList (https://anilist.co).",
    "playback": "AniVerse links only to official, licensed destinations. It does not host, proxy or resolve video streams."
  },
  "meta": { "requestId": "req_…" },
  "error": null
}
```

## 5. Caching and rate limits

- **In-isolate memory cache** with TTLs by domain: search 10 min, detail 6 h,
  episodes 6 h, sources 1 h, mapping 30 days. TMDB's terms cap caching at
  6 months; nothing exceeds that.
- **D1 cache** (`provider_cache`) is shared across isolates and has the same TTL
  buckets. The API works without D1 — it simply degrades to per-isolate memory.
- `CACHE_TTL_FACTOR` scales all TTLs (useful in tests and previews).
- Rate limit: 120 requests/minute per `cf-connecting-ip`, then `429` with
  `details.retryAfterSeconds`.

## 6. Degradation, not invention

If AniList is blocked from Cloudflare egress (`403 manually blocked` is a known
behaviour):

1. `/v1/health` reports `transport: "direct"` and the note.
2. Anime search/trending fall back to TMDB.
3. `meta.sources` lists the providers actually used and `meta.degraded` is
   `true`.

The client renders its normal UI and can show a small "partial catalog" hint.
Nothing is fabricated to hide an outage.

To restore AniList data, deploy any small relay that forwards the GraphQL POST
and set `ANILIST_RELAY_URL` (a Worker secret). The relay must not log query
bodies containing user search terms longer than needed.

## 7. Client integration notes (Android)

- Retrofit interface: `android/app/src/main/java/com/aniverse/app/data/remote/AniVerseApi.kt`.
- `Envelope<T>` is decoded with `ignoreUnknownKeys = true`, so additive fields
  are safe.
- `apiCall` in `ApiResult.kt` unwraps the envelope, decodes 4xx/5xx envelopes
  into typed failures, and maps transport errors to `OFFLINE`.
- Only `OFFICIAL_EMBED` and direct media (`.m3u8`, `.mp4`, `.webm` — e.g. the
  user's own Jellyfin/Plex server) reach the in-app Media3 player. Trailers and
  provider links are opened with an `ACTION_VIEW` intent.

## 8. Not implemented (roadmap, see `02-architecture-and-plan.md`)

These appear in the plan but not in v1:

- `GET /calendar` — airing schedule
- `GET /media/{id}/related` — relations/recommendations
- `POST /device/progress` — anonymous cross-device progress (v1 keeps progress
  on-device in DataStore)
- OpenAPI generation from schemas (the envelope and ids are documented here;
  the zod/OpenAPI pass is deferred until the contract stops moving)

## 9. Versioning

`/v1` freezes when the app ships to testers. Additive fields and new endpoints
are allowed; breaking changes require `/v2` and a 90-day overlap. `kind`
validation is strict on purpose — an unknown kind is a `400` so a typo never
silently returns anime.
