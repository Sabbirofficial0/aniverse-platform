# AniVerse API

Metadata aggregation for the AniVerse Android app. Cloudflare Workers + D1,
TypeScript, tested with Vitest.

AniList and TMDB are the only data sources. Playback is limited to authorized
destinations: official trailers, licensed-provider deep links and the user's
own library. There is no scraper, resolver or video proxy in this codebase, and
a CI test fails if an unlicensed host is ever added.

## Endpoints

All routes are under `/v1`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | liveness, provider configuration |
| GET | `/search?q=&kind=&page=` | federated AniList + TMDB search |
| GET | `/trending?kind=&page=` | trending rail |
| GET | `/discover?kind=&genre=&year=&page=` | browse grid |
| GET | `/genres?kind=` | facet list |
| GET | `/media/{id}` | details |
| GET | `/media/{id}/seasons` | seasons (synthetic S1 for films) |
| GET | `/media/{id}/sources` | authorized sources |
| GET | `/seasons/{id}/episodes` | paged episode list |
| GET | `/episodes/{id}` | single episode + parent media |
| GET | `/episodes/{id}/sources` | authorized sources for the title |
| GET | `/attribution` | TMDB / AniList notices |

`kind` is one of `ANIME`, `MOVIE`, `TV`, `KDRAMA`.

### IDs

IDs are self-describing, so a request needs no database lookup:

```
media    anime:anilist:154587     movie:tmdb:603     kdrama:tmdb:87739
season   anime:anilist:154587:s1
episode  anime:anilist:154587:s1:e3
```

### Envelope

```json
{
  "data": {},
  "meta": { "requestId": "req_…", "sources": ["anilist"], "degraded": false },
  "error": null
}
```

Errors carry a code: `BAD_REQUEST`, `NOT_FOUND`, `UPSTREAM_ERROR`,
`RATE_LIMITED`, `SOURCE_NOT_AUTHORIZED`, `INTERNAL_ERROR`.

## Local development

```bash
pnpm install
cp .dev.vars.example .dev.vars     # add TMDB_TOKEN
pnpm test                         # 41 tests, no network
pnpm typecheck
pnpm dev                          # requires wrangler/workerd
```

`wrangler dev` needs a platform that workerd supports (macOS/Linux x64 or
arm64). It cannot run on Android/Termux — use CI or a desktop for that.

### AniList from Cloudflare

AniList is known to reject Cloudflare egress IPs with `403 manually blocked`.
The API handles it: `GET /health` reports the transport, search falls back to
TMDB, and `meta.sources` / `meta.degraded` tell the client what happened.

To keep AniList data, run any small relay (a Worker on a non-CF host, a VPS, a
home server) that forwards the GraphQL POST and set:

```bash
wrangler secret put ANILIST_RELAY_URL
```

## Deploy

```bash
wrangler d1 create aniverse                 # copy the id into wrangler.toml
wrangler d1 execute aniverse --remote --file=./migrations/0001_init.sql
wrangler secret put TMDB_TOKEN
wrangler deploy
```

### TMDB key

Both forms work: a v3 API key (`api_key` query parameter) or a v4 bearer token
(`Authorization: Bearer …`, detected by the `eyJ` prefix). The key never leaves
the Worker.

## Design notes

- **Stateless resolution.** Provider refs are encoded in the ID; D1 is only a
  cache and an external-ID map.
- **Persisted matching.** AniList → TMDB pairs are scored once
  (`0.82` accept threshold), cached for 30 days and written to
  `media_external_ids`. Weak matches are never guessed.
- **Season hints.** `"Saga of Tanya the Evil II"` is reduced to its base title
  plus season 2 before a TMDB search — TMDB models a series as one show with
  numbered seasons.
- **No silent fallback.** Unknown kinds are a `400`; a blocked provider sets
  `degraded` instead of pretending the catalog is complete.
