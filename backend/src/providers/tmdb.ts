import { ApiError, notFound, upstream } from "../lib/http";
import { encodeMediaId } from "../lib/ids";
import { cacheTtl, type AppContext } from "../lib/context";
import { TTL } from "../lib/cache";
import type {
  Artwork,
  Episode,
  MediaDetail,
  MediaKind,
  MediaSummary,
  PlaybackSource,
  ProviderHit,
  Season,
} from "../types";

const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";
const TIMEOUT_MS = 8000;

/** TMDB genre ids, inlined so a details request never needs a second call. */
const GENRES: Record<"movie" | "tv", Record<number, string>> = {
  movie: {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
    99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
    27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Science Fiction",
    10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western",
  },
  tv: {
    10759: "Action & Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
    99: "Documentary", 18: "Drama", 10751: "Family", 10762: "Kids", 9648: "Mystery",
    10763: "News", 10764: "Reality", 10765: "Sci-Fi & Fantasy", 10766: "Soap",
    10767: "Talk", 10768: "War & Politics", 37: "Western",
  },
};

export const TMDB_PROVIDER_HOSTS: Record<number, { label: string; host: string }> = {
  8: { label: "Netflix", host: "https://www.netflix.com" },
  9: { label: "Prime Video", host: "https://www.primevideo.com" },
  15: { label: "Hulu", host: "https://www.hulu.com" },
  283: { label: "Crunchyroll", host: "https://www.crunchyroll.com" },
  337: { label: "Disney+", host: "https://www.disneyplus.com" },
  1968: { label: "HIDIVE", host: "https://www.hidive.com" },
  350: { label: "Apple TV+", host: "https://tv.apple.com" },
  192: { label: "YouTube", host: "https://www.youtube.com" },
};

interface TmdbVideo {
  key?: string;
  site?: string;
  type?: string;
  official?: boolean;
  name?: string;
}

interface TmdbRegionProvider {
  provider_id: number;
  provider_name: string;
}

interface TmdbRegion {
  link?: string;
  flatrate?: TmdbRegionProvider[];
  free?: TmdbRegionProvider[];
  ads?: TmdbRegionProvider[];
}

interface TmdbMovieRaw {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: Array<{ id: number; name: string }>;
  runtime?: number | null;
  adult?: boolean;
  original_language?: string;
  status?: string;
  genre_ids?: number[];
  external_ids?: { imdb_id?: string | null };
  videos?: { results?: TmdbVideo[] };
  "watch/providers"?: { results?: Record<string, TmdbRegion> };
}

interface TmdbTvRaw {
  id: number;
  name?: string;
  original_name?: string;
  overview?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: Array<{ id: number; name: string }>;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: Array<{
    season_number: number;
    name?: string;
    overview?: string;
    air_date?: string | null;
    episode_count?: number;
    poster_path?: string | null;
  }>;
  origin_country?: string[];
  original_language?: string;
  adult?: boolean;
  status?: string;
  genre_ids?: number[];
  external_ids?: { imdb_id?: string | null };
  videos?: { results?: TmdbVideo[] };
  "watch/providers"?: { results?: Record<string, TmdbRegion> };
}

interface TmdbSeasonRaw {
  season_number: number;
  episodes?: Array<{
    episode_number: number;
    name?: string;
    overview?: string;
    air_date?: string | null;
    runtime?: number | null;
    still_path?: string | null;
  }>;
}

function yearOf(date?: string | null): number | null {
  if (!date) return null;
  const year = Number(date.slice(0, 4));
  return Number.isFinite(year) && year > 1900 ? year : null;
}

function img(path: string | null | undefined, size: string): string | null {
  return path ? `${IMG}/${size}${path}` : null;
}

function genreNames(
  raw: Array<{ id: number; name: string }> | undefined,
  kind: "movie" | "tv",
): string[] {
  if (raw?.length) return raw.map((g) => g.name);
  return [];
}

function mapKind(kind: MediaKind, source: "movie" | "tv", language?: string, genres?: number[]): MediaKind {
  if (kind === "KDRAMA") return "KDRAMA";
  if (kind === "ANIME") return "ANIME";
  if (source === "movie") return "MOVIE";
  if (language === "ja" && genres?.includes(16)) return "ANIME";
  return "TV";
}

export class Tmdb {
  constructor(private readonly ctx: AppContext) {}

  private get token(): string {
    return this.ctx.env.TMDB_TOKEN ?? "";
  }

  private async request<T>(
    path: string,
    params: Record<string, string | number | boolean | undefined> = {},
  ): Promise<T> {
    if (!this.token) {
      this.ctx.degraded = true;
      throw new ApiError("UPSTREAM_ERROR", "TMDB is not configured", 503, { provider: "tmdb" });
    }

    const url = new URL(`${BASE}${path}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
    }
    url.searchParams.set("language", "en-US");

    const headers: Record<string, string> = { Accept: "application/json" };
    if (this.token.startsWith("eyJ")) headers.Authorization = `Bearer ${this.token}`;
    else url.searchParams.set("api_key", this.token);

    let response: Response;
    try {
      response = await this.ctx.fetch(url.toString(), {
        headers,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.ctx.degraded = true;
      throw upstream("tmdb", error instanceof Error ? error.message : "network failure");
    }

    if (response.status === 404) throw notFound("TMDB resource not found");
    if (!response.ok) {
      this.ctx.degraded = true;
      throw upstream("tmdb", `HTTP ${response.status}`);
    }
    this.ctx.usedProviders.add("tmdb");
    return (await response.json()) as T;
  }

  private get region(): string {
    return this.ctx.region;
  }

  async search(kind: MediaKind, query: string, page: number): Promise<ProviderHit[]> {
    const mediaType = kind === "MOVIE" ? "movie" : "tv";
    const key = `tmdb:search:${kind}:${this.region}:${page}:${query.toLowerCase()}`;
    const cached = await this.ctx.cache.get<ProviderHit[]>(key);
    if (cached) return cached;

    const raw = await this.request<{ results?: Array<TmdbMovieRaw & TmdbTvRaw> }>(
      `/search/${mediaType}`,
      { query, page, include_adult: false, region: mediaType === "movie" ? this.region : undefined },
    );

    const hits: ProviderHit[] = [];
    for (const item of raw.results ?? []) {
      if (mediaType === "tv" && kind === "KDRAMA") {
        const countries = item.origin_country ?? [];
        if (!countries.includes("KR")) continue;
      }
      if (kind === "ANIME") {
        // TMDB has no anime type; require Japanese animation.
        const isJapaneseAnimation =
          item.original_language === "ja" && (item.genre_ids ?? []).includes(16);
        if (!isJapaneseAnimation) continue;
      }
      const normalizedKind = mapKind(
        kind,
        mediaType,
        item.original_language,
        item.genre_ids as unknown as number[],
      );
      const summary = this.summarize(item, mediaType, normalizedKind);
      hits.push({
        ref: { kind: normalizedKind, provider: "tmdb", externalId: String(item.id) },
        media: summary,
        rawTitle: summary.title.display,
        rawYear: summary.year ?? null,
      });
    }

    await this.ctx.cache.set(key, hits, cacheTtl(this.ctx, TTL.search));
    return hits;
  }

  async trending(kind: MediaKind, page: number): Promise<ProviderHit[]> {
    const mediaType = kind === "MOVIE" ? "movie" : "tv";
    const key = `tmdb:trending:${kind}:${page}`;
    const cached = await this.ctx.cache.get<ProviderHit[]>(key);
    if (cached) return cached;

    const raw = await this.request<{ results?: Array<TmdbMovieRaw & TmdbTvRaw> }>(
      `/trending/${mediaType}/week`,
      { page },
    );
    const hits = (raw.results ?? []).map((item) => {
      const normalizedKind = mapKind(kind, mediaType, item.original_language);
      const media = this.summarize(item, mediaType, normalizedKind);
      return {
        ref: { kind: normalizedKind, provider: "tmdb" as const, externalId: String(item.id) },
        media,
        rawTitle: media.title.display,
        rawYear: media.year ?? null,
      };
    });
    await this.ctx.cache.set(key, hits, cacheTtl(this.ctx, TTL.trending));
    return hits;
  }

  async discover(
    kind: MediaKind,
    opts: { genre?: number; year?: number; page: number },
  ): Promise<{ hits: ProviderHit[]; total: number }> {
    const mediaType = kind === "MOVIE" ? "movie" : "tv";
    const params: Record<string, string | number | undefined> = {
      page: opts.page,
      sort_by: "popularity.desc",
      include_adult: "false",
    };
    if (opts.genre) params.with_genres = opts.genre;
    if (opts.year) params[mediaType === "movie" ? "primary_release_year" : "first_air_date_year"] = opts.year;
    if (kind === "KDRAMA") params.with_origin_country = "KR";
    if (kind === "ANIME") {
      params.with_genres = [params.with_genres, "16"].filter(Boolean).join(",");
      params.with_original_language = "ja";
    }

    const key = `tmdb:discover:${kind}:${JSON.stringify(opts)}`;
    const cached = await this.ctx.cache.get<{ hits: ProviderHit[]; total: number }>(key);
    if (cached) return cached;

    const raw = await this.request<{ results?: Array<TmdbMovieRaw & TmdbTvRaw>; total_results?: number }>(
      `/discover/${mediaType}`,
      params,
    );
    const hits = (raw.results ?? []).map((item) => {
      const normalizedKind = mapKind(kind, mediaType, item.original_language);
      const media = this.summarize(item, mediaType, normalizedKind);
      return {
        ref: { kind: normalizedKind, provider: "tmdb" as const, externalId: String(item.id) },
        media,
        rawTitle: media.title.display,
        rawYear: media.year ?? null,
      };
    });
    const result = { hits, total: raw.total_results ?? hits.length };
    await this.ctx.cache.set(key, result, cacheTtl(this.ctx, TTL.search));
    return result;
  }

  async getMedia(kind: MediaKind, externalId: string): Promise<MediaDetail> {
    const mediaType = kind === "MOVIE" ? "movie" : "tv";
    const key = `tmdb:${mediaType}:${externalId}:${this.region}`;
    const cached = await this.ctx.cache.get<MediaDetail>(key);
    if (cached) return cached;

    const raw = await this.request<TmdbMovieRaw & TmdbTvRaw>(`/${mediaType}/${externalId}`, {
      append_to_response: "external_ids,videos,watch/providers",
      region: this.region,
    });

    const detail = this.detail(raw, mediaType, kind);
    await this.ctx.cache.set(key, detail, cacheTtl(this.ctx, TTL.media));
    return detail;
  }

  async getSeasons(
    kind: MediaKind,
    externalId: string,
    detail: MediaDetail,
    mediaId = encodeMediaId({ kind, provider: "tmdb", externalId }),
  ): Promise<Season[]> {
    if (kind === "MOVIE") {
      return [
        {
          id: `${mediaId}:s1`,
          mediaId,
          number: 1,
          title: "Movie",
          year: detail.year ?? null,
          episodeCount: 1,
          overview: detail.synopsis ?? null,
          poster: detail.artwork.poster ?? null,
        },
      ];
    }

    const raw = await this.request<TmdbTvRaw>(`/tv/${externalId}`);
    const seasons = (raw.seasons ?? [])
      .filter((s) => s.season_number >= 0 && (s.episode_count ?? 0) > 0)
      .map<Season>((s) => ({
        id: `${mediaId}:s${s.season_number}`,
        mediaId,
        number: s.season_number,
        title: s.name?.trim() || `Season ${s.season_number}`,
        year: yearOf(s.air_date),
        episodeCount: s.episode_count ?? 0,
        overview: s.overview ?? null,
        poster: img(s.poster_path, "w342"),
      }));

    // A show with no season metadata still needs one selectable season.
    if (!seasons.length) {
      return [
        {
          id: `${mediaId}:s1`,
          mediaId,
          number: 1,
          title: "Season 1",
          year: detail.year ?? null,
          episodeCount: detail.episodeCount ?? 0,
          overview: null,
          poster: detail.artwork.poster ?? null,
        },
      ];
    }
    return seasons;
  }

  async getEpisodes(
    kind: MediaKind,
    externalId: string,
    seasonNumber: number,
    mediaId = encodeMediaId({ kind, provider: "tmdb", externalId }),
  ): Promise<Episode[]> {
    if (kind === "MOVIE") {
      const detail = await this.getMedia(kind, externalId);
      return [
        {
          id: `${mediaId}:s1:e1`,
          seasonId: `${mediaId}:s1`,
          number: 1,
          absoluteNumber: 1,
          title: detail.title.display,
          synopsis: detail.synopsis ?? null,
          airDate: detail.year ? `${detail.year}-01-01` : null,
          runtimeMinutes: detail.runtimeMinutes ?? null,
          still: detail.artwork.backdrop ?? null,
        },
      ];
    }

    const key = `tmdb:season:${externalId}:${seasonNumber}`;
    const cached = await this.ctx.cache.get<Episode[]>(key);
    if (cached) return cached;

    const raw = await this.request<TmdbSeasonRaw>(`/tv/${externalId}/season/${seasonNumber}`);
    const episodes = (raw.episodes ?? []).map<Episode>((e) => ({
      id: `${mediaId}:s${seasonNumber}:e${e.episode_number}`,
      seasonId: `${mediaId}:s${seasonNumber}`,
      number: e.episode_number,
      absoluteNumber: null,
      title: e.name?.trim() || `Episode ${e.episode_number}`,
      synopsis: e.overview?.trim() || null,
      airDate: e.air_date ?? null,
      runtimeMinutes: e.runtime ?? null,
      still: img(e.still_path, "w300"),
    }));

    await this.ctx.cache.set(key, episodes, cacheTtl(this.ctx, TTL.season));
    return episodes;
  }

  /**
   * Authorized playback only: official trailers and links to services that
   * actually hold the rights in the requested region.
   */
  async getSources(kind: MediaKind, externalId: string): Promise<PlaybackSource[]> {
    const detail = await this.getMedia(kind, externalId);
    const mediaType = kind === "MOVIE" ? "movie" : "tv";
    const raw = await this.request<TmdbMovieRaw & TmdbTvRaw>(`/${mediaType}/${externalId}`, {
      append_to_response: "videos,watch/providers",
      region: this.region,
    });

    const sources: PlaybackSource[] = [];
    const videos = raw.videos?.results ?? [];
    const trailer =
      videos.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official) ??
      videos.find((v) => v.site === "YouTube" && v.type === "Trailer");

    if (trailer?.key) {
      sources.push({
        id: `trailer:${externalId}`,
        type: "TRAILER",
        provider: "YouTube",
        label: trailer.name?.trim() || "Official trailer",
        url: `https://www.youtube.com/watch?v=${trailer.key}`,
        audio: "UNKNOWN",
        quality: "1080p",
        requiresAuth: false,
        license: "official-trailer",
      });
    }

    const region = raw["watch/providers"]?.results?.[this.region];
    const seen = new Set<number>();
    const offers = [...(region?.flatrate ?? []), ...(region?.free ?? [])];
    for (const offer of offers) {
      if (seen.has(offer.provider_id)) continue;
      seen.add(offer.provider_id);
      const platform = TMDB_PROVIDER_HOSTS[offer.provider_id];
      if (!platform) continue;
      sources.push({
        id: `deeplink:${offer.provider_id}:${externalId}`,
        type: "OFFICIAL_DEEPLINK",
        provider: platform.label,
        label: `Watch on ${platform.label}`,
        url: `${platform.host}/search?q=${encodeURIComponent(detail.title.display)}`,
        audio: "UNKNOWN",
        quality: null,
        requiresAuth: true,
        license: "official-provider",
      });
    }

    return sources;
  }

  async genres(kind: MediaKind): Promise<Array<{ id: number; name: string }>> {
    const mediaType = kind === "MOVIE" ? "movie" : "tv";
    const key = `tmdb:genres:${mediaType}`;
    const cached = await this.ctx.cache.get<Array<{ id: number; name: string }>>(key);
    if (cached) return cached;

    const raw = await this.request<{ genres?: Array<{ id: number; name: string }> }>(
      `/genre/${mediaType}/list`,
    );
    const list = raw.genres ?? [];
    await this.ctx.cache.set(key, list, cacheTtl(this.ctx, TTL.genres));
    return list;
  }

  private summarize(raw: TmdbMovieRaw & TmdbTvRaw, mediaType: "movie" | "tv", kind: MediaKind): MediaSummary {
    const isMovie = mediaType === "movie";
    const display = (isMovie ? raw.title : raw.name)?.trim() || raw.original_name || raw.original_title || "Untitled";
    const original = (isMovie ? raw.original_title : raw.original_name) || null;

    const summary: MediaSummary = {
      id: encodeMediaId({ kind, provider: "tmdb", externalId: String(raw.id) }),
      kind,
      title: {
        display,
        english: display,
        romaji: null,
        native: original && original !== display ? original : null,
        synonyms: [],
      },
      year: yearOf(isMovie ? raw.release_date : raw.first_air_date),
      status: raw.status ?? null,
      format: kind === "MOVIE" ? "MOVIE" : "TV",
      synopsis: raw.overview?.trim() || null,
      genres: genreNames(raw.genres, isMovie ? "movie" : "tv"),
      score:
        typeof raw.vote_average === "number" && raw.vote_average > 0
          ? { value: Math.round(raw.vote_average * 10) / 10, source: "tmdb", votes: raw.vote_count ?? null }
          : null,
      artwork: {
        poster: img(raw.poster_path, "w500"),
        backdrop: img(raw.backdrop_path, "w1280"),
        logo: null,
        color: null,
      },
      seasonCount: isMovie ? 1 : (raw.number_of_seasons ?? null),
      episodeCount: isMovie ? 1 : (raw.number_of_episodes ?? null),
      runtimeMinutes: isMovie ? (raw.runtime ?? null) : (raw.episode_run_time?.[0] ?? null),
    };
    return summary;
  }

  private detail(raw: TmdbMovieRaw & TmdbTvRaw, mediaType: "movie" | "tv", requestedKind: MediaKind): MediaDetail {
    const isMovie = mediaType === "movie";
    const genres = raw.genres?.map((g) => g.id) ?? [];
    const kind = mapKind(requestedKind, mediaType, raw.original_language, genres);
    const summary = this.summarize(raw, mediaType, kind);

    return {
      ...summary,
      adult: Boolean(raw.adult),
      synonyms: isMovie ? [] : [raw.original_name ?? ""].filter(Boolean),
      externalIds: {
        tmdb: raw.id,
        imdb: raw.external_ids?.imdb_id ?? null,
      },
    } satisfies MediaDetail;
  }
}

export function tmdbArtwork(raw: { poster_path?: string | null; backdrop_path?: string | null }): Artwork {
  return {
    poster: img(raw.poster_path, "w500"),
    backdrop: img(raw.backdrop_path, "w1280"),
    logo: null,
    color: null,
  };
}

export const TMDB_GENRES = GENRES;
