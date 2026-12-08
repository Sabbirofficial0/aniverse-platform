import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { getDB } from "@/lib/db/db.server";
import { hashPassword, verifyPassword } from "./crypto";
import { createSession, destroySession, getSessionUser, requireUser, toPublic } from "./session.server";
import { loginSchema, parse, passwordChangeSchema, profileSchema, registerSchema } from "./validation";

export const getMe = createServerFn({ method: "GET" }).handler(async () => getSessionUser());
export const meQuery = () => queryOptions({ queryKey: ["me"], queryFn: () => getMe(), staleTime: 60_000 });

export const register = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => parse(registerSchema, d))
  .handler(async ({ data }) => {
    const db = await getDB();
    const taken = await db.prepare("SELECT email, username FROM users WHERE email = ? OR username = ?")
      .bind(data.email, data.username).first<{ email: string; username: string }>();
    if (taken) throw new Error(taken.email.toLowerCase() === data.email ? "That email is already registered." : "That username is taken.");
    const id = crypto.randomUUID();
    const now = Date.now();
    await db.prepare(
      "INSERT INTO users (id, email, username, password_hash, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(id, data.email, data.username, await hashPassword(data.password), data.username, now, now).run();
    await createSession(id);
    return { ok: true };
  });

export const login = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => parse(loginSchema, d))
  .handler(async ({ data }) => {
    const db = await getDB();
    const row = await db.prepare("SELECT id, password_hash FROM users WHERE email = ? OR username = ?")
      .bind(data.identifier.toLowerCase(), data.identifier).first<{ id: string; password_hash: string }>();
    if (!row || !(await verifyPassword(data.password, row.password_hash))) throw new Error("Wrong email/username or password.");
    await db.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").bind(row.id, Date.now()).run();
    await createSession(row.id);
    return { ok: true };
  });

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  await destroySession();
  return { ok: true };
});

export const updateProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => parse(profileSchema, d))
  .handler(async ({ data }) => {
    const u = await requireUser();
    const db = await getDB();
    await db.prepare("UPDATE users SET display_name = ?, avatar_url = ?, bio = ?, updated_at = ? WHERE id = ?")
      .bind(data.displayName || null, data.avatarUrl || null, data.bio || null, Date.now(), u.id).run();
    const row = await db.prepare("SELECT id, email, username, display_name, avatar_url, bio, created_at FROM users WHERE id = ?").bind(u.id).first<any>();
    return toPublic(row);
  });

export const changePassword = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => parse(passwordChangeSchema, d))
  .handler(async ({ data }) => {
    const u = await requireUser();
    const db = await getDB();
    const row = await db.prepare("SELECT password_hash FROM users WHERE id = ?").bind(u.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(data.currentPassword, row.password_hash))) throw new Error("Current password is wrong.");
    await db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").bind(await hashPassword(data.newPassword), Date.now(), u.id).run();
    await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id).run();
    await createSession(u.id);
    return { ok: true };
  });
