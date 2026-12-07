import type { MediaKind, MediaRef, ProviderId } from "../types";

/**
 * Stateless identifiers.
 *
 *   media    anime:anilist:154587        movie:tmdb:603
 *   season   anime:anilist:154587:s1
 *   episode  anime:anilist:154587:s1:e3
 *
 * Because the ID carries its provider and kind, every endpoint can resolve a
 * resource without a database round trip. D1 is a cache and mapping store,
 * not a prerequisite for serving a request.
 */

const MEDIA_RE = /^(anime|movie|tv|kdrama):(anilist|tmdb):([A-Za-z0-9_-]+)$/;
const SEASON_RE = /^(anime|movie|tv|kdrama):(anilist|tmdb):([A-Za-z0-9_-]+):s(\d{1,3})$/;
const EPISODE_RE = /^(anime|movie|tv|kdrama):(anilist|tmdb):([A-Za-z0-9_-]+):s(\d{1,3}):e(\d{1,4})$/;

const KIND_BY_SLUG: Record<string, MediaKind> = {
  anime: "ANIME",
  movie: "MOVIE",
  tv: "TV",
  kdrama: "KDRAMA",
};

const SLUG_BY_KIND: Record<MediaKind, string> = {
  ANIME: "anime",
  MOVIE: "movie",
  TV: "tv",
  KDRAMA: "kdrama",
};

export function encodeMediaId(ref: MediaRef): string {
  return `${SLUG_BY_KIND[ref.kind]}:${ref.provider}:${ref.externalId}`;
}

export function encodeSeasonId(mediaId: string, seasonNumber: number): string {
  return `${mediaId}:s${seasonNumber}`;
}

export function encodeEpisodeId(mediaId: string, seasonNumber: number, episodeNumber: number): string {
  return `${mediaId}:s${seasonNumber}:e${episodeNumber}`;
}

export function parseMediaId(id: string): MediaRef | null {
  const m = MEDIA_RE.exec(id);
  if (!m) return null;
  const kind = KIND_BY_SLUG[m[1] ?? ""];
  if (!kind) return null;
  return { kind, provider: m[2] as ProviderId, externalId: m[3] ?? "" };
}

export interface ParsedSeasonId {
  media: MediaRef;
  number: number;
}

export function parseSeasonId(id: string): ParsedSeasonId | null {
  const m = SEASON_RE.exec(id);
  if (!m) return null;
  const kind = KIND_BY_SLUG[m[1] ?? ""];
  if (!kind) return null;
  return {
    media: { kind, provider: m[2] as ProviderId, externalId: m[3] ?? "" },
    number: Number(m[4]),
  };
}

export interface ParsedEpisodeId {
  media: MediaRef;
  season: number;
  episode: number;
}

export function parseEpisodeId(id: string): ParsedEpisodeId | null {
  const m = EPISODE_RE.exec(id);
  if (!m) return null;
  const kind = KIND_BY_SLUG[m[1] ?? ""];
  if (!kind) return null;
  return {
    media: { kind, provider: m[2] as ProviderId, externalId: m[3] ?? "" },
    season: Number(m[4]),
    episode: Number(m[5]),
  };
}

/** True when the ref is a TMDB resource (seasons/episodes come from TMDB). */
export function isTmdbRef(ref: MediaRef): boolean {
  return ref.provider === "tmdb";
}
