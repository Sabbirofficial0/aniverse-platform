/**
 * Title normalisation and matching.
 *
 * Anime catalogues disagree about titles ("Sousou no Frieren" vs
 * "Frieren: Beyond Journey's End"), and TMDB models a long-running series as
 * one show with numbered seasons rather than "Title II". Both problems are
 * solved here, with no provider-specific knowledge.
 */

const ROMAN: Record<string, number> = {
  ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10,
};

const SEASON_PATTERNS: Array<{ re: RegExp; season: (m: RegExpMatchArray) => number }> = [
  { re: /\s+season\s+(\d{1,2})\s*$/i, season: (m) => Number(m[1]) },
  { re: /\s+(\d{1,2})(?:st|nd|rd|th)\s+season\s*$/i, season: (m) => Number(m[1]) },
  { re: /\s+part\s+(\d{1,2})\s*$/i, season: (m) => Number(m[1]) },
  { re: /\s+cour\s+(\d{1,2})\s*$/i, season: (m) => Number(m[1]) },
];

export function normalizeTitle(input: string): string {
  const cleaned = input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/g, " ")
    .trim()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/\s+/g, " ");

  // "journey s end" -> "journeys end": apostrophe removal leaves orphan
  // letters that would otherwise make two spellings of one title look
  // different. Single-letter words that matter ("a", "i") are kept.
  const merged: string[] = [];
  for (const token of cleaned.split(" ").filter(Boolean)) {
    const previous = merged[merged.length - 1];
    if (token.length === 1 && token !== "a" && token !== "i" && previous) {
      merged[merged.length - 1] = previous + token;
    } else {
      merged.push(token);
    }
  }
  return merged.join(" ");
}

export interface SeasonHint {
  base: string;
  season: number | null;
}

/**
 * "Saga of Tanya the Evil II" -> { base: "Saga of Tanya the Evil", season: 2 }
 * "Attack on Titan Season 3"  -> { base: "Attack on Titan", season: 3 }
 */
export function extractSeasonHint(title: string): SeasonHint {
  for (const { re, season } of SEASON_PATTERNS) {
    const m = title.match(re);
    if (m) {
      const base = title.slice(0, m.index).trim().replace(/[:\-\u2013]\s*$/, "").trim();
      if (base) return { base, season: season(m) };
    }
  }

  const roman = title.match(/\s+(I{2,3}|IV|VI{0,3}|IX|X)\s*$/i);
  if (roman) {
    const value = ROMAN[(roman[1] ?? "").toLowerCase()];
    if (value) {
      const base = title.slice(0, roman.index).trim().replace(/[:\-\u2013]\s*$/, "").trim();
      if (base) return { base, season: value };
    }
  }

  // Trailing 2-10 only, so years like "2003" are not swallowed.
  const digit = title.match(/\s+(\d{1,2})\s*$/);
  if (digit) {
    const n = Number(digit[1]);
    if (n >= 2 && n <= 10) {
      const base = title.slice(0, digit.index).trim().replace(/[:\-\u2013]\s*$/, "").trim();
      if (base) return { base, season: n };
    }
  }

  return { base: title, season: null };
}

function bigrams(value: string): Map<string, number> {
  const map = new Map<string, number>();
  const s = ` ${value} `;
  for (let i = 0; i < s.length - 1; i++) {
    const gram = s.slice(i, i + 2);
    map.set(gram, (map.get(gram) ?? 0) + 1);
  }
  return map;
}

function diceCoefficient(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const left = bigrams(a);
  const right = bigrams(b);
  let overlap = 0;
  let leftTotal = 0;
  let rightTotal = 0;
  for (const count of left.values()) leftTotal += count;
  for (const count of right.values()) rightTotal += count;
  for (const [gram, count] of left) {
    const other = right.get(gram);
    if (other) overlap += Math.min(count, other);
  }
  return (2 * overlap) / (leftTotal + rightTotal);
}

function tokenOverlap(a: string, b: string): number {
  const left = new Set(a.split(" ").filter(Boolean));
  const right = new Set(b.split(" ").filter(Boolean));
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared++;
  return shared / Math.max(left.size, right.size);
}

/** 0..1 similarity between two already-normalised titles. */
export function titleSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dice = diceCoefficient(a, b);
  const tokens = tokenOverlap(a, b);
  const score = 0.6 * dice + 0.4 * tokens;
  const contains = a.includes(b) || b.includes(a) ? 0.1 : 0;
  return Math.min(1, score + contains);
}

export interface MatchCandidate {
  titles: string[];
  year?: number | null;
  kind?: string | null;
}

export interface MatchInput {
  query: string;
  year?: number | null;
  kind?: string | null;
}

const KIND_AFFINITY: Record<string, string[]> = {
  ANIME: ["TV", "MOVIE", "OVA", "ONA", "SPECIAL", "TV_SHORT"],
  MOVIE: ["MOVIE"],
  TV: ["TV"],
  KDRAMA: ["TV"],
};

/**
 * Score a candidate against the query. Title dominates; year and format break
 * ties. 1.0 is a perfect match.
 */
export function scoreCandidate(input: MatchInput, candidate: MatchCandidate): number {
  const queryVariants = [input.query, extractSeasonHint(input.query).base]
    .map(normalizeTitle)
    .filter(Boolean);

  let best = 0;
  for (const variant of queryVariants) {
    for (const title of candidate.titles) {
      const normalized = normalizeTitle(title);
      const similarity = Math.max(
        titleSimilarity(variant, normalized),
        titleSimilarity(variant, normalizeTitle(extractSeasonHint(title).base)),
      );
      if (similarity > best) best = similarity;
    }
  }

  let yearScore = 0.5;
  if (input.year && candidate.year) {
    const diff = Math.abs(input.year - candidate.year);
    yearScore = Math.max(0, 1 - diff / 6);
  }

  let kindScore = 0.5;
  if (input.kind) {
    const allowed = KIND_AFFINITY[input.kind] ?? [];
    kindScore = candidate.kind && allowed.includes(candidate.kind) ? 1 : 0;
  }

  return Math.min(1, best * 0.68 + yearScore * 0.22 + kindScore * 0.1);
}

export const ACCEPT_THRESHOLD = 0.82;
export const POSSIBLE_THRESHOLD = 0.6;

export type MatchVerdict = "ACCEPT" | "POSSIBLE" | "REJECT";

export function verdictFor(score: number): MatchVerdict {
  if (score >= ACCEPT_THRESHOLD) return "ACCEPT";
  if (score >= POSSIBLE_THRESHOLD) return "POSSIBLE";
  return "REJECT";
}
