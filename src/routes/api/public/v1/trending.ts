import { createFileRoute } from "@tanstack/react-router";
import { fail, guard, ok, paginate, preflight, trending } from "@/lib/api/v1.server";
import { listParams, queryObject } from "@/lib/api/v1-params";

export const Route = createFileRoute("/api/public/v1/trending")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ request }) => {
        const p = listParams.safeParse(queryObject(request.url));
        if (!p.success) return fail(400, "BAD_REQUEST", p.error.issues[0]?.message ?? "Invalid query");
        const { kind, page, perPage } = p.data;
        return guard(async () => {
          const all = await trending(kind);
          return ok(paginate(all, page, perPage), { page, perPage, total: all.length });
        });
      },
    },
  },
});
