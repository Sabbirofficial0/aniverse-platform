import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
import { homeQuery } from "@/lib/renime/api.functions";
import { Row, Spinner, ErrorState, Poster } from "@/components/site/anime";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AniVerse — Trending & Latest Anime" },
      { name: "description", content: "Watch trending anime, newest episodes and movies on AniVerse." },
      { property: "og:title", content: "AniVerse — Trending & Latest Anime" },
      { property: "og:description", content: "Watch trending anime, newest episodes and movies." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(homeQuery()),
  pendingComponent: () => <Spinner label="Loading anime…" />,
  errorComponent: () => <ErrorState onRetry={() => location.reload()} />,
  component: Home,
});

function Home() {
  const { data } = useSuspenseQuery(homeQuery());
  const hero = data.mostWatchedShows[0] ?? data.newAnimeArrivals[0];
  return (
    <div>
      {hero && (
        <section className="relative h-[60vh] min-h-96 overflow-hidden">
          <div className="absolute inset-0 scale-110 blur-2xl opacity-50"><Poster src={hero.image} alt="" /></div>
          <div className="absolute inset-0 bg-fade-b" />
          <div className="relative mx-auto flex h-full max-w-7xl items-end gap-6 px-4 pb-10">
            <div className="hidden w-48 shrink-0 overflow-hidden rounded-xl shadow-glow sm:block aspect-[2/3]"><Poster src={hero.image} alt={hero.title} /></div>
            <div className="animate-fade-up">
              <span className="text-xs font-bold uppercase tracking-widest text-accent">#1 Trending</span>
              <h1 className="mt-2 text-3xl font-bold sm:text-5xl">{hero.title}</h1>
              <Link to="/anime/$id" params={{ id: hero.id }} className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-3 font-bold text-primary-foreground shadow-glow">
                <Play className="size-4 fill-current" /> Watch now
              </Link>
            </div>
          </div>
        </section>
      )}
      <div className="mx-auto max-w-7xl">
        <Row title="🔥 Trending Shows" items={data.mostWatchedShows} />
        <Row title="Latest Episodes" items={data.newestDrops} />
        <Row title="New Anime Arrivals" items={data.newAnimeArrivals} more="type/anime" />
        <Row title="Anime Movies" items={data.animeMovies} more="movies" />
        <Row title="Top Films" items={data.mostWatchedFilms} />
        <Row title="Cartoon Series" items={data.cartoonSeries} more="type/cartoon" />
        <Row title="Cartoon Films" items={data.cartoonFilms} />
      </div>
    </div>
  );
}
