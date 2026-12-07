import { describe, expect, it } from "vitest";
import { ApiError } from "../src/lib/http";
import { assertAuthorized, authorizeUrl, combineSources, isAuthorizedUrl } from "../src/services/sources";
import type { PlaybackSource } from "../src/types";

const source = (overrides: Partial<PlaybackSource>): PlaybackSource => ({
  id: "s1",
  type: "OFFICIAL_DEEPLINK",
  provider: "Test",
  label: "Test",
  url: "https://www.crunchyroll.com/series/x",
  audio: "UNKNOWN",
  quality: null,
  requiresAuth: true,
  license: "official-provider",
  ...overrides,
});

describe("playback allowlist", () => {
  it("accepts official destinations, including subdomains", () => {
    expect(authorizeUrl("https://www.crunchyroll.com/watch/x")?.label).toBe("Crunchyroll");
    expect(authorizeUrl("https://m.youtube.com/watch?v=1")?.label).toBe("YouTube");
    expect(authorizeUrl("https://tv.apple.com/show/1")?.label).toBe("Apple TV+");
  });

  it("rejects the unlicensed hosts the reference APIs rely on", () => {
    for (const url of [
      "https://anikoto.net/watch/x",
      "https://animeheaven.me/x",
      "https://desidubanime.me/x",
      "https://megaplay.buzz/x",
      "https://zokoanime.video/x",
      "https://animesalt.cx/x",
      "https://watchanimeworld.one/x",
    ]) {
      expect(isAuthorizedUrl(url)).toBe(false);
    }
  });

  it("rejects look-alike and non-https URLs", () => {
    expect(isAuthorizedUrl("https://crunchyroll.com.evil.example/x")).toBe(false);
    expect(isAuthorizedUrl("http://www.crunchyroll.com/x")).toBe(false);
    expect(isAuthorizedUrl("javascript:alert(1)")).toBe(false);
    expect(isAuthorizedUrl("not a url")).toBe(false);
  });

  it("throws a typed error instead of passing an unlisted host through", () => {
    try {
      assertAuthorized("https://megaplay.buzz/stream/1");
      throw new Error("should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe("SOURCE_NOT_AUTHORIZED");
      expect((error as ApiError).status).toBe(422);
    }
  });
});

describe("combineSources", () => {
  it("drops unauthorized entries, dedupes and orders trailers first", () => {
    const combined = combineSources(
      [
        source({ id: "link", url: "https://www.crunchyroll.com/series/x" }),
        source({ id: "pirate", url: "https://anikoto.net/watch/x" }),
      ],
      [
        source({ id: "trailer", type: "TRAILER", url: "https://www.youtube.com/watch?v=abc", provider: "YouTube" }),
        source({ id: "dupe", url: "https://www.crunchyroll.com/series/x" }),
      ],
    );

    expect(combined.map((s) => s.id)).toEqual(["trailer", "link"]);
    expect(combined.every((s) => isAuthorizedUrl(s.url))).toBe(true);
  });

  it("returns an empty list when every source is unauthorized", () => {
    expect(combineSources([source({ url: "https://anikoto.net/watch/x" })])).toEqual([]);
  });
});
