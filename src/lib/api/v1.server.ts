import { getEmbed, getEpisodes, getHome, getInfo, search } from "@/lib/renime/renime.server";
import type { AnimeItem, Details, Episode, HomeData } from "@/lib/renime/types";

/** Public REST v1 for the Android app. Wraps everything in the Envelope<T> contract. */
export const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export interface Meta {
  page: number;
  perPage: number;
  sources: string[];
  degraded: boolean;
  requestId: string;
  total?: number;
}

const reqId = () => `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;

export function ok<T>(data: T, meta: Partial<Meta> = {}, cacheSeconds = 300) {
  return Response.json(
    { data, meta: { page: 1, perPage: 0, sources: ["aniverse"], degraded: false, requestId: reqId(), ...meta }, error: null },
    { headers: { ...CORS, "Cache-Control": `public, max-age=${cacheSeconds}` } },
  );
}

export function fail(status: number, code: string, message: string) {
  return Response.json(
    { data: null, meta: { page: 1, perPage: 0, sources: ["aniverse"], degraded: true, requestId: reqId() }, error: { code, message } },
    { status, headers: { ...CORS, "Cache-Control": "no-store" } },
  );
}

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export async function guard(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (e) {
    console.error("[api v1]", e);
    const msg = e instanceof Error ? e.message : "";
    if (/not found|404/i.test(msg)) return fail(404, "NOT_FOUND", "Title or episode not found");
    return fail(502, "UPSTREAM_ERROR", "Catalog source is temporarily unavailable");
  }
}

export type Kind = "ANIME" | "MOVIE" | "TV" | "KDRAMA";
export const KINDS: Kind[] = ["ANIME", "MOVIE", "TV", "KDRAMA"];

export function kindOf(type: string): Kind {
  return type === "movie" ? "MOVIE" : "ANIME";
}

export function mediaSummary(it: AnimeItem) {
  return {
    id: it.id,
    kind: kindOf(it.type),
    title: it.title,
    posterUrl: it.image || null,
    year: it.year ? Number.parseInt(it.year, 10) || null : null,
    episodeCount: it.episodes ? Number.parseInt(it.episodes, 10) || null : null,
    rank: it.rank ?? null,
  };
}

const RAILS: Record<Kind, (keyof HomeData)[]> = {
  ANIME: ["mostWatchedShows", "newestDrops", "newAnimeArrivals"],
  MOVIE: ["mostWatchedFilms", "animeMovies", "cartoonFilms"],
  TV: ["cartoonSeries"],
  KDRAMA: [],
};

export async function trending(kind: Kind) {
  if (!RAILS[kind].length) return [];
  const home = await getHome();
  const seen = new Set<string>();
  const out: AnimeItem[] = [];
  for (const rail of RAILS[kind]) {
    for (const it of home[rail]) {
      if (!it.id || seen.has(it.id)) continue;
      seen.add(it.id);
      out.push(it);
    }
  }
  return out.map(mediaSummary);
}

export async function searchMedia(q: string) {
  return (await search(q)).map(mediaSummary);
}

export function mediaDetails(d: Details) {
  return {
    id: d.id,
    kind: kindOf(d.type),
    title: d.title,
    synopsis: d.description || null,
    posterUrl: d.image || null,
    backdropUrl: d.background || null,
    genres: d.genres,
    languages: d.languages,
    rating: d.rating ? Number.parseFloat(d.rating) || null : null,
    year: d.year ? Number.parseInt(d.year, 10) || null : null,
    duration: d.duration || null,
    seasonCount: d.type === "movie" ? 1 : (d.seasonsList?.length ?? 1),
    episodeCount: d.episodes ? Number.parseInt(d.episodes, 10) || null : null,
    recommended: d.recommended.map(mediaSummary),
  };
}

/** Season ids are `<mediaId>~<seasonNumber>` so the episodes endpoint needs no extra lookup. */
export const seasonId = (mediaId: string, n: number) => `${mediaId}~${n}`;
export function parseSeasonId(id: string) {
  const m = id.match(/^(.+)~(\d+)$/);
  return m ? { mediaId: m[1]!, number: Number.parseInt(m[2]!, 10) } : null;
}

export async function mediaWithSeasons(id: string) {
  const d = await getInfo(id);
  if (d.type === "movie") {
    return { details: d, seasons: [{ id: seasonId(id, 1), mediaId: id, number: 1, title: "Movie", episodeCount: 1 }] };
  }
  const list = d.seasonsList?.length ? d.seasonsList : [1];
  const first = list[0];
  const seasons = list.map((n) => ({
    id: seasonId(id, n),
    mediaId: id,
    number: n,
    title: d.seasonLabels?.[n] || `Season ${n}`,
    episodeCount: n === first ? (d.episodesList?.length ?? null) : null,
  }));
  return { details: d, seasons };
}

function episodeDto(e: Episode, mediaId: string, season: number) {
  return {
    id: e.id,
    mediaId,
    seasonNumber: Number.parseInt(e.season, 10) || season,
    number: Number.parseInt(e.episode, 10) || null,
    title: e.title,
    thumbnailUrl: e.image || null,
    airDate: null,
    available: Boolean(e.id),
  };
}

export async function seasonEpisodes(mediaId: string, n: number) {
  const d = await getInfo(mediaId);
  if (d.type === "movie") {
    return [{ id: d.id, mediaId, seasonNumber: 1, number: 1, title: d.title, thumbnailUrl: d.image || null, airDate: null, available: true }];
  }
  const first = d.seasonsList?.[0] ?? 1;
  const eps = n === first && d.episodesList?.length ? d.episodesList : (await getEpisodes(mediaId, n, undefined, d.postId)).episodes;
  return eps.map((e) => episodeDto(e, mediaId, n));
}

function sourceType(url: string) {
  if (/\.m3u8(\?|$)/i.test(url)) return "HLS";
  if (/\.(mp4|webm|mkv)(\?|$)/i.test(url)) return "DIRECT";
  return "OFFICIAL_EMBED";
}

export async function episodeSources(id: string) {
  const { servers } = await getEmbed(id);
  return servers.map((s) => ({ id: `${id}#${s.server}`, name: s.name, server: s.server, type: sourceType(s.url), url: s.url, headers: {} }));
}

export function paginate<T>(items: T[], page: number, perPage: number) {
  const start = (page - 1) * perPage;
  return items.slice(start, start + perPage);
}
