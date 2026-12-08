import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(255),
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,20}$/, "Username: 3–20 letters, numbers or _"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});
export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or username").max(255),
  password: z.string().min(1, "Enter your password").max(128),
});
export const profileSchema = z.object({
  displayName: z.string().trim().max(50),
  avatarUrl: z.union([z.literal(""), z.string().trim().url("Avatar must be a link").max(500)]),
  bio: z.string().trim().max(300),
});
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? "Invalid input");
  return r.data;
}
