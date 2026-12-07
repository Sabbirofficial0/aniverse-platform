/**
 * Server-side port of Renime-API (https://github.com/itzzzDark/Renime-API) extractors.
 * Same providers, same scraping logic, same JSON response shapes.
 * Copyright (c) 2025 Dark & Pyro Team — Educational use only.
 */
import * as cheerio from "cheerio";
import type { AnimeItem, Details, Episode, HomeData, Server, TypePage, SearchItem } from "./types";

type CheerioAPI = ReturnType<typeof cheerio.load>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type El = any;

export const PROVIDERS = {
  animesalt: { id: "animesalt", name: "AnimeSalt", baseUrl: "https://animesalt.cx" },
  watchanimeworld: { id: "watchanimeworld", name: "WatchAnimeWorld", baseUrl: "https://watchanimeworld.one" },
} as const;
export type ProviderId = keyof typeof PROVIDERS;

const UAS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
];
const ua = () => UAS[Math.floor(Math.random() * UAS.length)]!;

class HttpError extends Error {
  constructor(public status: number, url: string) {
    super(`HTTP ${status} ${url}`);
  }
}

async function request(url: string, init: RequestInit = {}, retries = 2): Promise<string> {
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: {
          "User-Agent": ua(),
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) throw new HttpError(res.status, url);
      return await res.text();
    } catch (e) {
      last = e;
      if (e instanceof HttpError && e.status === 404) break;
      if (i < retries) await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw last;
}

const sanitize = (t?: string) => (t ? t.trim().replace(/\s+/g, " ") : "");
const attr = (el: El, a: string) => (el?.attr(a) ?? "").trim();
const text = (el: El) => sanitize(el?.text());

function normImg(u: string) {
  if (!u) return "";
  if (u.startsWith("//")) u = `https:${u}`;
  return u.replace(/img\.anime-world\.co/g, "img.watchanimeworld.net").replace(/http:\/\//g, "https://");
}

function pickImg(i: El) {
  const src = attr(i, "src");
  const ds = attr(i, "data-src") || attr(i, "data-lazy-src");
  return normImg(src && !src.startsWith("data:") ? src : ds || "");
}

class Base {
  baseUrl: string;
  constructor(public provider: ProviderId = "animesalt") {
    this.baseUrl = (PROVIDERS[provider] ?? PROVIDERS.animesalt).baseUrl;
  }
  build(path: string) {
    if (!path) return this.baseUrl;
    if (/^https?:\/\//.test(path)) return path;
    return `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  }
  parse(link: string): { id: string; type: string } {
    if (!link) return { id: "", type: "" };
    const full = this.build(link);
    const parts = full.replace(/\/$/, "").split("/").filter(Boolean);
    const id = parts[parts.length - 1] ?? "";
    const type = full.includes("/series/") ? "series" : full.includes("/movies/") || full.includes("/movie/") ? "movie" : "unknown";
    return { id, type };
  }
  img($: CheerioAPI, el: El) {
    return pickImg($(el).find("img").first());
  }
  item($: CheerioAPI, el: El): AnimeItem {
    const { id, type } = this.parse(attr($(el).find("a.lnk-blk").first(), "href"));
    const title = text($(el).find(".entry-title").first()) || attr($(el).find("img").first(), "alt").replace(/^Image\s+/, "");
    return { id, type, title, image: this.img($, el) };
  }
  episode($: CheerioAPI, el: El): Episode {
    const num = text($(el).find(".num-epi").first());
    const link = attr($(el).find("a.lnk-blk").first(), "href");
    const parts = link ? this.build(link).split("/").filter(Boolean) : [];
    let season = "";
    let episode = "";
    const eid = parts[parts.length - 1] ?? "";
    const m = num.match(/(\d+)[xX](\d+)/) ?? num.match(/[sS](\d+)[eE](\d+)/) ?? eid.match(/-(\d+)x(\d+)$/);
    if (m) {
      season = m[1]!;
      episode = m[2]!;
    }
    return { id: parts[parts.length - 1] ?? "", season, episode, title: text($(el).find(".entry-title").first()), image: this.img($, el) };
  }
}

/* ---------- /api/home ---------- */
export async function getHome(provider?: ProviderId): Promise<HomeData> {
  const b = new Base(provider);
  const $ = cheerio.load(await request(`${b.baseUrl}/`));
  const data: HomeData = { newestDrops: [], newAnimeArrivals: [], cartoonSeries: [], animeMovies: [], cartoonFilms: [], mostWatchedShows: [], mostWatchedFilms: [] };
  const dedupe = (arr: AnimeItem[], it: AnimeItem) => !arr.some((x) => (x.id && it.id ? x.id === it.id : x.title === it.title));

  $("#widget_list_episodes-5 .swiper-slide, .widget_list_episodes .swiper-slide").each((_, el) => {
    const it = b.item($, el);
    const season = text($(el).find(".post-ql").first());
    const episodes = text($(el).find(".year").first());
    if (season) it.season = season;
    if (episodes) it.episodes = episodes;
    if (it.title && dedupe(data.newestDrops, it)) data.newestDrops.push(it);
  });
  const section = (wid: string, key: keyof HomeData) => {
    $(`#${wid} .post`).each((_, el) => {
      const it = b.item($, el);
      const arr = data[key];
      if (it.title && it.id && dedupe(arr, it)) arr.push(it);
    });
  };
  section("widget_list_movies_series-2", "newAnimeArrivals");
  section("widget_list_movies_series-8", "cartoonSeries");
  section("widget_list_movies_series-4", "animeMovies");
  section("widget_list_movies_series-11", "cartoonFilms");

  const mostWatched = (sel: string, key: "mostWatchedShows" | "mostWatchedFilms", movieOnly: boolean) => {
    $(sel).each((_, el) => {
      if (data[key].length >= 10) return false;
      const { id, type } = b.parse(attr($(el).find("a.item__card, a.chart-poster, a").first(), "href"));
      const img = $(el).find("img").first();
      const title = text($(el).find(".chart-title").first()) || attr(img, "alt").replace(/^Image\s+/, "");
      if (!title || !id || (movieOnly && type !== "movie")) return undefined;
      data[key].push({ id, type, title, image: pickImg(img), rank: data[key].length + 1 });
      return undefined;
    });
  };
  mostWatched("#torofilm_wdgt_popular-3 .top-picks__item, #torofilm_wdgt_popular-3-all .chart-item", "mostWatchedShows", false);
  mostWatched('#torofilm_wdgt_popular-5-all .chart-item, #torofilm_wdgt_popular-4 .top-picks__item, [id*="popular"][id*="movie"] .top-picks__item, [id*="popular"][id*="film"] .top-picks__item', "mostWatchedFilms", true);
  return data;
}

/* ---------- /api/info/:id ---------- */
export async function getInfo(id: string, provider?: ProviderId): Promise<Details> {
  const b = new Base(provider);
  let lastErr: unknown;
  for (const url of [`${b.baseUrl}/series/${id}/`, `${b.baseUrl}/movies/${id}/`]) {
    try {
      const $ = cheerio.load(await request(url, {}, 1));
      const type = url.includes("/series/") ? "series" : "movie";
      const bg = pickImg($(".bghd img.TPostBg").first()) || pickImg($(".bgft img.TPostBg").first());
      const statDiv = $("div")
        .filter((_, el) => /^\d+\s*Seasons?$/i.test(text($(el))) || /^\d+\s*Episodes?$/i.test(text($(el))))
        .first();
      const stats = statDiv.length ? statDiv.parent().children().map((_, el) => text($(el))).get() as string[] : [];
      const se = text($('article.post.single div[style*="text-align: center"]').first()) || stats.join(" ");
      const seasonsList: number[] = [];
      const seasonLabels: Record<number, string> = {};
      for (const sel of ["a.sel-temp[data-season]", ".aa-cnt.sub-menu a[data-season]", ".choose-season .sub-menu a[data-season]", "li.sel-temp a[data-season]", ".aa-drp .sub-menu a[data-season]"]) {
        $(sel).each((_, el) => {
          const n = parseInt(attr($(el), "data-season"), 10);
          if (!isNaN(n) && !seasonsList.includes(n)) {
            seasonsList.push(n);
            seasonLabels[n] = text($(el));
          }
        });
        if (seasonsList.length) break;
      }
      if (!seasonsList.length) {
        const n = parseInt(text($(".aa-drp.choose-season dt.n_s").first()), 10);
        if (!isNaN(n)) seasonsList.push(n);
        else {
          const m = se.match(/(\d+)\s*Seasons?/i);
          if (m) seasonsList.push(parseInt(m[1]!, 10));
        }
      }
      seasonsList.sort((a, z) => a - z);
      const h4list = (label: string) =>
        $("h4").filter((_, el) => text($(el)).toLowerCase() === label).first().next().find("a").map((_, el) => text($(el))).get().filter(Boolean) as string[];
      const list = (sel: string) => $(sel).map((_, el) => text($(el))).get().filter(Boolean) as string[];
      const recommended: AnimeItem[] = [];
      $(".owl-carousel .post").each((_, el) => {
        const it = b.item($, el);
        it.year = text($(el).find(".year").first());
        if (it.title) recommended.push(it);
      });
      const pm = ($("body").attr("class") ?? "").match(/postid-(\d+)/);
      const result: Details = {
        id,
        type,
        postId: pm?.[1] ?? "",
        title: text($("h1.entry-title").first()) || text($("h1").first()),
        image: pickImg($("article.post.single img").first()) || pickImg($('.bd img[alt^="Image "]').first()),
        background: bg ? normImg(bg) : "",
        description: text($(".description").first()) || text($("#overview-text").first()),
        genres: list(".genres a").length ? list(".genres a") : h4list("genres"),
        languages: list(".loadactor a").length ? list(".loadactor a") : h4list("languages"),
        duration: text($(".duration .overviewCss").first()) || (stats.find((x) => /\d+\s*(min|h)/i.test(x)) ?? ""),
        year: text($(".year .overviewCss").first()) || (stats.find((x) => /^(19|20)\d{2}$/.test(x)) ?? ""),
        rating: text($(".vote .num, .rating .num, .post-meta .vote").first()),
        recommended,
      };
      if (type !== "movie") {
        const eps: Episode[] = [];
        $("#episode_by_temp li").each((_, el) => {
          const e = b.episode($, el);
          if (e.title) eps.push(e);
        });
        result.seasonsList = seasonsList;
        result.seasonLabels = seasonLabels;
        result.episodes = se.match(/(\d+)\s*Episodes?/i)?.[1] ?? "";
        result.episodesList = eps;
      }
      return result;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error(`Not found: ${id}`);
}

/* ---------- /api/episodes/:id/:season ---------- */
export async function getEpisodes(id: string, season: number, provider?: ProviderId, postId?: string) {
  const b = new Base(provider);
  const pid = postId || (await getInfo(id, provider)).postId;
  const html = await request(`${b.baseUrl}/wp-admin/admin-ajax.php?action=action_select_season&season=${season}&post=${pid}`, {
    headers: { Accept: "*/*", Referer: `${b.baseUrl}/series/${id}/`, "X-Requested-With": "XMLHttpRequest" },
  });
  const $ = cheerio.load(html);
  const episodes: Episode[] = [];
  $("li").each((_, el) => {
    const e = b.episode($, el);
    if (e.title) episodes.push(e);
  });
  return { postId: pid, episodes };
}

/* ---------- /api/embed/:id ---------- */
function extractServers(html: string): Server[] {
  const $ = cheerio.load(html);
  const servers: Server[] = [];
  $('div[id^="options-"]').each((_, el) => {
    const oid = $(el).attr("id") ?? "";
    const m = oid.match(/options-(\d+)/);
    if (!m) return;
    const iframe = $(el).find("iframe").first();
    let url = attr(iframe, "src") || attr(iframe, "data-src");
    if (url.startsWith("//")) url = `https:${url}`;
    const name = text($(`a[href="#${oid}"] .server`).first());
    if (url) servers.push({ server: parseInt(m[1]!, 10), name: name || `Server ${m[1]}`, url });
  });
  return servers
    .filter((s) => !s.name.toLowerCase().includes("play") && !s.url.includes("play.zephyrflick.top"))
    .sort((a, z) => a.server - z.server);
}

export async function getEmbed(id: string, provider?: ProviderId) {
  const b = new Base(provider);
  try {
    return { id, servers: extractServers(await request(`${b.baseUrl}/episode/${id}/`, {}, 1)) };
  } catch (e) {
    if (!(e instanceof HttpError && e.status === 404)) throw e;
    const sid = id.match(/^(.+?)(?:-\d+x\d+)$/)?.[1] ?? id;
    let last: unknown = e;
    for (const u of [`${b.baseUrl}/series/${sid}/`, `${b.baseUrl}/movies/${sid}/`]) {
      try {
        return { id, servers: extractServers(await request(u, {}, 1)) };
      } catch (err) {
        last = err;
      }
    }
    throw last;
  }
}

/* ---------- /api/search ---------- */
export async function search(q: string, provider?: ProviderId): Promise<SearchItem[]> {
  const b = new Base(provider);
  const $ = cheerio.load(await request(`${b.baseUrl}/?s=${encodeURIComponent(q)}`));
  const out: SearchItem[] = [];
  $(".post-lst li").each((_, el) => {
    const it = b.item($, el);
    if (it.title) out.push(it);
  });
  return out;
}

export async function suggest(term: string, provider?: ProviderId): Promise<SearchItem[]> {
  const b = new Base(provider);
  const $h = cheerio.load(await request(b.baseUrl));
  const nonce = ($h("#funciones_public_js-js-extra").html() ?? "").match(/"nonce"\s*:\s*"([^"]+)"/)?.[1];
  if (!nonce) throw new Error("Nonce not found");
  const body = new URLSearchParams({ action: "action_tr_search_suggest", nonce, term });
  const html = await request(`${b.baseUrl}/wp-admin/admin-ajax.php`, {
    method: "POST",
    body: body.toString(),
    headers: { Accept: "*/*", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", Origin: b.baseUrl, Referer: `${b.baseUrl}/`, "X-Requested-With": "XMLHttpRequest" },
  }, 0);
  const $ = cheerio.load(html);
  const out: SearchItem[] = [];
  $("li").each((_, el) => {
    if (($(el).attr("class") ?? "").includes("title")) return;
    const a = $(el).find("a").first();
    const link = attr(a, "href");
    if (!link || link.startsWith("javascript") || a.attr("id") === "more-shm") return;
    const span = a.find('span[class^="type-"]').first().attr("class") ?? "";
    const parsed = b.parse(link);
    const title = a.clone().children().remove().end().text().trim();
    const type = span.includes("type-series") ? "series" : span.includes("type-movie") ? "movie" : parsed.type;
    if (title) out.push({ id: parsed.id, type, title, image: "" });
  });
  return out;
}

/* ---------- /api/category/* and /api/letter/* ---------- */
export async function getType(path: string, page: number, pathType: "category" | "letter", provider?: ProviderId): Promise<TypePage> {
  const b = new Base(provider);
  const clean = path.replace(/^\/+|\/+$/g, "");
  const suffix = page > 1 ? `/page/${page}/` : "/";
  const urls =
    pathType === "letter"
      ? [`${b.baseUrl}/letter/${clean}${suffix}`]
      : ["movies", "series"].includes(clean)
        ? [`${b.baseUrl}/${clean}${suffix}`]
        : [`${b.baseUrl}/category/${clean}${suffix}`, `${b.baseUrl}/${clean}${suffix}`];
  let last: unknown;
  for (const url of urls) {
    try {
      const $ = cheerio.load(await request(url, {}, 1));
      const items: AnimeItem[] = [];
      $(".post-lst li").each((_, el) => {
        const it = b.item($, el);
        if (it.title && !items.some((x) => x.id === it.id)) items.push(it);
      });
      let totalPages = page;
      $(".navigation.pagination .nav-links .page-link, .navigation.pagination .nav-links a").each((_, el) => {
        const n = parseInt(text($(el)), 10);
        if (n > totalPages) totalPages = n;
      });
      const hasNext = $(".navigation.pagination .nav-links a").filter((_, el) => text($(el)).toUpperCase() === "NEXT").length > 0;
      if (hasNext && totalPages <= page) totalPages = page + 1;
      return { currentPage: page, totalPages, items };
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
