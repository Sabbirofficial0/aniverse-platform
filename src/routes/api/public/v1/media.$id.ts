import { createFileRoute } from "@tanstack/react-router";
import { getInfo } from "@/lib/renime/renime.server";
import { fail, guard, mediaDetails, ok, preflight } from "@/lib/api/v1.server";
import { idParam } from "@/lib/api/v1-params";

export const Route = createFileRoute("/api/public/v1/media/$id")({
  server: {
    handlers: {
      OPTIONS: async () => preflight(),
      GET: async ({ params }) => {
        const id = idParam.safeParse(params.id);
        if (!id.success) return fail(400, "BAD_REQUEST", "Invalid media id");
        return guard(async () => ok(mediaDetails(await getInfo(id.data)), {}, 600));
      },
    },
  },
});
