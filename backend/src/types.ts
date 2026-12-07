export interface Env {
  DB?: D1Database;
  TMDB_TOKEN: string;
  ANILIST_RELAY_URL?: string;
  APP_KEY?: string;
  DEFAULT_REGION?: string;
  CACHE_TTL_FACTOR?: string;
}

export type MediaKind = "ANIME" | "MOVIE" | "TV" | "KDRAMA";
export type ProviderId = "anilist" | "tmdb";

export const MEDIA_KINDS: readonly MediaKind[] = ["ANIME", "MOVIE", "TV", "KDRAMA"];

export interface MediaRef {
  kind: MediaKind;
  provider: ProviderId;
  externalId: string;
}

export interface Artwork {
  poster?: string | null;
  backdrop?: string | null;
  logo?: string | null;
  color?: string | null;
}

export interface LocalizedTitle {
  display: string;
  english?: string | null;
  romaji?: string | null;
  native?: string | null;
  synonyms?: string[];
}

export interface Score {
  value: number;
  source: ProviderId;
  votes?: number | null;
}

export interface MediaSummary {
  id: string;
  kind: MediaKind;
  title: LocalizedTitle;
  year?: number | null;
  status?: string | null;
  format?: string | null;
  synopsis?: string | null;
  genres: string[];
  score?: Score | null;
  artwork: Artwork;
  seasonCount?: number | null;
  episodeCount?: number | null;
  runtimeMinutes?: number | null;
  confidence?: number;
}

export interface MediaDetail extends MediaSummary {
  adult: boolean;
  synonyms: string[];
  externalIds: Record<string, string | number | null>;
}

export interface Season {
  id: string;
  mediaId: string;
  number: number;
  title: string;
  year?: number | null;
  episodeCount: number;
  overview?: string | null;
  poster?: string | null;
}

export interface Episode {
  id: string;
  seasonId: string;
  number: number;
  absoluteNumber?: number | null;
  title?: string | null;
  synopsis?: string | null;
  airDate?: string | null;
  runtimeMinutes?: number | null;
  still?: string | null;
}

export type SourceType = "TRAILER" | "OFFICIAL_EMBED" | "OFFICIAL_DEEPLINK";
export type AudioTrack = "SUB" | "DUB" | "MULTI" | "UNKNOWN";

export interface PlaybackSource {
  id: string;
  type: SourceType;
  provider: string;
  label: string;
  url: string;
  audio: AudioTrack;
  quality?: string | null;
  requiresAuth: boolean;
  license: string;
}

export interface ProviderHit {
  ref: MediaRef;
  media: MediaSummary;
  rawTitle: string;
  rawYear: number | null;
}

export interface SearchMeta {
  page: number;
  perPage: number;
  total: number;
  sources: ProviderId[];
  degraded: boolean;
}

export interface Page<T> {
  items: T[];
  meta: SearchMeta;
}
