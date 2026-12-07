# AniVerse Android + Backend — Architecture & Development Plan

Date: 2026-12-07 · Status: proposal for approval (no implementation code yet)

Constraints carried from the brief:

- Original Kotlin Android app, native (not a WebView).
- Separate backend, **independent of the existing AniVerse website** (no shared
  DB, secrets, deployment, or Cloudflare account).
- Metadata from **AniList + TMDB**.
- Anime, movies, TV series and K-drama as first-class kinds.
- Search, details, seasons, episodes.
- Playback only through **authorized** sources.
- Nothing in `starlit-anime-voyage` is read from or written to at runtime.

---

## 1. Goals / non-goals

**Goals**

1. One catalog model that treats anime, films, TV and K-drama uniformly.
2. A versioned, documented backend (`/v1`) that the app can build against in CI.
3. Fast, offline-tolerant Android client with a real native player.
4. Defensible content sourcing: metadata APIs plus official destinations.

**Non-goals (v1)**

- Hosting, transcoding or proxying video.
- Scraping any third-party site.
- Social feed, comments, moderation (the website already has those).
- Migrating website users or their lists.

---

## 2. System architecture

```
Android app (Kotlin/Compose)
  │  HTTPS, JSON, ETag cache
  ▼
AniVerse API (Fastify + TypeScript, Docker)
  ├─ Catalog service ── merge/dedupe ── normalized media, seasons, episodes
  ├─ Source service  ── allowlist ─── trailers, official links, BYO library
  ├─ Provider adapters
  │     ├─ AniList GraphQL  (anime: titles, scores, relations, airing)
  │     └─ TMDB v3/v4      (movies, TV, K-drama, art, episode data, providers)
  ├─ Postgres (prod) / SQLite (dev)
  └─ cache: in-memory LRU + `provider_cache` table (TTL buckets)
```

No component talks to the website. The website's D1 database, RPC functions and
`/aniverse` domain are untouched.

### Why Fastify + Postgres

- Same language as the reference APIs, so the mapper/normalisation patterns
  translate cleanly without copying code.
- Long-running process: the only safe place for TMDB/AniList keys.
- Portable: one Dockerfile runs on Fly.io, Railway, Render, a VPS, or a NAS.
- Postgres gives real migrations and full-text search; SQLite keeps local dev
  zero-install.

Alternative considered: Cloudflare Workers. Rejected for v1 because it couples
us to the same platform as the website and AniList is known to block Workers
IP ranges.

---

## 3. Domain model

### 3.1 Entities

`Media` — one title, provider-agnostic.

```jsonc
{
  "id": "md_01JQ8Z6K3C",
  "kind": "ANIME",              // ANIME | MOVIE | TV | KDRAMA
  "title": {
    "display": "Frieren: Beyond Journey's End",
    "english": "Frieren: Beyond Journey's End",
    "romaji": "Sousou no Frieren",
    "native": "葬送のフリーレン",
    "synonyms": ["Frieren"]
  },
  "synopsis": "…",
  "year": 2023,
  "status": "FINISHED",         // AIRING | FINISHED | UPCOMING | CANCELLED
  "format": "TV",               // TV | TV_SHORT | MOVIE | OVA | ONA | SPECIAL
  "genres": ["Adventure", "Drama", "Fantasy"],
  "score": { "value": 8.9, "source": "ANILIST", "votes": 210344 },
  "runtimeMinutes": 24,
  "adult": false,
  "artwork": {
    "poster": "https://image.tmdb.org/t/p/w500/….jpg",
    "backdrop": "https://image.tmdb.org/t/p/w1280/….jpg",
    "logo": "https://image.tmdb.org/t/p/w500/….png",
    "color": "#2B3A55"
  },
  "externalIds": { "anilist": 154587, "mal": 52991, "tmdb": 209867, "imdb": null, "tvdb": null },
  "seasonCount": 1,
  "episodeCount": 28
}
```

`Season` → `{ id, mediaId, number, title, year, episodeCount, overview, poster }`
`Episode` → `{ id, seasonId, number, absoluteNumber, title, synopsis, airDate, runtimeMinutes, still, sourcesAvailable }`
`Source` → `{ id, episodeId|null, type, provider, label, url, audio, quality, requiresAuth, license }`

### 3.2 Tables

```
media(id, kind, display_title, english_title, romaji_title, native_title,
      synopsis, year, status, format, adult, runtime_minutes,
      score_value, score_source, score_votes, season_count, episode_count,
      poster, backdrop, logo, accent, created_at, updated_at)
media_external_ids(media_id, provider, external_id, confidence)   -- PK(provider, external_id)
media_aliases(media_id, alias, normalized_alias)
seasons(id, media_id, number, title, year, episode_count, overview, poster)
episodes(id, season_id, number, absolute_number, title, synopsis,
         air_date, runtime_minutes, still)
sources(id, episode_id, media_id, type, provider, label, url, audio,
        quality, requires_auth, license_note)
provider_cache(key, payload, etag, fetched_at, expires_at)
search_index(media_id, normalized_title, tokens tsvector)          -- Postgres only
```

The critical design decision: **`media_external_ids` is the join between
providers.** A title is resolved once (AniList ↔ TMDB), stored, and reused.
That removes the reference implementations' per-request re-resolution and the
`altTitle` retry hacks at scale.

### 3.3 Kind mapping

| Kind | Primary source | Rule |
| --- | --- | --- |
| Anime | AniList | `type: ANIME`, `isAdult: false` |
| Movie | TMDB | `/search/movie`, `movie/{id}` |
| TV | TMDB | `/search/tv`, `tv/{id}` |
| K-drama | TMDB | TV with `origin_country` containing `KR`; discovered via `/discover/tv?with_origin_country=KR` |

An anime film exists in both worlds: it is `kind: MOVIE` when TMDB classifies it
as a film, with the AniList ID attached as an external ID so the anime metadata
still enriches it. `kind` is a **presentation filter**, not a hard silo.

---

## 4. API contract (v1)

Base: `https://api.aniverse.app/v1` (placeholder). JSON only, UTF-8.
Auth: optional `X-App-Key` (public, rate-limit only). No user accounts in v1.

### 4.1 Envelope

```json
{
  "data": { },
  "meta": { "page": 1, "perPage": 24, "total": 132, "sources": ["anilist","tmdb"], "cached": true },
  "error": null
}
```

```json
{
  "data": null,
  "meta": { "requestId": "req_…" },
  "error": { "code": "UPSTREAM_TIMEOUT", "message": "TMDB did not respond in time", "details": { "provider": "tmdb" } }
}
```

Codes: `BAD_REQUEST`, `NOT_FOUND`, `UPSTREAM_ERROR`, `UPSTREAM_TIMEOUT`,
`RATE_LIMITED`, `SOURCE_NOT_AUTHORIZED`, `UNSUPPORTED`.

### 4.2 Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | liveness + provider status |
| GET | `/search?q=&kind=&year=&page=` | federated AniList + TMDB, merged |
| GET | `/media/{id}` | full detail |
| GET | `/media/{id}/seasons` | synthetic S1 for films |
| GET | `/seasons/{id}/episodes?page=` | paged |
| GET | `/episodes/{id}` | single episode + neighbours |
| GET | `/episodes/{id}/sources` | authorized sources only |
| GET | `/trending?kind=` | AniList trending / TMDB trending |
| GET | `/discover?kind=&genre=&year=&sort=&page=` | browse grid |
| GET | `/calendar?from=&to=&kind=` | airing schedule |
| GET | `/genres?kind=` | facet list |
| GET | `/media/{id}/related` | relations/recommendations |
| GET | `/attribution` | TMDB + AniList required notices |
| POST | `/device/progress` | anonymous device key, opaque payload |

### 4.3 Example

```http
GET /v1/search?q=frieren&kind=ANIME
```

```json
{
  "data": [
    {
      "id": "md_01JQ8Z6K3C",
      "kind": "ANIME",
      "title": { "display": "Frieren: Beyond Journey's End", "romaji": "Sousou no Frieren" },
      "year": 2023,
      "score": { "value": 8.9, "source": "ANILIST" },
      "artwork": { "poster": "…/w500/abc.jpg" },
      "episodeCount": 28
    }
  ],
  "meta": { "page": 1, "perPage": 24, "sources": ["anilist", "tmdb"] },
  "error": null
}
```

### 4.4 Compatibility policy

`/v1` is frozen once the app ships. Additive fields are allowed; breaking
changes require `/v2` and a 90-day overlap. An OpenAPI 3.1 document is generated
from the zod schemas and committed so the Android client can be checked against
it in CI.

---

## 5. Provider adapters and merge rules

```ts
interface MetadataProvider {
  id: 'anilist' | 'tmdb';
  supports(kind: MediaKind): boolean;
  search(q: string, opts: SearchOpts): Promise<ProviderHit[]>;
  getMedia(externalId: string): Promise<ProviderMedia | null>;
  getSeasons?(externalId: string): Promise<ProviderSeason[]>;
  getEpisodes?(externalId: string, season: number): Promise<ProviderEpisode[]>;
}
```

### Merge precedence

| Field | Winner | Fallback |
| --- | --- | --- |
| `kind` | TMDB (film/TV classification) | AniList `format` |
| Native/romaji title | AniList | TMDB `original_name` |
| English title | TMDB | AniList `title.english` |
| Synopsis | AniList (anime) / TMDB (others) | other provider |
| Score | AniList for anime (0–100 → 0–10), TMDB `vote_average` otherwise | — |
| Poster / backdrop / logo | TMDB (higher-res, textless options) | AniList cover/banner |
| Season structure | TMDB when `tmdb` ID exists | synthetic Single-season from AniList |
| Episode titles/stills | TMDB | AniList `streamingEpisodes`, then `Episode N` |
| Airing dates | AniList `airingSchedule` for anime | TMDB `air_date` |

### Resolution algorithm (the part that must be right)

1. Normalise the query: Unicode NFKC, lowercase, strip punctuation, collapse
   whitespace, fold `&`/`and`, drop leading articles.
2. Extract a season hint (`Season 3`, `3rd Season`, `Part 2`, `Cour 2`,
   `II`, trailing `2`–`10`) → `{ baseTitle, seasonHint }`.
   This idea is borrowed from Anivault-API's `extractSeasonHint`; re-implemented
   from scratch with tests.
3. Query providers in parallel with a per-provider timeout (1.2 s soft budget;
   return partial results flagged in `meta.sources`).
4. Score candidates: title similarity (trigram/Jaro-Winkler), year proximity,
   format compatibility, popularity prior.
5. Accept ≥ 0.82; between 0.6 and 0.82 keep as "possible match" and label it in
   the UI rather than silently guessing (the reference APIs silently fall back —
   a UX bug).
6. Persist accepted pairs in `media_external_ids` with `confidence`, so the
   second lookup is a single row read.
7. On a new external ID from a deep link, resolve lazily and store.

### Caching

| Bucket | TTL | Rationale |
| --- | --- | --- |
| `search` | 10 min | volatile |
| `media` | 6 h | metadata changes slowly |
| `season`/`episodes` | 12 h | airing updates |
| `airing` | 30 min | schedule |
| `trending` | 1 h | — |
| ID mapping | 30 days | effectively static |

Cache is keyed by provider + resource + locale + region. Conditional requests
(`If-None-Match`) pass through ETags. Respect TMDB's 6-month ceiling: an
`updated_at` older than 180 days is always re-fetched.

---

## 6. Playback design (the compliance boundary)

`sources` returns only rows whose host is in a hard-coded allowlist:

```ts
type SourceType =
  | 'TRAILER'            // official trailer (TMDB videos / AniList trailer)
  | 'OFFICIAL_EMBED'     // allowlisted partner player, iframe/WebView
  | 'OFFICIAL_DEEPLINK'  // open the licensed service app/site
  | 'USER_LIBRARY';      // user's own Jellyfin/Plex media
```

Allowlisted hosts: `youtube.com`/`youtu.be` (trailer, opened externally or via
the official IFrame player), `crunchyroll.com`, `netflix.com`,
`primevideo.com`, `hidive.com`, `disneyplus.com`, `hulu.com`, `bilibili.tv`,
plus the user's own configured server origin.

Enforcement, in order:

1. **Compile-time**: no scraper module exists in the repository. A CI check
   greps the source tree for the reference hosts and known resolver names and
   fails the build if any appear.
2. **Runtime**: `SourceService` validates `url` against the allowlist before
   serialising; anything else → `SOURCE_NOT_AUTHORIZED`, never emitted.
3. **Client**: `OFFICIAL_DEEPLINK` opens a Custom Tab; `OFFICIAL_EMBED` uses a
   `WebView` with `allowFileAccess = false`, `allowContentAccess = false`,
   domain allowlist and no JS bridge; `USER_LIBRARY` uses Media3 directly
   against the user's server with credentials in `EncryptedSharedPreferences`,
   never sent to our backend.
4. **No proxying**: the API never streams media bytes, so it never becomes a
   redistribution point.

`USER_LIBRARY` is the "watch anything you own" escape hatch: users point the app
at their own Jellyfin/Emby/Plex endpoint, the app queries *their* server for
their library, and playback is the user's own authorized copy. That keeps the
feature useful without turning AniVerse into a piracy front end.

Attribution surfaces: an About screen with the TMDB notice, "Powered by
AniList", and provider logos/links on every detail page that uses their data.

---

## 7. Android architecture

### 7.1 Stack

Kotlin 2.x, Compose (BOM), Material 3 with dynamic color + custom dark theme,
Navigation Compose (type-safe routes), Hilt, Retrofit + kotlinx.serialization,
OkHttp with ETag/interceptor cache, Coil 3, Room (catalog cache, library,
progress), DataStore (prefs, device key), Paging 3, Media3 ExoPlayer + HLS, PiP,
WorkManager (progress sync, catalog refresh), Baseline Profiles.

minSdk 26 · targetSdk 36 · JDK 17.

### 7.2 Modules

```
:app                     wiring, MainActivity, navigation host
:core:model              pure Kotlin domain types (Media, Season, Episode, Source)
:core:network            Retrofit services, DTOs, envelope + error mapping
:core:database           Room entities/DAOs, cache policy
:core:designsystem       theme, tokens, components (PosterCard, HeroBanner,
                         EpisodeRow, ChipRow, Empty/Error/Loading)
:feature:catalog         home, browse, search
:feature:details         detail, seasons, episode list, related
:feature:player          Media3 host, controls overlay, source picker
:feature:library         watchlist, history, continue watching, downloads (BYO)
:feature:settings        account-less prefs, content kinds, region, attribution
```

Rules: features depend on `core`, never on each other; all UI state is an
immutable `UiState` exposed as `StateFlow`; one-shot effects via `Channel`.

### 7.3 Screens

1. **Home** — kind tabs (Anime / Movies / TV / K-Drama), ambient hero, trending
   rail, continue-watching rail with progress, seasonal/now-airing, new episodes.
2. **Search** — debounced (300 ms) query, recent + suggested, kind/format/year
   filters, result grid with "possible match" badge where confidence is low.
3. **Details** — backdrop with gradient scrim, poster, title block, score chip,
   genres, synopsis (expandable), actions (watch/resume, watchlist, share),
   season selector (`Season 1 … N`, or "Movies" for films), episode list with
   still, number, title, runtime, air date, progress ring.
4. **Player** — Media3, custom overlay: play/pause, ±10 s, seek bar with
   chapter-less preview, speed, quality (HLS), audio/subtitle tracks, next
   episode, PiP, fullscreen/orientation lock, resume prompt.
5. **Library** — Continue Watching, Watchlist, History, Favorites; all local.
6. **Settings/About** — theme, region for providers, preferred audio, data saver,
   attribution, backend base URL (debug only).

### 7.4 Offline behaviour

- Catalog responses cached in Room keyed by request; stale-while-revalidate.
- Details and episode lists readable offline; artwork via Coil disk cache.
- Progress stored locally first, synced by WorkManager when online.
- Downloads only for `USER_LIBRARY` items (the user's own content).

### 7.5 Notes on the existing `Ani-app-c` code

The existing app is a good Compose skeleton but is bound to the Renime API
shape (`home`, `hindi-dub`, `sources/{episodeId}`, string slug IDs) and has no
seasons model, no Room, no paging, and a placeholder base URL. Plan: keep it as
the UI starting point (history preserved via subtree import), then:

| Keep | Rework | Remove |
| --- | --- | --- |
| Theme, components, nav shell, screen scaffolding | DTOs → new `/v1` contract, repositories → domain-first, DI → Hilt, StateFlow → UiState + paging | Renime-shaped endpoints, BuildConfig API key, Gson, single-season assumptions |

---

## 8. Repository layout

```
aniverse-platform/
├── README.md
├── docs/
│   ├── 01-repository-analysis.md
│   └── 02-architecture-and-plan.md
├── backend/
│   ├── src/{server,config,routes,controllers,services,providers,db,schemas}/
│   ├── migrations/
│   ├── test/                     fixtures + contract tests
│   ├── openapi.json              generated, committed
│   ├── Dockerfile
│   └── .env.example              TMDB_TOKEN, ANILIST_URL, DATABASE_URL, PORT
└── android/
    ├── app/  core/  feature/  gradle/libs.versions.toml
    └── .github/workflows/android.yml
```

Independence checklist: separate git history, separate `.env`, no reference to
`starlit-anime-voyage`, no Cloudflare bindings, no shared domain, no shared
analytics property.

---

## 9. Phased plan

Estimates assume one developer, part-time; adjust freely.

### Phase 0 — Foundation (2–3 days)

Deliverables: repo skeleton, ADRs (stack, playback boundary, licensing),
OpenAPI stub, CI that runs lint/typecheck on both sides.
Exit: `make dev` starts the API; an empty Android build passes in CI.

### Phase 1 — Backend core (4 days)

Fastify app, config validation (zod), Postgres via Drizzle/Kysely + migrations,
SQLite dev fallback, envelope/error middleware, request IDs, rate limiting,
`/health`, cache layer with TTL buckets, provider cache table.
Exit: integration tests for envelope, errors, caching, rate limits.

### Phase 2 — Metadata adapters + merge (6 days)

AniList GraphQL client (query builder, retry, 429 handling, budget), TMDB client
(v3 key + v4 bearer, region/locale), normalisers, merge precedence, resolution
algorithm, `media_external_ids`, persisted mapping, `/search` and `/media/{id}`.
Exit: golden-file tests for 20 titles covering romaji/English/season-hint cases;
search returns merged, deduped, ranked results in < 800 ms p95 with warm cache.

### Phase 3 — Seasons & episodes, all four kinds (4 days)

TMDB seasons/episodes, AniList airing schedules, synthetic single-season for
films, paged episode endpoints, `/calendar`, `/trending`, `/discover`, `/genres`.
Exit: one fixture per kind (anime series, anime film, live-action TV, K-drama)
returns correct season counts, episode counts and air dates.

### Phase 4 — Sources & attribution (3 days)

`SourceService` with allowlist, `SOURCE_NOT_AUTHORIZED` path, `/attribution`,
CI grep guard banishing scraper hosts, tests proving an unlisted URL cannot be
serialised.
Exit: property test — 10,000 random URLs, zero leak; `/sources` on a film
returns trailer + official links only.

### Phase 5 — Android rebase (8 days)

Import `Ani-app-c` history, new module graph, Hilt, kotlinx.serialization,
`:core:network` against the real contract, Room cache, Paging 3, home/search/
details/library on live data with loading/error/empty states.
Exit: all four kinds browse and open details; airplane-mode shows cached data.

### Phase 6 — Player & progress (5 days)

Media3 host, custom controls, HLS qualities, audio/subtitle tracks, PiP,
resume, next-episode, continue-watching rails, WorkManager progress sync.
Exit: playback of an allowlisted source on device; resume within ±2 s;
Deep link from an official provider returns to the app correctly.

### Phase 7 — Hardening & release (5 days)

Performance (startup budget, baseline profile, image prefetch), accessibility
(talkback, contrast, touch targets), R8 rules, app icon/splash, About/attribution,
error taxonomy in UI, offline edge cases, release CI signing, APK + AAB.
Exit: cold start < 1.5 s on a mid-range device; zero lint errors; signed artifact.

**Total: roughly 5–6 weeks part-time**, backend first so the client is never
built against a guess.

---

## 10. Testing strategy

| Layer | Tooling | What it proves |
| --- | --- | --- |
| Backend unit | Vitest | normalisers, merge precedence, season hints, allowlist |
| Backend integration | Vitest + Fastify inject + SQLite | routes, envelope, caching, migrations |
| Contract | OpenAPI snapshot + zod | app DTOs match the documented shape |
| Upstream fixtures | recorded JSON in `test/fixtures` | no live calls in CI |
| Android unit | JUnit + Turbine + MockWebServer | mappers, ViewModels, error mapping |
| Android UI | Compose test rule | details→episode→player path, empty/error states |
| Manual matrix | 1 low-end phone, 1 tablet, Android 8/12/16 | player, PiP, rotation |

Live-provider smoke tests run on a schedule against real APIs with a low budget,
never in PR CI.

---

## 11. CI/CD & distribution

- `backend.yml`: typecheck, lint, test, build Docker image, push on tag.
- `android.yml`: `assembleDebug` + unit tests + lint, upload APK artifact;
  release job signs with a keystore from repository secrets.
- Deploy: Docker image → Fly/Railway + managed Postgres; migrations run as a
  release step; `/health` gates the rollout.
- Distribution: internal APK track first. Google Play only after the content
  policy review in §12; F-Droid is a fallback for a metadata/tracker-only build.

Local note: this machine has JDK 17 but no Android SDK, so APK builds happen in
GitHub Actions until an SDK is installed here.

---

## 12. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Reference repos are unlicensed | legal claim if code is copied | pattern-only re-implementation, ADR recorded, no file copied |
| Scraper temptation | takedown, store removal | allowlist + CI guard + no proxy; `USER_LIBRARY` as the alternative |
| AniList 403s / rate limits | degraded search | IP allowlist-friendly host, cache, budget, TMDB-only fallback flagged in `meta` |
| TMDB attribution breach | API key revocation | About screen, per-detail attribution, review checklist |
| TMDB 6-month cache rule | compliance | `updated_at` hard ceiling |
| Title matching errors | wrong episode list | confidence scoring + visible "possible match" label, manual override table |
| Key leakage | quota theft | keys only server-side; app key is public and rate-limited |
| Android SDK absent locally | slow feedback | CI-first build loop, install SDK if needed |
| Scope creep into social features | delays v1 | explicitly out of scope |

---

## 13. Decisions needed before Phase 1

1. Backend stack: **Fastify + Postgres** (recommended) / Kotlin Ktor / Workers.
2. Android starting point: **extend `Ani-app-c`** (recommended) / fresh module.
3. Playback scope: **trailers + official deep links + BYO Jellyfin/Plex**
   (recommended) — confirm this is the intended meaning of "authorized".
4. Distribution: internal APK / Play Store / F-Droid.
