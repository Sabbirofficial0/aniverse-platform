import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { typeQuery } from "@/lib/renime/api.functions";
import { Grid, GridSkeleton, ErrorState } from "@/components/site/anime";

export const Route = createFileRoute("/browse/$")({
  validateSearch: (s: Record<string, unknown>) => ({ page: Math.max(1, Number(s["page"]) || 1) }),
  head: () => ({ meta: [{ title: "Browse Anime — AniVerse" }, { name: "description", content: "Browse anime by genre, language and category." }, { property: "og:title", content: "Browse Anime — AniVerse" }, { property: "og:description", content: "Browse anime by category." }] }),
  component: Browse,
});

function Browse() {
  const { _splat } = Route.useParams();
  const { page } = Route.useSearch();
  const path = _splat ?? "";
  const isLetter = path.startsWith("letter/");
  const r = useQuery(typeQuery(isLetter ? path.slice(7) : path, page, isLetter ? "letter" : "category"));
  const title = path.split("/").pop()?.replace(/-/g, " ") ?? "";
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold capitalize">{title}</h1>
      {r.isLoading ? <GridSkeleton /> : r.isError ? <ErrorState onRetry={() => r.refetch()} /> : (
        <>
          <Grid items={r.data?.items ?? []} />
          <div className="mt-8 flex items-center justify-center gap-3">
            {page > 1 && <Link to="/browse/$" params={{ _splat: path }} search={{ page: page - 1 }} className="rounded-full bg-secondary px-4 py-2 text-sm font-bold">Prev</Link>}
            <span className="text-sm text-muted-foreground">Page {page} / {r.data?.totalPages}</span>
            {page < (r.data?.totalPages ?? 1) && <Link to="/browse/$" params={{ _splat: path }} search={{ page: page + 1 }} className="rounded-full bg-gradient-primary px-4 py-2 text-sm font-bold text-primary-foreground">Next</Link>}
          </div>
        </>
      )}
    </div>
  );
}
