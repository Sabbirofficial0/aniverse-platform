import { describe, expect, it } from "vitest";
import {
  ACCEPT_THRESHOLD,
  extractSeasonHint,
  normalizeTitle,
  scoreCandidate,
  titleSimilarity,
  verdictFor,
} from "../src/lib/title";

describe("normalizeTitle", () => {
  it("folds case, punctuation and ampersands", () => {
    expect(normalizeTitle("The & Test!")).toBe("and test");
  });

  it("removes apostrophes without splitting words", () => {
    expect(normalizeTitle("Kaguya-sama: Love Is War")).toBe("kaguya sama love is war");
    expect(normalizeTitle("Don't Toy With Me")).toBe("dont toy with me");
  });

  it("keeps CJK characters", () => {
    expect(normalizeTitle("葬送のフリーレン")).toBe("葬送のフリーレン");
  });
});

describe("extractSeasonHint", () => {
  it.each([
    ["Attack on Titan Season 3", "Attack on Titan", 3],
    ["Saga of Tanya the Evil II", "Saga of Tanya the Evil", 2],
    ["Mushoku Tensei: Part 2", "Mushoku Tensei", 2],
    ["Some Show 2nd Season", "Some Show", 2],
    ["Jujutsu Kaisen Cour 2", "Jujutsu Kaisen", 2],
    ["Frieren", "Frieren", null],
  ])("%s", (input, base, season) => {
    expect(extractSeasonHint(input)).toEqual({ base, season });
  });

  it("does not treat a year as a season number", () => {
    expect(extractSeasonHint("Berserk 2016")).toEqual({ base: "Berserk 2016", season: null });
  });
});

describe("titleSimilarity", () => {
  it("matches spelling variants of the same title", () => {
    const a = normalizeTitle("Frieren: Beyond Journey's End");
    const b = normalizeTitle("Frieren Beyond Journeys End");
    expect(titleSimilarity(a, b)).toBeGreaterThan(0.9);
  });

  it("separates different shows", () => {
    expect(titleSimilarity("naruto", "bleach")).toBeLessThan(0.4);
  });
});

describe("scoreCandidate", () => {
  const candidate = {
    titles: ["Frieren: Beyond Journey's End"],
    year: 2023,
    kind: "TV",
  };

  it("accepts an exact title and year", () => {
    const score = scoreCandidate(
      { query: "Frieren: Beyond Journey's End", year: 2023, kind: "ANIME" },
      candidate,
    );
    expect(score).toBeGreaterThanOrEqual(ACCEPT_THRESHOLD);
    expect(verdictFor(score)).toBe("ACCEPT");
  });

  it("rejects a different title", () => {
    const score = scoreCandidate({ query: "Bleach", year: 2023, kind: "ANIME" }, candidate);
    expect(verdictFor(score)).toBe("REJECT");
  });

  it("penalises a distant year", () => {
    const close = scoreCandidate({ query: "Frieren", year: 2023, kind: "ANIME" }, candidate);
    const far = scoreCandidate({ query: "Frieren", year: 1995, kind: "ANIME" }, candidate);
    expect(far).toBeLessThan(close);
  });
});
