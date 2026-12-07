import { z } from "zod";

export const listParams = z.object({
  kind: z.enum(["ANIME", "MOVIE", "TV", "KDRAMA"]).default("ANIME"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(24),
});
export const searchParams = listParams.extend({
  q: z.string().trim().min(1).max(100),
  kind: z.enum(["ANIME", "MOVIE", "TV", "KDRAMA"]).optional(),
});
export const idParam = z.string().min(1).max(200).regex(/^[A-Za-z0-9._~#-]+$/);

export function queryObject(url: string) {
  return Object.fromEntries(new URL(url).searchParams.entries());
}
