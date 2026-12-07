import { unauthorizedSource } from "../lib/http";
import type { PlaybackSource } from "../types";

/**
 * Playback allowlist.
 *
 * AniVerse never resolves streams: it points at services that hold the rights.
 * Any URL that is not on this list is dropped before it can reach a client, and
 * `assertAuthorized` turns the failure into a typed 422 instead of a leak.
 */
const ALLOWED: Array<{ host: string; label: string }> = [
  { host: "youtube.com", label: "YouTube" },
  { host: "youtu.be", label: "YouTube" },
  { host: "crunchyroll.com", label: "Crunchyroll" },
  { host: "netflix.com", label: "Netflix" },
  { host: "primevideo.com", label: "Prime Video" },
  { host: "amazon.com", label: "Prime Video" },
  { host: "hidive.com", label: "HIDIVE" },
  { host: "disneyplus.com", label: "Disney+" },
  { host: "hulu.com", label: "Hulu" },
  { host: "tv.apple.com", label: "Apple TV+" },
  { host: "bilibili.tv", label: "Bilibili" },
  { host: "bilibili.com", label: "Bilibili" },
  { host: "iq.com", label: "iQIYI" },
  { host: "viu.com", label: "Viu" },
  { host: "wetv.vip", label: "WeTV" },
];

/** AniList publishes destination links by site name; map them to the allowlist. */
const SITE_ALIASES: Record<string, string> = {
  crunchyr: "crunchyroll.com",
  crunchyroll: "crunchyroll.com",
  netflix: "netflix.com",
  hulu: "hulu.com",
  "amazon prime video": "primevideo.com",
  "prime video": "primevideo.com",
  hidive: "hidive.com",
  "disney+": "disneyplus.com",
  "disney plus": "disneyplus.com",
  "apple tv+": "tv.apple.com",
  bilibili: "bilibili.tv",
  "bilibili tv": "bilibili.tv",
  iqiyi: "iq.com",
  viu: "viu.com",
  wetv: "wetv.vip",
  youtube: "youtube.com",
};

function hostnameOf(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export interface AuthorizedHost {
  host: string;
  label: string;
}

export function authorizeUrl(url: string): AuthorizedHost | null {
  const hostname = hostnameOf(url);
  if (!hostname) return null;
  for (const entry of ALLOWED) {
    if (hostname === entry.host || hostname.endsWith(`.${entry.host}`)) {
      return { host: entry.host, label: entry.label };
    }
  }
  return null;
}

export function isAuthorizedUrl(url: string): boolean {
  return authorizeUrl(url) !== null;
}

export function assertAuthorized(url: string): AuthorizedHost {
  const host = authorizeUrl(url);
  if (!host) throw unauthorizedSource(hostnameOf(url) ?? url);
  return host;
}

export function hostForSite(siteName: string): AuthorizedHost | null {
  const key = siteName.trim().toLowerCase();
  const host = SITE_ALIASES[key];
  if (host) {
    const entry = ALLOWED.find((a) => a.host === host);
    return entry ? { host: entry.host, label: entry.label } : null;
  }
  // Fall back to the URL itself when the site name is unfamiliar.
  return null;
}

const TYPE_ORDER: Record<PlaybackSource["type"], number> = {
  TRAILER: 0,
  OFFICIAL_EMBED: 1,
  OFFICIAL_DEEPLINK: 2,
};

export function combineSources(...groups: PlaybackSource[][]): PlaybackSource[] {
  const byUrl = new Map<string, PlaybackSource>();
  for (const source of groups.flat()) {
    const host = authorizeUrl(source.url);
    if (!host) continue;
    const key = `${source.type}:${source.url}`;
    if (!byUrl.has(key)) byUrl.set(key, source);
  }
  return [...byUrl.values()].sort((a, b) => {
    const byType = TYPE_ORDER[a.type] - TYPE_ORDER[b.type];
    return byType !== 0 ? byType : a.label.localeCompare(b.label);
  });
}
