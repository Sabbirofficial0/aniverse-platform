import { beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/routes";
import { resetMemoryCache } from "../src/lib/cache";
import type { Env } from "../src/types";

const env = { TMDB_TOKEN: "test-key", DEFAULT_REGION: "US" } as Env;
const noTmdbEnv = { TMDB_TOKEN: "", DEFAULT_REGION: "US" } as Env;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const anilistMedia = {
  id: 154587,
  idMal: 52991,
  title: {
    romaji: "Sousou no Frieren",
    english: "Frieren: Beyond Journey's End",
    native: "葬送のフリーレン",
  },
  synonyms: ["Frieren"],
  description: "<p>A mage and her companions.</p>",
  seasonYear: 2023,
  format: "TV",
  status: "FINISHED",
  genres: ["Adventure", "Drama", "Fantasy"],
  averageScore: 89,
  popularity: 210344,
  episodes: 28,
  duration: 24,
  isAdult: false,
  coverImage: {
    extraLarge: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/abc.jpg",
    color: "#2B3A55",
  },
  bannerImage: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/abc.jpg",
  trailer: { id: "trailerKey", site: "youtube" },
  externalLinks: [
    { site: "Crunchyroll", url: "https://www.crunchyroll.com/series/GG5H5XQ8X/frieren", type: "STREAMING" },
    { site: "Anikoto", url: "https://anikoto.net/watch/frieren", type: "STREAMING" },
  ],
  startDate: { year: 2023, month: 9, day: 29 },
};

const tmdbTvSearch = {
  id: 209867,
  name: "Frieren: Beyond Journey's End",
  original_name: "葬送のフリーレン",
  first_air_date: "2023-09-29",
  overview: "An elf mage reflects on her journey.",
  vote_average: 8.9,
  vote_count: 1200,
  poster_path: "/poster.jpg",
  backdrop_path: "/backdrop.jpg",
  genre_ids: [16, 18, 10765],
  original_language: "ja",
  origin_country: ["JP"],
};

const tmdbTvDetail = {
  ...tmdbTvSearch,
  status: "Ended",
  number_of_seasons: 1,
  number_of_episodes: 28,
  episode_run_time: [24],
  genres: [
    { id: 16, name: "Animation" },
    { id: 18, name: "Drama" },
  ],
  seasons: [
    { season_number: 1, name: "Season 1", overview: null, air_date: "2023-09-29", episode_count: 28, poster_path: "/s1.jpg" },
  ],
  external_ids: { imdb_id: "tt22248376" },
  videos: {
    results: [{ key: "trailerKey", site: "YouTube", type: "Trailer", official: true, name: "Official Trailer" }],
  },
  "watch/providers": {
    results: {
      US: { flatrate: [{ provider_id: 283, provider_name: "Crunchyroll" }] },
    },
  },
};

const tmdbMovieSearch = {
  id: 603,
  title: "The Matrix",
  original_title: "The Matrix",
  release_date: "1999-03-30",
  overview: "A hacker learns the truth.",
  vote_average: 8.2,
  vote_count: 20000,
  poster_path: "/matrix.jpg",
  backdrop_path: "/matrix-backdrop.jpg",
  genre_ids: [28, 878],
  original_language: "en",
};

const tmdbMovieDetail = {
  ...tmdbMovieSearch,
  runtime: 136,
  adult: false,
  status: "Released",
  genres: [
    { id: 28, name: "Action" },
    { id: 878, name: "Science Fiction" },
  ],
  external_ids: { imdb_id: "tt0133093" },
  videos: {
    results: [{ key: "m8e-FF8MsqU", site: "YouTube", type: "Trailer", official: true, name: "The Matrix Trailer" }],
  },
  "watch/providers": {
    results: {
      US: { flatrate: [{ provider_id: 8, provider_name: "Netflix" }] },
    },
  },
};

function stubProviders() {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    if (url.includes("graphql.anilist.co")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as { query?: string };
      const query = body.query ?? "";
      if (query.includes("media(search")) {
        return json({ data: { Page: { pageInfo: { total: 1 }, media: [anilistMedia] } } });
      }
      return json({ data: { Media: anilistMedia } });
    }

    if (url.includes("/search/tv")) return json({ results: [tmdbTvSearch] });
    if (url.includes("/search/movie")) return json({ results: [tmdbMovieSearch] });

    if (url.includes("/tv/209867/season/1")) {
      return json({
        season_number: 1,
        episodes: [
          { episode_number: 1, name: "The Journey's End", overview: "Prologue.", air_date: "2023-09-29", runtime: 24, still_path: "/e1.jpg" },
          { episode_number: 2, name: "It Didn't Have to Be Magic", overview: null, air_date: "2023-10-06", runtime: 24, still_path: "/e2.jpg" },
        ],
      });
    }
    if (url.includes("/tv/209867")) return json(tmdbTvDetail);
    if (url.includes("/movie/603")) return json(tmdbMovieDetail);

    return json({ status_message: "not found" }, 404);
  });
}

beforeEach(async () => {
  await resetMemoryCache();
  stubProviders();
});

describe("GET /v1/health", () => {
  it("reports provider configuration and the playback policy", async () => {
    const res = await app.request("/v1/health", {}, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { status: string; playback: string } };
    expect(body.data.status).toBe("ok");
    expect(body.data.playback).toBe("authorized sources only");
  });
});

describe("GET /v1/search", () => {
  it("returns AniList results for anime with a stable id", async () => {
    const res = await app.request("/v1/search?q=frieren&kind=ANIME", {}, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      data: Array<{ id: string; kind: string; title: { display: string } }>;
      meta: { requestId: string; sources: string[] };
      error: null;
    };

    expect(body.error).toBeNull();
    expect(body.data[0]?.id).toBe("anime:anilist:154587");
    expect(body.data[0]?.kind).toBe("ANIME");
    expect(body.meta.sources).toContain("anilist");
    expect(body.meta.requestId).toMatch(/^req_/);
  });

  it("filters K-drama results by origin country", async () => {
    vi.stubGlobal("fetch", async () =>
      json({
        results: [
          { ...tmdbTvSearch, id: 1, name: "Crash Landing on You", origin_country: ["KR"] },
          { ...tmdbTvSearch, id: 2, name: "Friends", origin_country: ["US"] },
        ],
      }),
    );

    const res = await app.request("/v1/search?q=crash&kind=KDRAMA", {}, env);
    const body = (await res.json()) as { data: Array<{ title: { display: string } }> };
    expect(body.data).toHaveLength(1);
    expect(body.data[0]?.title.display).toBe("Crash Landing on You");
  });

  it("rejects an unknown kind", async () => {
    const res = await app.request("/v1/search?q=frieren&kind=book", {}, env);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("BAD_REQUEST");
  });
});

describe("GET /v1/media/:id", () => {
  it("enriches an anime with TMDB artwork and external ids", async () => {
    const res = await app.request("/v1/media/anime:anilist:154587", {}, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      data: {
        id: string;
        title: { display: string };
        artwork: { poster: string; backdrop: string };
        externalIds: { anilist: number; tmdb: number };
      };
    };

    expect(body.data.id).toBe("anime:anilist:154587");
    expect(body.data.artwork.backdrop).toContain("image.tmdb.org");
    expect(body.data.externalIds.tmdb).toBe(209867);
    expect(body.data.externalIds.anilist).toBe(154587);
  });

  it("returns a movie with TMDB metadata", async () => {
    const res = await app.request("/v1/media/movie:tmdb:603", {}, env);
    const body = (await res.json()) as { data: { title: { display: string }; runtimeMinutes: number } };
    expect(body.data.title.display).toBe("The Matrix");
    expect(body.data.runtimeMinutes).toBe(136);
  });

  it("rejects an invalid id", async () => {
    const res = await app.request("/v1/media/anime:mal:1", {}, env);
    expect(res.status).toBe(400);
  });
});

describe("seasons and episodes", () => {
  it("lists TMDB seasons for an anime", async () => {
    const res = await app.request("/v1/media/anime:anilist:154587/seasons", {}, env);
    const body = (await res.json()) as { data: Array<{ id: string; episodeCount: number }> };
    expect(body.data[0]?.id).toBe("anime:anilist:154587:s1");
    expect(body.data[0]?.episodeCount).toBe(28);
  });

  it("lists episodes with stills for an anime season", async () => {
    const res = await app.request("/v1/seasons/anime:anilist:154587:s1/episodes", {}, env);
    const body = (await res.json()) as {
      data: Array<{ id: string; number: number; title: string; still: string }>;
    };
    expect(body.data).toHaveLength(2);
    expect(body.data[1]?.id).toBe("anime:anilist:154587:s1:e2");
    expect(body.data[1]?.title).toBe("It Didn't Have to Be Magic");
    expect(body.data[1]?.still).toContain("image.tmdb.org");
  });

  it("resolves a single episode", async () => {
    const res = await app.request("/v1/episodes/anime:anilist:154587:s1:e1", {}, env);
    const body = (await res.json()) as { data: { episode: { number: number }; media: { id: string } } };
    expect(body.data.episode.number).toBe(1);
    expect(body.data.media.id).toBe("anime:anilist:154587");
  });

  it("404s an unknown episode", async () => {
    const res = await app.request("/v1/episodes/anime:anilist:154587:s1:e99", {}, env);
    expect(res.status).toBe(404);
  });
});

describe("GET /v1/episodes/:id/sources", () => {
  it("returns only authorized destinations", async () => {
    const res = await app.request("/v1/episodes/anime:anilist:154587:s1:e1/sources", {}, noTmdbEnv);
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      data: { sources: Array<{ type: string; provider: string; url: string }> };
    };

    const urls = body.data.sources.map((s) => s.url);
    expect(urls.some((u) => u.includes("youtube.com"))).toBe(true);
    expect(urls.some((u) => u.includes("crunchyroll.com"))).toBe(true);
    expect(urls.some((u) => u.includes("anikoto"))).toBe(false);
    expect(body.data.sources[0]?.type).toBe("TRAILER");
  });

  it("returns a trailer and licensed provider links for a film", async () => {
    const res = await app.request("/v1/media/movie:tmdb:603/sources", {}, env);
    const body = (await res.json()) as {
      data: { sources: Array<{ type: string; provider: string; url: string }> };
    };

    expect(body.data.sources[0]?.type).toBe("TRAILER");
    expect(body.data.sources.some((s) => s.provider === "Netflix")).toBe(true);
    expect(body.data.sources.every((s) => !s.url.includes("megaplay"))).toBe(true);
  });
});

describe("error handling", () => {
  it("404s unknown endpoints with the standard envelope", async () => {
    const res = await app.request("/v1/nope", {}, env);
    expect(res.status).toBe(404);
    const body = (await res.json()) as { data: null; error: { code: string }; meta: { requestId: string } };
    expect(body.data).toBeNull();
    expect(body.error.code).toBe("NOT_FOUND");
    expect(body.meta.requestId).toMatch(/^req_/);
  });
});
