import { createFileRoute } from "@tanstack/react-router";
import { fail, guard, ok, parseSeasonId, preflight, seasonEpisodes } from "@/lib/api/v1.server";

export const Route = createFileRoute("/api/public/v1/seasons/$id/episodes")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        const s = parseSeasonId(params.id);
        if (!s || s.mediaId.length > 200) return fail(400, "BAD_REQUEST", "Season id must look like <mediaId>~<seasonNumber>");
        return guard(async () => {
          const eps = await seasonEpisodes(s.mediaId, s.number);
          return ok(eps, { perPage: eps.length, total: eps.length }, 600);
        });
      },
    },
  },
});
