import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { searchQuery } from "@/lib/renime/api.functions";
import { Grid, GridSkeleton, ErrorState } from "@/components/site/anime";

export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>) => ({ q: String(s["q"] ?? "") }),
  head: () => ({ meta: [{ title: "Search Anime — AniVerse" }, { name: "description", content: "Search anime series and movies." }, { property: "og:title", content: "Search Anime — AniVerse" }, { property: "og:description", content: "Search anime series and movies." }] }),
  component: SearchPage,
});

function SearchPage() {
  const { q } = Route.useSearch();
  const r = useQuery({ ...searchQuery(q), enabled: !!q });
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Results for “{q}”</h1>
      {r.isLoading ? <GridSkeleton /> : r.isError ? <ErrorState onRetry={() => r.refetch()} /> : r.data?.length ? <Grid items={r.data} /> : <p className="text-muted-foreground">No anime found.</p>}
    </div>
  );
}
