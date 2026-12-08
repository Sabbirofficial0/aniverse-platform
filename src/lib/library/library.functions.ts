import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { getDB } from "@/lib/db/db.server";
import { getSessionUser, requireUser } from "@/lib/auth/session.server";
import { parse } from "@/lib/auth/validation";

const s = (max: number) => z.string().max(max);
const favSchema = z.object({ animeId: s(200).min(1), title: s(300), image: s(1000), type: s(50) });
const watchSchema = z.object({ episodeId: s(200).min(1), animeId: s(200).min(1), animeTitle: s(300), episodeLabel: s(300), image: s(1000) });

export interface Favorite { animeId: string; title: string; image: string | null; type: string | null; createdAt: number }
export interface HistoryItem { episodeId: string; animeId: string; animeTitle: string | null; episodeLabel: string | null; image: string | null; watchedAt: number }

export const listFavorites = createServerFn({ method: "GET" }).handler(async (): Promise<Favorite[]> => {
  const u = await requireUser();
  const db = await getDB();
  const { results } = await db.prepare(
    "SELECT anime_id AS animeId, title, image, type, created_at AS createdAt FROM favorites WHERE user_id = ? ORDER BY created_at DESC",
  ).bind(u.id).all<Favorite>();
  return results;
});

export const isFavorite = createServerFn({ method: "GET" })
  .inputValidator((id: string) => parse(s(200), id))
  .handler(async ({ data }) => {
    const u = await getSessionUser();
    if (!u) return false;
    const db = await getDB();
    return !!(await db.prepare("SELECT 1 AS x FROM favorites WHERE user_id = ? AND anime_id = ?").bind(u.id, data).first());
  });

export const toggleFavorite = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => parse(favSchema, d))
  .handler(async ({ data }) => {
    const u = await requireUser();
    const db = await getDB();
    const exists = await db.prepare("SELECT 1 AS x FROM favorites WHERE user_id = ? AND anime_id = ?").bind(u.id, data.animeId).first();
    if (exists) {
      await db.prepare("DELETE FROM favorites WHERE user_id = ? AND anime_id = ?").bind(u.id, data.animeId).run();
      return { favorite: false };
    }
    await db.prepare("INSERT INTO favorites (user_id, anime_id, title, image, type, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(u.id, data.animeId, data.title, data.image || null, data.type || null, Date.now()).run();
    return { favorite: true };
  });

export const recordWatch = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => parse(watchSchema, d))
  .handler(async ({ data }) => {
    const u = await getSessionUser();
    if (!u) return { saved: false };
    const db = await getDB();
    await db.prepare(
      `INSERT INTO watch_history (user_id, episode_id, anime_id, anime_title, episode_label, image, watched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, episode_id) DO UPDATE SET watched_at = excluded.watched_at,
         anime_title = excluded.anime_title, episode_label = excluded.episode_label, image = excluded.image`,
    ).bind(u.id, data.episodeId, data.animeId, data.animeTitle || null, data.episodeLabel || null, data.image || null, Date.now()).run();
    return { saved: true };
  });

export const listHistory = createServerFn({ method: "GET" }).handler(async (): Promise<HistoryItem[]> => {
  const u = await requireUser();
  const db = await getDB();
  const { results } = await db.prepare(
    `SELECT episode_id AS episodeId, anime_id AS animeId, anime_title AS animeTitle, episode_label AS episodeLabel,
            image, watched_at AS watchedAt FROM watch_history WHERE user_id = ? ORDER BY watched_at DESC LIMIT 100`,
  ).bind(u.id).all<HistoryItem>();
  return results;
});

export const clearHistory = createServerFn({ method: "POST" }).handler(async () => {
  const u = await requireUser();
  const db = await getDB();
  await db.prepare("DELETE FROM watch_history WHERE user_id = ?").bind(u.id).run();
  return { ok: true };
});

export const favoritesQuery = () => queryOptions({ queryKey: ["favorites"], queryFn: () => listFavorites() });
export const historyQuery = () => queryOptions({ queryKey: ["history"], queryFn: () => listHistory() });
export const isFavoriteQuery = (id: string) => queryOptions({ queryKey: ["favorite", id], queryFn: () => isFavorite({ data: id }) });
