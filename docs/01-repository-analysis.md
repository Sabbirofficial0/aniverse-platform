# Reference Repository Analysis

Date: 2026-12-07
Method: read-only inspection through the GitHub API and raw file fetches.
Nothing was cloned, executed, or copied into this project.

---

## 1. Summary table

| | AniVault | Renime-API | Anivault-API |
| --- | --- | --- | --- |
| Owner | SH0MIK | itzzzDark | SH0MIK |
| Language | TypeScript | JavaScript | TypeScript |
| Runtime | Cloudflare Workers | Node ≥18 / Express 4 | Node ≥20 / Express 4 |
| Files | 246 | 57 | 29 |
| Stars / forks | 17 / 6 | 8 / 11 | 43 / 53 |
| License | **none (all rights reserved)** | **ISC** (permissive) | **none (all rights reserved)** |
| Purpose | Full streaming + tracking site | Hindi/Tamil/Telugu dub scraper API | Stream resolver + metadata service |
| Data sources | MAL/Jikan/AniList + scraper API | animesalt, watchanimeworld | animeheaven, anikoto, desidub, megaplay, MAL, AniList, TMDB, Kitsu |
| Reusable code | **no** | yes, with ISC notice | **no** |

Two out of three repositories grant **no license at all**. Under default
copyright, that means no right to copy, modify or redistribute the code,
even privately, even with attribution. Only *ideas and interface shapes* are
usable from them.

---

## 2. AniVault (`SH0MIK/AniVault`)

### What it actually is

A server-rendered monolith on Cloudflare Workers. Not an SPA: every route
builds HTML strings from `src/render/*.ts` and streams them back. Hono is used
as the router, D1 as the database, KV as the API cache, R2 for avatars.

```
Browser
  └─ Hono Worker (src/index.ts)
       ├─ src/routes/*.ts        page routes (home, browse, anime, watch, profile, admin…)
       ├─ src/render/*.ts        HTML/CSS/JS emitted as template strings
       ├─ src/lib/*.ts           domain logic (lists, history, points, badges, notifications)
       ├─ src/lib/scrapers/*     animeheaven, reanime
       └─ D1 + KV + R2
```

### Dependencies

Three runtime dependencies only: `hono`, `bcryptjs`, `@xhayper/discord-rpc`.
Everything else is hand-rolled. Notably there is no ORM — raw D1 SQL.

### Data model (from `migrations/`)

`push_tokens`, `bug_reports`, `anime_comments`, `scraper_art_cache`,
`homepage_cache`, `points_store`, `user_cosmetic_settings`, `anime_watch_history`,
`follows`, `hoshika_identity_map`, plus banner/hero metadata. This is a
**social tracking product**, not a catalog service: the schema is organised
around users and watch state, and anime rows are denormalised per feature.

### API surface worth noting

The site already exposes mobile-oriented JSON routes — `api-mobile-home`,
`api-mobile-discover`, `api-mobile-content`, `api-mobile-auth`, plus
`api-lists`, `api-videos`, `api-scraper`. So an "AniVerse mobile API" shape
already exists conceptually: home sections, paged discovery, content detail,
list mutations.

### Its `android/` folder is *not* an app

Important to state plainly: the Android module is a ~120-line `MainActivity`
that loads `https://www.anivault.co/` in a `WebView` and injects JavaScript to
report playback state to a **proprietary Discord Social SDK AAR**. No Compose,
no native screens, no media stack. It is a Discord Rich Presence shell. It is
neither a template nor a licence to copy the AAR.

### Patterns worth re-implementing (concepts only)

- Cache buckets with per-domain TTLs (`homepage_cache`, `scraper_art_cache`).
- Identity mapping table so one title can carry several provider IDs
  (`hoshika_identity_map`) — this is the single most valuable idea across all
  three repos.
- Progressive "resume where you left off" state per user and per episode.
- Artwork fallback chain: AniList → TMDB → Kitsu.

### Do not take

Source, CSS, logo/icon assets, the Discord AAR, the Hono route table.

---

## 3. Renime-API (`itzzzDark/Renime-API`)

### Architecture

A clean, small, conventional Express layering. This is the only repo with a
usable license, and also the only one with a genuinely tidy structure:

```
server.js
src/router.js → src/routes/index.js
  ├─ controllers/   one class per concern, thin
  ├─ extractors/    HTML parsing per concern (cheerio)
  ├─ config/        providers.js, user-agents.js
  ├─ middleware/    error, not-found, response, validation (zod)
  └─ utils/         errors, http, logger, response, validation
```

### Dependencies

`axios`, `cheerio`, `compression`, `cors`, `dotenv`, `express`, `helmet`,
`zod`. Nothing exotic; no database, no auth, no key management.

### Response contract

Uniform envelope, applied by `utils/response.js`:

```json
{ "success": true, "data": {}, "message": "…", "timestamp": "ISO-8601" }
{ "success": false, "error": "…", "message": "…", "timestamp": "ISO-8601" }
{ "success": true, "data": { "items": [], "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 } } }
```

### Endpoints

`GET /api/health`, `/api/providers`, `/api/home`, `/api/search?q=`,
`/api/info/:id`, `/api/episodes/:id/:season`, `/api/embed/:id`,
`/api/category/*`, `/api/letter/*`, `/api/scrape?url=`.

### Provider registry

A fixed map with aliases and a default, resolved by `resolveProvider()`:

```js
animesalt:      { baseUrl, aliases: ['animesalt','salt','as'] }
watchanimeworld:{ baseUrl, aliases: ['watchanimeworld','waw','animeworld','awi'] }
DEFAULT_PROVIDER = 'animesalt'
```

Unknown values silently fall back to the default — convenient, but it hides
typos; a v1 API should return `400` instead.

### Shapes

- `home` → named sections: `newestDrops`, `newAnimeArrivals`, `cartoonSeries`,
  `animeMovies`, `cartoonFilms`, `mostWatchedShows`, `mostWatchedFilms`.
- list item → `{ id, type: "series"|"movie", title, image, season?, episodes?, rank? }`.
- `episodes/:id/:season` and `embed/:id` are string-id based, i.e. the client
  passes the site's own slug.

### Assessment

Good infrastructure skeleton, wrong content source. The `type: series|movie`
enum is too narrow for anime/movie/TV/K-drama and there is no season model
beyond a URL segment. ISC permits reuse with the copyright notice retained,
but its entire value lies in scraping two unlicensed streaming sites, which
AniVerse will not do.

---

## 4. Anivault-API (`SH0MIK/Anivault-API`)

### Architecture

Express + TypeScript, single flat route file (`src/routes.ts`, ~large) that
composes isolated scrapers and resolvers:

```
src/routes.ts
  ├─ scrapers/{anilist,tmdb,kitsu,mal,anikoto,animeheaven,desidub,megaplay}.ts
  ├─ providers/{routes,zokoanime}.ts
  ├─ resolvers/megacloud.ts
  └─ utils/{cache,fetch,mapper}.ts
```

### Dependencies

`axios`, `cheerio`, `cors`, `crypto-js`, `express`, `express-rate-limit`,
`node-cache`. `crypto-js` exists to reproduce MegaCloud's player decryption.

### The valuable part: ID resolution

`utils/mapper.ts` defines the concept the whole product rests on:

```ts
interface SiteIds {
  anilistId, malId, title, altTitle?,
  siteIds: { zoro?, gogoanime?, animeheaven?, anidao?, anikoto?, desidub? }
}
```

with `malToAnilist()` (AniList GraphQL `Media(idMal:)`), and per-source slug
lookup that scores title similarity and rejects weak matches
(`MIN_MATCH_SCORE`), trying `altTitle` (English vs romaji) as a second pass.
That is a genuinely good design: **canonical ID + many provider IDs + a
title-similarity fallback**, with graceful degradation when AniList is down.

### The metadata part

- AniList via GraphQL: current season, top-N banners, streaming-episode titles
  and thumbnails. Comment in the code notes AniList 403s Cloudflare Workers'
  IP ranges — which is why their Worker calls this Railway service instead.
- TMDB: posters, backdrops, transparent logos, episode stills. It documents the
  real-world pain point: TMDB treats an anime as **one show with many seasons**,
  so `"Saga of Tanya the Evil II"` must be reduced to its base title plus a
  season hint before searching. `extractSeasonHint()` handles "Season N",
  "2nd Season", "Part N", "Cour N", roman numerals and trailing digits.
- Kitsu as last-resort art fallback.
- MAL scraped directly to replace Jikan (details, characters, themes, videos,
  recommendations, external links).

### The playback part

`/api/servers`, `/api/watch/:source/:id/:ep/:type`, plus an HLS proxy that
rewrites playlists line by line (`#EXT-X-KEY`, `#EXT-X-MEDIA`, `#EXT-X-MAP`
`URI=` attributes; variant and segment URLs) and promotes the first audio
rendition to `DEFAULT=YES`.

This exists to defeat CORS and referer checks on unlicensed streams. It is
also a traffic-laundering service: every byte is proxied through the API host.
**AniVerse will not implement this** — metadata and authorized sources don't
need a proxy, and proxying third-party video is exactly the liability we are
avoiding.

### Assessment

Best source of architectural ideas (`mapper`, season-hint normalisation,
per-domain cache TTLs, art fallback chain). Unlicensed, so re-implement, don't
copy. It is anime-only: no movies, no TV, no K-drama.

---

## 5. Cross-cutting analysis

| Concern | What exists | What AniVerse needs |
| --- | --- | --- |
| Canonical identity | ad-hoc `SiteIds` object, rebuilt per request | first-class `media` + `media_external_ids` table, persisted mapping |
| Seasons | URL segment or none | real `seasons` rows for TV, synthetic S1 for films |
| Episodes | titles scraped from player pages | TMDB episode data, AniList count/airing as fallback |
| Search | single provider | federated search across AniList + TMDB, merged and ranked |
| Caching | `node-cache` TTL buckets | same idea, plus conditional requests and ETag |
| Errors | `{success:false,error}` | typed error codes + request IDs |
| Rate limiting | `express-rate-limit`, global | per-IP + upstream budget per provider |
| Auth | sessions/cookies | device-scoped anonymous identity; no password DB required for v1 |
| Playback | scraped streams + proxy | trailers, official deep links, allowlisted embeds, BYO library |
| Content kinds | anime (+ "cartoon") | anime, movie, TV, K-drama as first-class |

### None of them solve

1. Movies, general TV and K-drama in one model.
2. Official-source-only playback.
3. Offline-first mobile behaviour (all three are online-only web services).
4. Attribution obligations for TMDB / AniList.
5. A versioned public contract (`/v1`) with deprecation policy.

---

## 6. License and compliance findings

### 6.1 Repository licenses

| Repo | Evidence | Verdict |
| --- | --- | --- |
| AniVault | `/license` → 404; no `LICENSE`; `package.json` has no `license` field | **All rights reserved.** No code, CSS, images or assets. |
| Anivault-API | `/license` → 404; no `LICENSE`; no `license` field in `package.json` | **All rights reserved.** Reference only. |
| Renime-API | `LICENSE` = ISC, © 2025 Dark & Pyro Team | Copying allowed **with the notice retained**. Their own disclaimer limits it to "educational and research purposes". |
| AniVault `discord_partner_sdk.aar` | vendored proprietary Discord SDK | Not redistributable. |

Reading a public repository is not a licence. Absence of a licence is the
opposite of permissive: it is the default of exclusive rights.

### 6.2 Upstream content rights

All three projects depend on scraping or proxying **unlicensed streaming
sites** (`animesalt`, `watchanimeworld`, `anikoto`, `animeheaven`, `desidub`,
`megaplay`, `zokoanime`). The streams themselves are infringing copies; the
scrapers only locate them. Building AniVerse on that foundation means:

- DMCA / takedown exposure for the operator of the API,
- app-store rejection under Google Play's Intellectual Property and
  Device & Network Abuse policies,
- immediate domain blocking in several jurisdictions,
- no ability to publish under a real brand.

That is why the plan below restricts playback to authorized sources and
treats the reference scrapers strictly as documentation of what *not* to build.

### 6.3 Third-party API terms (to verify before launch)

- **TMDB** — free for non-commercial use with attribution; the required notice
  is "This product uses the TMDB API but is not endorsed or certified by TMDB."
  Caching of TMDB data is time-limited (6 months), images may be hot-linked
  from `image.tmdb.org`, and commercial use needs a commercial agreement.
- **AniList** — free GraphQL API, non-commercial, rate-limited (roughly
  90 req/min, degrading under load), attribution + link back required.
- **AniList/TMDB artwork** — display permitted under those terms; do not
  re-host as your own asset library or use in marketing.
- Kitsu is a fallback only; its API is unofficial-but-public and can change.

Both keys must live **only in the backend**. The current `Ani-app-c` build puts
`ANIVERSE_API_KEY` in `BuildConfig`; that is acceptable only for a *public,
non-secret* app identifier, never for a TMDB token.

---

## 7. What we take, what we leave

**Take as patterns (re-implemented, original code)**

1. Layered backend with a single response envelope and zod-validated queries.
2. Provider/adapter registry with explicit IDs, no silent fallbacks.
3. Canonical ID + external ID map, with title-similarity resolution and an
   alternate-title retry.
4. Season-hint normalisation before TMDB search (roman numerals, "Part N", …).
5. Per-domain cache TTL buckets.
6. Artwork fallback ordering.
7. UI concepts: ambient hero, continue-watching row with progress, season
   selector with episode thumbnails, overlay player controls.

**Leave behind**

1. Every scraper and resolver (`anikoto`, `animeheaven`, `desidub`,
   `megaplay`, `zokoanime`, `megacloud`).
2. The HLS/video/subtitle proxy and playlist rewriter.
3. WebView-shell Android approach and the Discord SDK AAR.
4. Any AniVault HTML/CSS/JS/asset.
5. Shared `SiteIds`-per-request design, replaced by persisted mappings.
