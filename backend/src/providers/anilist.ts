import { ApiError, notFound, upstream } from "../lib/http";
import { encodeMediaId } from "../lib/ids";
import { cacheTtl, type AppContext } from "../lib/context";
import { TTL } from "../lib/cache";
import type { MediaDetail, PlaybackSource, ProviderHit } from "../types";

const DIRECT_ENDPOINT = "https://graphql.anilist.co";
const TIMEOUT_MS = 8000;

const MEDIA_FIELDS = `
  id
  idMal
  title { romaji english native }
  synonyms
  description(asHtml: false)
  seasonYear
  format
  status
  genres
  averageScore
  popularity
  episodes
  duration
  isAdult
  coverImage { extraLarge large color }
  bannerImage
  trailer { id site }
  externalLinks { site url type }
  nextAiringEpisode { episode airingAt }
  streamingEpisodes { title thumbnail site url }
  startDate { year month day }
`;

const SEARCH_QUERY = `
  query ($search: String, $page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { total currentPage lastPage hasNextPage }
      media(search: $search, type: ANIME, isAdult: false, sort: SEARCH_MATCH) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

const TRENDING_QUERY = `
  query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { total currentPage lastPage hasNextPage }
      media(type: ANIME, isAdult: false, sort: TRENDING_DESC) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

const MEDIA_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) { ${MEDIA_FIELDS} }
  }
`;

const MAL_QUERY = `
  query ($malId: Int) {
    Media(idMal: $malId, type: ANIME) { ${MEDIA_FIELDS} }
  }
`;

interface AniListTitle {
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
}

interface AniListExternalLink {
  site?: string;
  url?: string;
  type?: string;
}

interface AniListMedia {
  id: number;
  idMal?: number | null;
  title?: AniListTitle;
  synonyms?: string[];
  description?: string | null;
  seasonYear?: number | null;
  format?: string | null;
  status?: string | null;
  genres?: string[];
  averageScore?: number | null;
  popularity?: number | null;
  episodes?: number | null;
  duration?: number | null;
  isAdult?: boolean;
  coverImage?: { extraLarge?: string | null; large?: string | null; color?: string | null };
  bannerImage?: string | null;
  trailer?: { id?: string; site?: string } | null;
  externalLinks?: AniListExternalLink[];
  nextAiringEpisode?: { episode: number; airingAt: number } | null;
  streamingEpisodes?: Array<{ title?: string; thumbnail?: string; site?: string; url?: string }>;
  startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
}

interface AniListPage {
  pageInfo?: { total?: number; currentPage?: number; lastPage?: number; hasNextPage?: boolean };
  media?: AniListMedia[];
}

interface GraphQlResponse<T> {
  data?: T;
  errors?: Array<{ message?: string; status?: number }>;
}

function stripHtml(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || null;
}

export class AniList {
  constructor(private readonly ctx: AppContext) {}

  private get endpoint(): string {
    return this.ctx.env.ANILIST_RELAY_URL?.trim() || DIRECT_ENDPOINT;
  }

  private async query<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    let response: Response;
    try {
      response = await this.ctx.fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      this.ctx.degraded = true;
      throw upstream("anilist", error instanceof Error ? error.message : "network failure");
    }

    if (response.status === 429) {
      this.ctx.degraded = true;
      throw new ApiError("RATE_LIMITED", "AniList rate limit reached", 429, { provider: "anilist" });
    }
    if (response.status === 403) {
      this.ctx.degraded = true;
      throw new ApiError(
        "UPSTREAM_BLOCKED",
        "AniList rejected this host; configure ANILIST_RELAY_URL",
        503,
        { provider: "anilist" },
      );
    }
    if (!response.ok) {
      this.ctx.degraded = true;
      throw upstream("anilist", `HTTP ${response.status}`);
    }

    const body = (await response.json()) as GraphQlResponse<T>;
    if (body.errors?.length) {
      this.ctx.degraded = true;
      throw upstream("anilist", body.errors[0]?.message ?? "GraphQL error");
    }
    if (!body.data) throw upstream("anilist", "empty response");

    this.ctx.usedProviders.add("anilist");
    return body.data;
  }

  async search(term: string, page: number, perPage: number): Promise<{ items: AniListMedia[]; total: number }> {
    const key = `anilist:search:${page}:${perPage}:${term.toLowerCase()}`;
    const cached = await this.ctx.cache.get<{ items: AniListMedia[]; total: number }>(key);
    if (cached) return cached;

    const data = await this.query<{ Page?: AniListPage }>(SEARCH_QUERY, { search: term, page, perPage });
    const result = {
      items: (data.Page?.media ?? []).filter((m) => !m.isAdult),
      total: data.Page?.pageInfo?.total ?? 0,
    };
    await this.ctx.cache.set(key, result, cacheTtl(this.ctx, TTL.search));
    return result;
  }

  async trending(page: number, perPage: number): Promise<AniListMedia[]> {
    const key = `anilist:trending:${page}:${perPage}`;
    const cached = await this.ctx.cache.get<AniListMedia[]>(key);
    if (cached) return cached;

    const data = await this.query<{ Page?: AniListPage }>(TRENDING_QUERY, { page, perPage });
    const items = (data.Page?.media ?? []).filter((m) => !m.isAdult);
    await this.ctx.cache.set(key, items, cacheTtl(this.ctx, TTL.trending));
    return items;
  }

  async getMedia(externalId: string): Promise<AniListMedia> {
    const numeric = Number(externalId);
    if (!Number.isInteger(numeric) || numeric <= 0) throw notFound("Invalid AniList id");

    const key = `anilist:media:${numeric}`;
    const cached = await this.ctx.cache.get<AniListMedia>(key);
    if (cached) return cached;

    const data = await this.query<{ Media?: AniListMedia }>(MEDIA_QUERY, { id: numeric });
    if (!data.Media) throw notFound("AniList media not found");
    await this.ctx.cache.set(key, data.Media, cacheTtl(this.ctx, TTL.media));
    return data.Media;
  }

  async getByMalId(malId: number): Promise<AniListMedia | null> {
    const key = `anilist:mal:${malId}`;
    const cached = await this.ctx.cache.get<AniListMedia>(key);
    if (cached) return cached;

    const data = await this.query<{ Media?: AniListMedia }>(MAL_QUERY, { malId });
    if (!data.Media) return null;
    await this.ctx.cache.set(key, data.Media, cacheTtl(this.ctx, TTL.mapping));
    return data.Media;
  }

  toDetail(media: AniListMedia, kind: "ANIME" = "ANIME"): MediaDetail {
    const titles = media.title ?? {};
    const display = titles.english?.trim() || titles.romaji?.trim() || titles.native?.trim() || "Untitled";

    return {
      id: encodeMediaId({ kind, provider: "anilist", externalId: String(media.id) }),
      kind,
      title: {
        display,
        english: titles.english ?? null,
        romaji: titles.romaji ?? null,
        native: titles.native ?? null,
        synonyms: media.synonyms ?? [],
      },
      year: media.seasonYear ?? media.startDate?.year ?? null,
      status: media.status ?? null,
      format: media.format ?? null,
      synopsis: stripHtml(media.description),
      genres: media.genres ?? [],
      score:
        typeof media.averageScore === "number"
          ? { value: Math.round((media.averageScore / 10) * 10) / 10, source: "anilist", votes: media.popularity ?? null }
          : null,
      artwork: {
        poster: media.coverImage?.extraLarge ?? media.coverImage?.large ?? null,
        backdrop: media.bannerImage ?? null,
        logo: null,
        color: media.coverImage?.color ?? null,
      },
      seasonCount: 1,
      episodeCount: media.episodes ?? null,
      runtimeMinutes: media.duration ?? null,
      adult: Boolean(media.isAdult),
      synonyms: media.synonyms ?? [],
      externalIds: {
        anilist: media.id,
        mal: media.idMal ?? null,
      },
    } satisfies MediaDetail;
  }

  toHit(media: AniListMedia): ProviderHit {
    const detail = this.toDetail(media);
    const { adult: _adult, synonyms: _synonyms, externalIds: _externalIds, ...summary } = detail;
    return {
      ref: { kind: "ANIME", provider: "anilist", externalId: String(media.id) },
      media: summary,
      rawTitle: detail.title.display,
      rawYear: detail.year ?? null,
    };
  }

  /** Official destination links published by AniList (never scraped URLs). */
  externalLinks(media: AniListMedia): Array<{ site: string; url: string; type?: string }> {
    return (media.externalLinks ?? [])
      .filter((link): link is { site: string; url: string; type?: string } =>
        Boolean(link.site && link.url),
      )
      .map((link) => ({ site: link.site, url: link.url, type: link.type }));
  }

  trailerSource(media: AniListMedia): PlaybackSource | null {
    const trailer = media.trailer;
    if (!trailer?.id || trailer.site !== "youtube") return null;
    return {
      id: `trailer:anilist:${media.id}`,
      type: "TRAILER",
      provider: "YouTube",
      label: "Official trailer",
      url: `https://www.youtube.com/watch?v=${trailer.id}`,
      audio: "UNKNOWN",
      quality: "1080p",
      requiresAuth: false,
      license: "official-trailer",
    };
  }
}

export type { AniListMedia };
