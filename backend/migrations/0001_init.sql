-- AniVerse API schema (D1 / SQLite dialect)
-- Metadata is resolved statelessly from provider refs; D1 stores caches and
-- the provider-ID mapping that makes repeat lookups cheap.

CREATE TABLE IF NOT EXISTS provider_cache (
  key        TEXT PRIMARY KEY,
  payload    TEXT NOT NULL,
  fetched_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_provider_cache_expiry ON provider_cache(expires_at);

-- Canonical ID <-> provider ID mapping. `media_id` is the AniVerse ref
-- ("anime:anilist:154587"); provider rows point at TMDB/AniList/IMDb ids.
CREATE TABLE IF NOT EXISTS media_external_ids (
  media_id    TEXT NOT NULL,
  provider    TEXT NOT NULL,
  external_id TEXT NOT NULL,
  confidence  REAL NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (provider, external_id)
);

CREATE INDEX IF NOT EXISTS idx_media_external_ids_media ON media_external_ids(media_id);
