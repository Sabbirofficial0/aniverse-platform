import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Play } from "lucide-react";
import { infoQuery, episodesQuery } from "@/lib/renime/api.functions";
import { FavoriteButton } from "@/components/site/favorite-button";
import { Row, Spinner, ErrorState, Poster } from "@/components/site/anime";

export const Route = createFileRoute("/anime/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(infoQuery(params.id)),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.title ?? "Anime"} — AniVerse` }, { name: "description", content: loaderData?.description.slice(0, 160) ?? "" }, { property: "og:title", content: loaderData?.title ?? "Anime" }, { property: "og:description", content: loaderData?.description.slice(0, 160) ?? "" }, ...(loaderData?.image ? [{ property: "og:image", content: loaderData.image }, { name: "twitter:image", content: loaderData.image }] : [])] }),
  pendingComponent: () => <Spinner />,
  errorComponent: () => <ErrorState message="This anime couldn't be found." />,
  notFoundComponent: () => <ErrorState message="Anime not found." />,
  component: Details,
});

function Details() {
  const { id } = Route.useParams();
  const { data: d } = useSuspenseQuery(infoQuery(id));
  const [season, setSeason] = useState(d.seasonsList?.[0] ?? 1);
  const first = season === (d.seasonsList?.[0] ?? 1);
  const eps = useQuery({ ...episodesQuery(id, season, d.postId), enabled: d.type !== "movie" && !first });
  const list = first ? d.episodesList ?? [] : eps.data?.episodes ?? [];
  return (
    <div>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-40"><Poster src={d.background || d.image} alt="" /></div>
        <div className="absolute inset-0 bg-fade-b" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-8 pt-16 sm:flex-row">
          <div className="mx-auto aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-xl shadow-glow sm:mx-0 sm:w-56"><Poster src={d.image} alt={d.title} /></div>
          <div className="animate-fade-up">
            <h1 className="text-2xl font-bold sm:text-4xl">{d.title}</h1>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
              {[d.type, d.year, d.duration, d.episodes && `${d.episodes} episodes`, d.rating && `★ ${d.rating}`].filter(Boolean).map((x) => <span key={String(x)} className="rounded-md bg-secondary px-2 py-1 capitalize">{x}</span>)}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {d.genres.map((g) => <Link key={g} to="/browse/$" params={{ _splat: `genre/${g.toLowerCase().replace(/\s+/g, "-")}` }} search={{ page: 1 }} className="rounded-full border border-primary/40 px-3 py-1 text-xs text-primary">{g}</Link>)}
            </div>
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">{d.description}</p>
            {d.languages.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Audio: {d.languages.join(", ")}</p>}
            <div className="flex flex-wrap gap-3">
            <FavoriteButton anime={{ id, title: d.title, image: d.image, type: d.type }} />
            {d.type === "movie" && <Link to="/watch/$id" params={{ id }} search={{ anime: id }} className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-3 font-bold text-primary-foreground shadow-glow"><Play className="size-4 fill-current" /> Watch movie</Link>}
            </div>
          </div>
        </div>
      </section>
      {d.type !== "movie" && (
        <section className="mx-auto max-w-7xl px-4">
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
            {(d.seasonsList ?? []).map((s) => <button key={s} onClick={() => setSeason(s)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${s === season ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}`}>{d.seasonLabels?.[s] ?? `Season ${s}`}</button>)}
          </div>
          {eps.isLoading ? <Spinner label="Loading episodes…" /> : eps.isError ? <ErrorState onRetry={() => eps.refetch()} /> : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((e) => (
                <Link key={e.id} to="/watch/$id" params={{ id: e.id }} search={{ anime: id, season }} className="group flex gap-3 rounded-xl bg-card p-2 ring-1 ring-border transition hover:ring-primary">
                  <div className="aspect-video w-32 shrink-0 overflow-hidden rounded-lg"><Poster src={e.image} alt={e.title} /></div>
                  <div className="min-w-0 py-1"><p className="text-xs font-bold text-primary">EP {e.episode}</p><p className="line-clamp-2 text-sm font-semibold">{e.title}</p></div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="mx-auto max-w-7xl"><Row title="You may also like" items={d.recommended} /></div>
    </div>
  );
}
