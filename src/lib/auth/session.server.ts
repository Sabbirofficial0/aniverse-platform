import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";
import { getDB } from "@/lib/db/db.server";
import { randomToken, sha256 } from "./crypto";

export const COOKIE = "av_session";
const TTL = 30 * 24 * 60 * 60 * 1000;

export interface PublicUser {
  id: string; email: string; username: string;
  displayName: string | null; avatarUrl: string | null; bio: string | null; createdAt: number;
}
type Row = { id: string; email: string; username: string; display_name: string | null; avatar_url: string | null; bio: string | null; created_at: number };
export const toPublic = (r: Row): PublicUser => ({
  id: r.id, email: r.email, username: r.username, displayName: r.display_name,
  avatarUrl: r.avatar_url, bio: r.bio, createdAt: r.created_at,
});

export async function createSession(userId: string) {
  const db = await getDB();
  const token = randomToken();
  const now = Date.now();
  await db.prepare("INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), userId, now + TTL, now).run();
  setCookie(COOKIE, token, {
    httpOnly: true, secure: !import.meta.env.DEV, sameSite: "lax", path: "/", maxAge: TTL / 1000,
  });
}

export async function getSessionUser(): Promise<PublicUser | null> {
  const token = getCookie(COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const db = await getDB();
  const row = await db.prepare(
    `SELECT u.id, u.email, u.username, u.display_name, u.avatar_url, u.bio, u.created_at
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?`,
  ).bind(await sha256(token), Date.now()).first<Row>();
  return row ? toPublic(row) : null;
}

export async function requireUser(): Promise<PublicUser> {
  const u = await getSessionUser();
  if (!u) throw new Error("Please sign in first.");
  return u;
}

export async function destroySession() {
  const token = getCookie(COOKIE);
  if (token) {
    const db = await getDB();
    await db.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
  }
  deleteCookie(COOKIE, { path: "/" });
}
