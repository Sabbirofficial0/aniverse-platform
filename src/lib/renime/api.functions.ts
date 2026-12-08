import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import * as R from "./renime.server";

type P = "animesalt" | "watchanimeworld";
const prov = (p: unknown): P => (p === "watchanimeworld" ? "watchanimeworld" : "animesalt");
const str = (v: unknown, max = 200) => String(v ?? "").slice(0, max);

export const fetchHome = createServerFn({ method: "GET" })
  .inputValidator((d: { provider?: string }) => ({ provider: prov(d?.provider) }))
  .handler(({ data }) => R.getHome(data.provider));

export const fetchInfo = createServerFn({ method: "GET" })
  .inputValidator((d: { id: string; provider?: string }) => ({ id: str(d.id).replace(/[^a-z0-9-]/gi, ""), provider: prov(d.provider) }))
  .handler(({ data }) => R.getInfo(data.id, data.provider));

export const fetchEpisodes = createServerFn({ method: "GET" })
  .inputValidator((d: { id: string; season: number; postId?: string | undefined; provider?: string }) => ({
    id: str(d.id).replace(/[^a-z0-9-]/gi, ""),
    season: Math.max(0, Math.floor(Number(d.season) || 1)),
    postId: str(d.postId).replace(/\D/g, ""),
    provider: prov(d.provider),
  }))
  .handler(({ data }) => R.getEpisodes(data.id, data.season, data.provider, data.postId || undefined));

export const fetchEmbed = createServerFn({ method: "GET" })
  .inputValidator((d: { id: string; provider?: string }) => ({ id: str(d.id).replace(/[^a-z0-9-]/gi, ""), provider: prov(d.provider) }))
  .handler(({ data }) => R.getEmbed(data.id, data.provider));

export const fetchSearch = createServerFn({ method: "GET" })
  .inputValidator((d: { q: string; provider?: string }) => ({ q: str(d.q, 100).trim(), provider: prov(d.provider) }))
  .handler(({ data }) => (data.q ? R.search(data.q, data.provider) : []));

export const fetchType = createServerFn({ method: "GET" })
  .inputValidator((d: { path: string; page?: number; pathType?: "category" | "letter"; provider?: string }) => ({
    path: str(d.path).replace(/[^a-z0-9\-/]/gi, ""),
    page: Math.max(1, Math.floor(Number(d.page) || 1)),
    pathType: d.pathType === "letter" ? ("letter" as const) : ("category" as const),
    provider: prov(d.provider),
  }))
  .handler(({ data }) => R.getType(data.path, data.page, data.pathType, data.provider));

const stale = 5 * 60 * 1000;
export const homeQuery = () => queryOptions({ queryKey: ["home"], queryFn: () => fetchHome({ data: {} }), staleTime: stale });
export const infoQuery = (id: string) => queryOptions({ queryKey: ["info", id], queryFn: () => fetchInfo({ data: { id } }), staleTime: stale });
export const typeQuery = (path: string, page: number, pathType: "category" | "letter" = "category") =>
  queryOptions({ queryKey: ["type", pathType, path, page], queryFn: () => fetchType({ data: { path, page, pathType } }), staleTime: stale });
export const searchQuery = (q: string) => queryOptions({ queryKey: ["search", q], queryFn: () => fetchSearch({ data: { q } }), staleTime: stale });
export const episodesQuery = (id: string, season: number, postId?: string) =>
  queryOptions({ queryKey: ["episodes", id, season], queryFn: () => fetchEpisodes({ data: { id, season, postId } }), staleTime: stale });
export const embedQuery = (id: string) => queryOptions({ queryKey: ["embed", id], queryFn: () => fetchEmbed({ data: { id } }), staleTime: stale });
