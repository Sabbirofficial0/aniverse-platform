import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { episodesQuery } from "@/lib/renime/api.functions";
import { historyQuery } from "@/lib/library/library.functions";
import type { Details, Episode } from "@/lib/renime/types";
import { Spinner, ErrorState } from "@/components/site/anime";

const AUTOPLAY_KEY = "aniverse:autoplay";

/** Episodes for one season, reusing the first-season list that ships with the anime info. */
export function useSeasonEpisodes(info: Details | undefined, animeId: string, season: number) {
  const first = info?.seasonsList?.[0] ?? 1;
  const isFirst = season === first;
  const q = useQuery({ ...episodesQuery(animeId, season, info?.postId), enabled: !!info && info.type !== "movie" && !isFirst });
  const list: Episode[] = isFirst ? info?.episodesList ?? [] : q.data?.episodes ?? [];
  return { list, isLoading: !isFirst && q.isLoading, isError: !isFirst && q.isError, refetch: q.refetch };
}

/** Best-effort detection of "video finished" messages sent by embedded players. */
function isEndedMessage(data: unknown): boolean {
  let d = data;
  if (typeof d === "string") {
    if (/\b(ended|complete|finished)\b/i.test(d) && d.length < 500) {
      try { d = JSON.parse(d); } catch { return true; }
    } else return false;
  }
  if (!d || typeof d !== "object") return false;
  const o = d as Record<string, unknown>;
  const vals = [o["event"], o["type"], o["state"], o["action"], o["name"], (o["data"] as Record<string, unknown> | undefined)?.["event"]];
  return vals.some((v) => typeof v === "string" && /^(video[-_:]?)?(ended|complete|completed|finished|end)$/i.test(v));
}

export function EpisodeNavigator({ info, animeId, currentId, season, signedIn }: { info: Details; animeId: string; currentId: string; season: number; signedIn: boolean }) {
  const navigate = useNavigate();
  const [selSeason, setSelSeason] = useState(season);
  useEffect(() => setSelSeason(season), [season]);
  const playing = useSeasonEpisodes(info, animeId, season);
  const shown = useSeasonEpisodes(info, animeId, selSeason);
  const seasons = info.seasonsList ?? [];
  const nextSeason = seasons[seasons.indexOf(season) + 1];
  const nextSeasonEps = useSeasonEpisodes(info, animeId, nextSeason ?? -1);

  const idx = playing.list.findIndex((e) => e.id === currentId);
  const prev = idx > 0 ? playing.list[idx - 1] : undefined;
  const nextInSeason = idx >= 0 ? playing.list[idx + 1] : undefined;
  const next = nextInSeason ?? (idx === playing.list.length - 1 && nextSeason !== undefined ? nextSeasonEps.list[0] : undefined);
  const nextSeasonNum = nextInSeason ? season : nextSeason ?? season;

  const history = useQuery({ ...historyQuery(), enabled: signedIn });
  const watched = useMemo(() => new Set((history.data ?? []).filter((h) => h.animeId === animeId).map((h) => h.episodeId)), [history.data, animeId]);
  const lastWatched = history.data?.find((h) => h.animeId === animeId && h.episodeId !== currentId)?.episodeId;

  const [autoplay, setAutoplay] = useState(true);
  useEffect(() => { setAutoplay(localStorage.getItem(AUTOPLAY_KEY) !== "off"); }, []);
  const toggleAutoplay = () => setAutoplay((a) => { localStorage.setItem(AUTOPLAY_KEY, a ? "off" : "on"); return !a; });

  const go = (e: Episode, s: number) => navigate({ to: "/watch/$id", params: { id: e.id }, search: { anime: animeId, season: s } });
  const nextRef = useRef<() => void>(() => {});
  nextRef.current = () => { if (autoplay && next) void go(next, nextSeasonNum); };
  useEffect(() => {
    const onMsg = (ev: MessageEvent) => { if (isEndedMessage(ev.data)) nextRef.current(); };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  const currentRow = useRef<HTMLAnchorElement | null>(null);
  useEffect(() => { currentRow.current?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [currentId, shown.list.length]);

  const btn = "flex min-w-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <section className="mt-5">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <button disabled={!prev} onClick={() => prev && go(prev, season)} className={`${btn} justify-center bg-secondary`}>
          <ChevronLeft className="size-4 shrink-0" /><span className="truncate">Previous</span>
        </button>
        <button disabled={!next} onClick={() => next && go(next, nextSeasonNum)} className={`${btn} justify-center bg-gradient-primary text-primary-foreground shadow-glow`}>
          <span className="truncate">{next ? `Next · EP ${next.episode}` : "No next episode"}</span><ChevronRight className="size-4 shrink-0" />
        </button>
        <label className="col-span-2 flex cursor-pointer items-center justify-center gap-2 text-xs font-semibold text-muted-foreground sm:ml-auto">
          <span>Autoplay next</span>
          <button type="button" role="switch" aria-checked={autoplay} onClick={toggleAutoplay} className={`relative h-6 w-11 rounded-full transition ${autoplay ? "bg-primary" : "bg-secondary ring-1 ring-border"}`}>
            <span className={`absolute top-0.5 size-5 rounded-full bg-foreground transition-all ${autoplay ? "left-[22px]" : "left-0.5"}`} />
          </button>
        </label>
      </div>
      {autoplay && next && <p className="mt-2 text-center text-[11px] text-muted-foreground sm:text-right">Plays EP {next.episode} automatically when the video player reports the episode has ended.</p>}

      <div className="mt-6 rounded-2xl bg-card p-3 ring-1 ring-border sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold">Episodes</h2>
          <span className="text-xs text-muted-foreground">{shown.list.length ? `${shown.list.length} episodes` : ""}</span>
        </div>
        {seasons.length > 1 && (
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {seasons.map((s) => (
              <button key={s} onClick={() => setSelSeason(s)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${s === selSeason ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}`}>
                {info.seasonLabels?.[s] ?? `Season ${s}`}
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 max-h-[26rem] overflow-y-auto pr-1">
          {shown.isLoading ? <Spinner label="Loading episodes…" /> : shown.isError ? <ErrorState onRetry={() => shown.refetch()} /> : shown.list.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No episodes are available for this season yet.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {shown.list.map((e) => {
                const current = e.id === currentId;
                const available = !!e.id;
                const body = (
                  <>
                    <span className={`grid size-10 shrink-0 place-items-center rounded-lg text-sm font-bold ${current ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}`}>
                      {current ? <Play className="size-4 fill-current" /> : e.episode}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-bold text-primary">EP {e.episode}{current ? " · Now playing" : lastWatched === e.id ? " · Last watched" : ""}</span>
                      <span className="line-clamp-1 text-sm font-semibold">{e.title || `Episode ${e.episode}`}</span>
                    </span>
                    {!available ? <span className="shrink-0 text-[10px] font-semibold text-muted-foreground">Unavailable</span> : watched.has(e.id) && !current ? <Check className="size-4 shrink-0 text-muted-foreground" aria-label="Watched" /> : null}
                  </>
                );
                const cls = `flex items-center gap-3 rounded-xl p-2 ring-1 transition ${current ? "bg-primary/10 ring-primary" : "ring-border hover:ring-primary"}`;
                return (
                  <li key={e.id || `${e.season}-${e.episode}`}>
                    {available ? (
                      <Link ref={current ? currentRow : undefined} to="/watch/$id" params={{ id: e.id }} search={{ anime: animeId, season: selSeason }} aria-current={current ? "true" : undefined} className={cls}>{body}</Link>
                    ) : (
                      <div aria-disabled className={`${cls} cursor-not-allowed opacity-50`}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
