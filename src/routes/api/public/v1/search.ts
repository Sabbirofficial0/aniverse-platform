import { createFileRoute } from "@tanstack/react-router";
import { fail, guard, ok, paginate, preflight, searchMedia } from "@/lib/api/v1.server";
import { queryObject, searchParams } from "@/lib/api/v1-params";

export const Route = createFileRoute("/api/public/v1/search")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ request }) => {
        const p = searchParams.safeParse(queryObject(request.url));
        if (!p.success) return fail(400, "BAD_REQUEST", p.error.issues[0]?.message ?? "Invalid query");
        const { q, kind, page, perPage } = p.data;
        return guard(async () => {
          let all = await searchMedia(q);
          if (kind) all = all.filter((m) => (kind === "MOVIE" ? m.kind === "MOVIE" : kind === "KDRAMA" ? false : m.kind !== "MOVIE"));
          return ok(paginate(all, page, perPage), { page, perPage, total: all.length }, 120);
        });
      },
    },
  },
});
