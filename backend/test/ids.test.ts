import { describe, expect, it } from "vitest";
import {
  encodeEpisodeId,
  encodeMediaId,
  encodeSeasonId,
  parseEpisodeId,
  parseMediaId,
  parseSeasonId,
} from "../src/lib/ids";

describe("media ids", () => {
  it("round-trips every kind and provider", () => {
    const refs = [
      { kind: "ANIME", provider: "anilist", externalId: "154587" },
      { kind: "MOVIE", provider: "tmdb", externalId: "603" },
      { kind: "TV", provider: "tmdb", externalId: "1399" },
      { kind: "KDRAMA", provider: "tmdb", externalId: "87739" },
    ] as const;

    for (const ref of refs) {
      expect(parseMediaId(encodeMediaId(ref))).toEqual(ref);
    }
  });

  it("rejects malformed ids", () => {
    expect(parseMediaId("anime:anilist")).toBeNull();
    expect(parseMediaId("anime:mal:1")).toBeNull();
    expect(parseMediaId("book:tmdb:1")).toBeNull();
    expect(parseMediaId("")).toBeNull();
  });

  it("encodes a stable season/episode path", () => {
    const mediaId = encodeMediaId({ kind: "TV", provider: "tmdb", externalId: "1399" });
    expect(mediaId).toBe("tv:tmdb:1399");
    expect(encodeSeasonId(mediaId, 2)).toBe("tv:tmdb:1399:s2");
    expect(encodeEpisodeId(mediaId, 2, 5)).toBe("tv:tmdb:1399:s2:e5");
  });
});

describe("season and episode ids", () => {
  it("parses a season id", () => {
    expect(parseSeasonId("anime:anilist:154587:s1")).toEqual({
      media: { kind: "ANIME", provider: "anilist", externalId: "154587" },
      number: 1,
    });
  });

  it("parses an episode id", () => {
    expect(parseEpisodeId("kdrama:tmdb:87739:s1:e16")).toEqual({
      media: { kind: "KDRAMA", provider: "tmdb", externalId: "87739" },
      season: 1,
      episode: 16,
    });
  });

  it("rejects a bare media id as an episode", () => {
    expect(parseEpisodeId("tv:tmdb:1399")).toBeNull();
    expect(parseEpisodeId("tv:tmdb:1399:s1")).toBeNull();
  });
});
