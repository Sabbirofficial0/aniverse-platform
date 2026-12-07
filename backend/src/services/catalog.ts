import { badRequest, notFound } from "../lib/http";
import { encodeEpisodeId, encodeMediaId, encodeSeasonId, parseEpisodeId, parseSeasonId } from "../lib/ids";
import { cacheTtl, type AppContext } from "../lib/context";
import { TTL } from "../lib/cache";
import { ACCEPT_THRESHOLD, extractSeasonHint, normalizeTitle, scoreCandidate } from "../lib/title";
import { AniList, type AniListMedia } from "../providers/anilist";
import { Tmdb } from "../providers/tmdb";
import { authorizeUrl, combineSources } from "./sources";
import type {
  Episode,
  MediaDetail,
  MediaKind,
  MediaRef,
  MediaSummary,
  PlaybackSource,
  ProviderHit,
  ProviderId,
  Season,
} from "../types";

export interface SearchResult {
  items: MediaSummary[];
  total: number;
  sources: ProviderId[];
  degraded: boolean;
}

export interface LibraryResult {
  items: MediaSummary[];
  total: number;
  sources: ProviderId[];
  degraded: boolean;
}

function dedupe(items: MediaSummary[]): MediaSummary[] {
  const seen = new Set<string>();
  const out: MediaSummary[] = [];
  for (const item of items) {
    const key = `${normalizeTitle(item.title.display)}|${item.year ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export class Catalog {
  private readonly tmdb: Tmdb;
  private readonly anilist: AniList;

  constructor(private readonly ctx: AppContext) {
    this.tmdb = new Tmdb(ctx);
    this.anilist = new AniList(ctx);
  }

  get providersUsed(): ProviderId[] {
    return [...this.ctx.usedProviders];
  }

  async search(term: string, kind: MediaKind, page: number, perPage: number): Promise<SearchResult> {
    const query = term.trim();
    if (query.length < 2) throw badRequest("q must be at least 2 characters");

    let items: MediaSummary[] = [];
    let total = 0;

    if (kind === "ANIME") {
      try {
        const result = await this.anilist.search(query, page, perPage);
        items = result.items.map((media) => this.anilist.toHit(media).media);
        total = result.total;
      } catch {
        // AniList blocked or rate-limited: fall back to TMDB and say so.
        this.ctx.degraded = true;
        const hits = await this.tmdb.search("ANIME", query, page);
        items = hits.map((hit) => hit.media);
        total = items.length;
      }
    } else {
      const hits = await this.tmdb.search(kind, query, page);
      const ranked = hits
        .map((hit) => {
          const confidence = scoreCandidate(
            { query, year: null, kind },
            {
              titles: [hit.media.title.display, hit.media.title.english ?? ""].filter(Boolean),
              year: hit.media.year,
              kind: hit.media.format,
            },
          );
          return { hit, confidence };
        })
        .sort((a, b) => b.confidence - a.confidence);

      items = ranked.map(({ hit, confidence }) => ({
        ...hit.media,
        confidence: Math.round(confidence * 100) / 100,
      }));
      total = items.length;
    }

    return {
      items: dedupe(items).slice(0, perPage),
      total,
      sources: this.providersUsed,
      degraded: this.ctx.degraded,
    };
  }

  async trending(kind: MediaKind, page: number): Promise<SearchResult> {
    if (kind === "ANIME") {
      try {
        const media = await this.anilist.trending(page, 24);
        return {
          items: media.map((m) => this.anilist.toHit(m).media),
          total: media.length,
          sources: this.providersUsed,
          degraded: this.ctx.degraded,
        };
      } catch {
        this.ctx.degraded = true;
      }
    }

    const hits = await this.tmdb.trending(kind, page);
    return {
      items: dedupe(hits.map((hit) => hit.media)),
      total: hits.length,
      sources: this.providersUsed,
      degraded: this.ctx.degraded,
    };
  }

  async discover(
    kind: MediaKind,
    opts: { genre?: number; year?: number; page: number },
  ): Promise<LibraryResult> {
    const result = await this.tmdb.discover(kind, opts);
    return {
      items: dedupe(result.hits.map((hit) => hit.media)),
      total: result.total,
      sources: this.providersUsed,
      degraded: this.ctx.degraded,
    };
  }

  async getMedia(ref: MediaRef): Promise<MediaDetail> {
    if (ref.provider === "tmdb") {
      return this.tmdb.getMedia(ref.kind, ref.externalId);
    }

    const raw = await this.anilist.getMedia(ref.externalId);
    const detail = this.anilist.toDetail(raw);
    const mapping = await this.tmdbMappingFor(raw, detail);
    if (!mapping) return detail;

    const tmdbDetail = await this.tmdb.getMedia(mapping.kind, mapping.externalId);
    return this.merge(detail, tmdbDetail, mapping);
  }

  async getSeasons(ref: MediaRef): Promise<Season[]> {
    if (ref.provider === "tmdb") {
      const detail = await this.tmdb.getMedia(ref.kind, ref.externalId);
      return this.tmdb.getSeasons(ref.kind, ref.externalId, detail);
    }

    const detail = await this.getMedia(ref);
    const tmdbId = detail.externalIds.tmdb;
    if (tmdbId) {
      try {
        return await this.tmdb.getSeasons("ANIME", String(tmdbId), detail, encodeMediaId(ref));
      } catch {
        this.ctx.degraded = true;
      }
    }
    return [this.syntheticSeason(ref, detail)];
  }

  async getEpisodes(ref: MediaRef, seasonNumber: number): Promise<Episode[]> {
    if (ref.provider === "tmdb") {
      return this.tmdb.getEpisodes(ref.kind, ref.externalId, seasonNumber);
    }

    const detail = await this.getMedia(ref);
    const tmdbId = detail.externalIds.tmdb;
    if (tmdbId) {
      try {
        const episodes = await this.tmdb.getEpisodes("ANIME", String(tmdbId), seasonNumber, encodeMediaId(ref));
        if (episodes.length) return episodes;
      } catch {
        this.ctx.degraded = true;
      }
    }
    return this.syntheticEpisodes(ref, detail, seasonNumber);
  }

  async getEpisode(episodeId: string): Promise<{ episode: Episode; media: MediaDetail }> {
    const parsed = parseEpisodeId(episodeId);
    if (!parsed) throw notFound("Invalid episode id");

    const episodes = await this.getEpisodes(parsed.media, parsed.season);
    const episode = episodes.find((e) => e.number === parsed.episode);
    if (!episode) throw notFound("Episode not found");

    const media = await this.getMedia(parsed.media);
    return { episode, media };
  }

  async getSources(ref: MediaRef, seasonNumber = 1): Promise<PlaybackSource[]> {
    if (ref.provider === "tmdb") {
      return combineSources(await this.tmdb.getSources(ref.kind, ref.externalId));
    }

    const raw = await this.anilist.getMedia(ref.externalId);
    const detail = this.anilist.toDetail(raw);
    const groups: PlaybackSource[][] = [];

    const trailer = this.anilist.trailerSource(raw);
    if (trailer) groups.push([trailer]);

    const links: PlaybackSource[] = [];
    for (const link of this.anilist.externalLinks(raw)) {
      const host = authorizeUrl(link.url);
      if (!host) continue;
      links.push({
        id: `deeplink:anilist:${raw.id}:${links.length}`,
        type: "OFFICIAL_DEEPLINK",
        provider: host.label,
        label: `Watch on ${host.label}`,
        url: link.url,
        audio: "UNKNOWN",
        quality: null,
        requiresAuth: true,
        license: "official-provider",
      });
    }
    groups.push(links);

    const tmdbId = detail.externalIds.tmdb;
    if (tmdbId) {
      try {
        const mapping = await this.tmdbMappingFor(raw, detail);
        if (mapping) groups.push(await this.tmdb.getSources(mapping.kind, mapping.externalId));
      } catch {
        this.ctx.degraded = true;
      }
    }

    // `seasonNumber` is validated by the route but official links are
    // title-level, so it is intentionally not used to filter here.
    void seasonNumber;
    return combineSources(...groups);
  }

  async genres(kind: MediaKind): Promise<Array<{ id: number; name: string }>> {
    if (kind === "ANIME") {
      // Stable AniList genre vocabulary; TMDB has no anime genre listing.
      return [
        { id: 1, name: "Action" },
        { id: 2, name: "Adventure" },
        { id: 3, name: "Comedy" },
        { id: 4, name: "Drama" },
        { id: 5, name: "Fantasy" },
        { id: 6, name: "Horror" },
        { id: 7, name: "Mahou Shoujo" },
        { id: 8, name: "Mecha" },
        { id: 9, name: "Music" },
        { id: 10, name: "Mystery" },
        { id: 11, name: "Psychological" },
        { id: 12, name: "Romance" },
        { id: 13, name: "Sci-Fi" },
        { id: 14, name: "Slice of Life" },
        { id: 15, name: "Sports" },
        { id: 16, name: "Supernatural" },
        { id: 17, name: "Thriller" },
      ];
    }
    return this.tmdb.genres(kind);
  }

  private syntheticSeason(ref: MediaRef, detail: MediaDetail): Season {
    const mediaId = encodeMediaId(ref);
    return {
      id: encodeSeasonId(mediaId, 1),
      mediaId,
      number: 1,
      title: ref.kind === "MOVIE" ? "Movie" : "Season 1",
      year: detail.year ?? null,
      episodeCount: detail.episodeCount ?? 0,
      overview: null,
      poster: detail.artwork.poster ?? null,
    };
  }

  private syntheticEpisodes(ref: MediaRef, detail: MediaDetail, seasonNumber: number): Episode[] {
    const mediaId = encodeMediaId(ref);
    const count = detail.episodeCount ?? 0;
    if (seasonNumber !== 1 || count === 0) return [];
    return Array.from({ length: count }, (_, index) => {
      const number = index + 1;
      return {
        id: encodeEpisodeId(mediaId, 1, number),
        seasonId: encodeSeasonId(mediaId, 1),
        number,
        absoluteNumber: number,
        title: `Episode ${number}`,
        synopsis: null,
        airDate: null,
        runtimeMinutes: detail.runtimeMinutes ?? null,
        still: null,
      } satisfies Episode;
    });
  }

  /**
   * Resolve an AniList anime to its TMDB counterpart once, then reuse it.
   * Accepted matches are persisted; weak ones are not guessed at.
   */
  private async tmdbMappingFor(
    raw: AniListMedia,
    detail: MediaDetail,
  ): Promise<{ kind: MediaKind; externalId: string } | null> {
    if (!this.ctx.env.TMDB_TOKEN) return null;

    const key = `map:anilist:tmdb:${raw.id}`;
    type Mapping = { kind: MediaKind; externalId: string } | { none: true };
    const cached = await this.ctx.cache.get<Mapping>(key);
    if (cached) return "none" in cached ? null : cached;

    const targetKind: MediaKind = raw.format === "MOVIE" ? "MOVIE" : "TV";
    const queries = [detail.title.display, detail.title.romaji ?? "", extractSeasonHint(detail.title.display).base]
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);

    let best: { hit: ProviderHit; score: number } | null = null;
    for (const query of new Set(queries)) {
      let hits: ProviderHit[];
      try {
        hits = await this.tmdb.search(targetKind, query, 1);
      } catch {
        this.ctx.degraded = true;
        return null;
      }
      for (const hit of hits) {
        const score = scoreCandidate(
          { query: detail.title.display, year: detail.year, kind: "ANIME" },
          {
            titles: [hit.media.title.display, hit.media.title.english ?? ""].filter(Boolean),
            year: hit.media.year,
            kind: hit.media.format,
          },
        );
        if (!best || score > best.score) best = { hit, score };
      }
      if (best && best.score >= ACCEPT_THRESHOLD) break;
    }

    const mapping =
      best && best.score >= ACCEPT_THRESHOLD
        ? { kind: targetKind, externalId: best.hit.ref.externalId }
        : null;

    await this.ctx.cache.set<Mapping>(key, mapping ?? { none: true }, cacheTtl(this.ctx, TTL.mapping));
    await this.rememberMapping(encodeMediaId({ kind: "ANIME", provider: "anilist", externalId: String(raw.id) }), mapping, best?.score ?? 0);
    return mapping;
  }

  private async rememberMapping(
    mediaId: string,
    mapping: { kind: MediaKind; externalId: string } | null,
    confidence: number,
  ): Promise<void> {
    if (!mapping || !this.ctx.env.DB) return;
    try {
      await this.ctx.env.DB.prepare(
        "INSERT INTO media_external_ids (media_id, provider, external_id, confidence, created_at) " +
          "VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(provider, external_id) DO UPDATE SET media_id = ?1, confidence = ?4",
      )
        .bind(mediaId, "tmdb", mapping.externalId, confidence, Date.now())
        .run();
    } catch {
      // Mapping persistence is an optimisation, never a requirement.
    }
  }

  private merge(
    primary: MediaDetail,
    art: MediaDetail,
    mapping: { kind: MediaKind; externalId: string },
  ): MediaDetail {
    return {
      ...primary,
      artwork: {
        poster: art.artwork.poster ?? primary.artwork.poster,
        backdrop: art.artwork.backdrop ?? primary.artwork.backdrop,
        logo: art.artwork.logo ?? primary.artwork.logo,
        color: primary.artwork.color ?? art.artwork.color,
      },
      seasonCount: art.seasonCount ?? primary.seasonCount,
      episodeCount: art.episodeCount ?? primary.episodeCount,
      runtimeMinutes: primary.runtimeMinutes ?? art.runtimeMinutes,
      externalIds: { ...primary.externalIds, tmdb: Number(mapping.externalId) },
    };
  }
}

export { parseSeasonId };
