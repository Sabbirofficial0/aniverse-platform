import { createFileRoute } from "@tanstack/react-router";
import { episodeSources, fail, guard, ok, preflight } from "@/lib/api/v1.server";
import { idParam } from "@/lib/api/v1-params";

export const Route = createFileRoute("/api/public/v1/episodes/$id/sources")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        const id = idParam.safeParse(params.id);
        if (!id.success) return fail(400, "BAD_REQUEST", "Invalid episode id");
        return guard(async () => {
          const sources = await episodeSources(id.data);
          return ok(sources, { perPage: sources.length, total: sources.length }, 300);
        });
      },
    },
  },
});
