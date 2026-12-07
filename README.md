# AniVerse Platform (Android + independent backend)

This is a **new, standalone project**. It is intentionally not part of
`starlit-anime-voyage` (the existing AniVerse website) and shares no code,
database, deployment or Cloudflare account with it. The website repo is
untouched.

| Folder | What it is |
| --- | --- |
| `docs/01-repository-analysis.md` | Read-only audit of the three reference repositories: architecture, dependencies, API shapes, licenses. |
| `docs/02-architecture-and-plan.md` | Target architecture, API contract, domain model, playback/compliance design, phased plan. |
| `docs/03-api.md` | The `/v1` contract as implemented: endpoints, ids, envelope, errors, degradation. |
| `backend/` | AniVerse API — Cloudflare Worker, AniList + TMDB metadata, authorized sources only. |
| `android/` | Fresh Kotlin / Jetpack Compose app: Home, Search, Details, Library, Player. |

## Status

| Piece | State |
| --- | --- |
| Backend (Workers + D1) | `/v1` implemented: health, search, trending, discover, genres, media, seasons, episodes, sources, attribution. 41 Vitest tests, `tsc --noEmit` clean. |
| Android app | Compose UI, Retrofit client, DataStore library, Media3 player, unit tests. Builds in CI; no APK has been built on this machine (no Android SDK). |
| Deployment | Not deployed. `wrangler`/`workerd` cannot run on Android/Termux — deploy from CI or a desktop. |

## Ground rules

1. **No copying.** Two of the three reference repositories have no license
   (all rights reserved). Patterns may be studied and re-implemented; source
   code, CSS, assets and bundled SDKs may not be copied.
2. **No scraping of streaming sites.** The reference APIs exist to scrape
   unlicensed hosts. AniVerse consumes official metadata APIs (AniList, TMDB)
   and only plays content from authorized sources.
3. **No coupling to the website.** Separate repo, separate database, separate
   deploy target, separate secrets.

## Playback policy

The API never resolves a stream. `/v1/.../sources` returns only:

- `TRAILER` — official YouTube trailers,
- `OFFICIAL_EMBED` — a licensed provider embed, when one exists,
- `OFFICIAL_DEEPLINK` — links to Crunchyroll, Netflix, Prime Video, HIDIVE,
  Disney+, Hulu, Apple TV+, Bilibili, iQIYI, Viu, WeTV.

Jellyfin/Plex is a bring-your-own-server option in the client. There is no
HLS proxy, no embed extractor and no scraper; `backend/test/sources.test.ts`
fails if an unlicensed host is ever allowlisted.

## Quick start

```bash
# backend
cd backend
pnpm install
cp .dev.vars.example .dev.vars      # TMDB_TOKEN
pnpm test                           # 41 tests, no network
pnpm typecheck
pnpm dev                            # needs wrangler/workerd (not on Android)

# android
cd ../android
echo "aniverse.api.base.url=https://aniverse-api.example.workers.dev/" >> local.properties
./gradlew assembleDebug             # needs an Android SDK
```

Deploy steps, AniList relay notes and the TMDB key format are in
[`backend/README.md`](backend/README.md). App architecture is in
[`android/README.md`](android/README.md).

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB.
Metadata provided by AniList (https://anilist.co). Both notices are served by
`GET /v1/attribution` and shown on the details screen.
