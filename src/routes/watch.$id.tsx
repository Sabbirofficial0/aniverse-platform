import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { recordWatch } from "@/lib/library/library.functions";
import { meQuery } from "@/lib/auth/auth.functions";
import { embedQuery, infoQuery } from "@/lib/renime/api.functions";
import { Spinner, ErrorState } from "@/components/site/anime";
import { PLAYER_SANDBOX } from "@/lib/player-policy";
import { EpisodeNavigator, useSeasonEpisodes } from "@/components/watch/episode-navigator";

export const Route = createFileRoute("/watch/$id")({
  validateSearch: (s: Record<string, unknown>) => {
    const n = Number(s["season"]);
    return { anime: String(s["anime"] ?? ""), ...(Number.isFinite(n) && n >= 0 && s["season"] !== undefined ? { season: Math.floor(n) } : {}) } as { anime: string; season?: number };
  },
  head: () => ({ meta: [{ title: "Watch — AniVerse" }, { name: "description", content: "Watch anime episodes online." }, { property: "og:title", content: "Watch — AniVerse" }, { property: "og:description", content: "Watch anime episodes online." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Watch,
});

function Watch() {
  const { id } = Route.useParams();
  const { anime, season: seasonParam } = Route.useSearch();
  const embed = useQuery(embedQuery(id));
  const info = useQuery({ ...infoQuery(anime), enabled: !!anime });
  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [id]);
  const server = embed.data?.servers[idx];
  const idSeason = Number(id.match(/-(\d+)x\d+$/)?.[1]);
  const season = seasonParam ?? (info.data?.seasonsList?.includes(idSeason) ? idSeason : info.data?.seasonsList?.[0] ?? 1);
  const seasonEps = useSeasonEpisodes(info.data, anime, season);
  const ep = seasonEps.list.find((e) => e.id === id) ?? info.data?.episodesList?.find((e) => e.id === id);
  const me = useQuery(meQuery());
  const save = useServerFn(recordWatch);
  const ready = !!me.data && !!info.data && !!anime;
  useEffect(() => {
    if (!ready || !info.data) return;
    const label = ep ? `S${ep.season} · EP ${ep.episode} — ${ep.title}` : info.data.type === "movie" ? "Movie" : "";
    save({ data: { episodeId: id, animeId: anime, animeTitle: info.data.title.slice(0, 300), episodeLabel: label.slice(0, 300), image: (ep?.image || info.data.image || "").slice(0, 1000) } }).catch(() => {});
  }, [ready, id, anime, !!ep]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mx-auto max-w-6xl px-0 py-4 sm:px-4">
      <div className="aspect-video w-full overflow-hidden bg-card sm:rounded-xl">
        {embed.isLoading ? <Spinner label="Finding video sources…" /> : embed.isError ? <ErrorState onRetry={() => embed.refetch()} /> : server ? (
          <iframe key={server.url} title={server.name || "Anime video player"} src={server.url} sandbox={PLAYER_SANDBOX} className="h-full w-full" allowFullScreen allow="autoplay; fullscreen; encrypted-media" referrerPolicy="origin" />
        ) : <ErrorState message="No video sources available for this episode." />}
      </div>
      <div className="px-4 sm:px-0">
        <div className="mt-4 flex flex-wrap gap-2">
          {embed.data?.servers.map((s, i) => <button key={s.url} onClick={() => setIdx(i)} className={`rounded-full px-4 py-2 text-xs font-bold ${i === idx ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}`}>{s.name}</button>)}
        </div>
        {info.data && (
          <div className="mt-6">
            <Link to="/anime/$id" params={{ id: anime }} className="text-xl font-bold hover:text-primary">{info.data.title}</Link>
            {ep && <p className="text-sm text-muted-foreground">S{ep.season} · EP {ep.episode} — {ep.title}</p>}
          </div>
        )}
        {info.data && info.data.type !== "movie" && <EpisodeNavigator info={info.data} animeId={anime} currentId={id} season={season} signedIn={!!me.data} />}
      </div>
    </div>
  );
}
