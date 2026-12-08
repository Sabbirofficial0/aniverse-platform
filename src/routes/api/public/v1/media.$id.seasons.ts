import { createFileRoute } from "@tanstack/react-router";
import { fail, guard, mediaWithSeasons, ok, preflight } from "@/lib/api/v1.server";
import { idParam } from "@/lib/api/v1-params";

export const Route = createFileRoute("/api/public/v1/media/$id/seasons")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        const id = idParam.safeParse(params.id);
        if (!id.success) return fail(400, "BAD_REQUEST", "Invalid media id");
        return guard(async () => {
          const { seasons } = await mediaWithSeasons(id.data);
          return ok(seasons, { perPage: seasons.length, total: seasons.length }, 600);
        });
      },
    },
  },
});
