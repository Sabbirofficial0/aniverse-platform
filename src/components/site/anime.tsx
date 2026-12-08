import { Link } from "@tanstack/react-router";
import { Play, AlertTriangle, ChevronRight } from "lucide-react";
import type { AnimeItem } from "@/lib/renime/types";

export function Poster({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return src ? (
    <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <div className={`grid h-full w-full place-items-center bg-muted p-2 text-center text-xs text-muted-foreground ${className}`}>{alt}</div>
  );
}

export function AnimeCard({ item, badge }: { item: AnimeItem; badge?: string }) {
  return (
    <Link to="/anime/$id" params={{ id: item.id }} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted shadow-card ring-1 ring-border transition duration-300 group-hover:-translate-y-1 group-hover:ring-primary/60 group-hover:shadow-glow">
        <Poster src={item.image} alt={item.title} className="transition duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-fade-b opacity-70" />
        {item.rank && <span className="absolute left-2 top-2 rounded-md bg-gradient-primary px-2 py-0.5 font-display text-xs font-bold text-primary-foreground">#{item.rank}</span>}
        {(badge || item.type === "movie") && (
          <span className="absolute right-2 top-2 rounded-md bg-background/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent backdrop-blur">{badge ?? "Movie"}</span>
        )}
        {(item.season || item.episodes) && (
          <span className="absolute bottom-2 left-2 rounded-md bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
            {[item.season, item.episodes].filter(Boolean).join(" · ")}
          </span>
        )}
        <span className="absolute inset-0 m-auto grid size-12 scale-75 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 transition group-hover:scale-100 group-hover:opacity-100">
          <Play className="size-5 fill-current" />
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug transition-colors group-hover:text-primary">{item.title}</p>
    </Link>
  );
}

export function Row({ title, items, more }: { title: string; items: AnimeItem[]; more?: string }) {
  if (!items.length) return null;
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-end justify-between px-4">
        <h2 className="text-lg font-bold sm:text-xl">{title}</h2>
        {more && (
          <Link to="/browse/$" params={{ _splat: more }} search={{ page: 1 }} className="flex items-center text-sm font-semibold text-primary">
            View all <ChevronRight className="size-4" />
          </Link>
        )}
      </div>
      <div className="flex snap-x gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:gap-4">
        {items.map((it) => (
          <div key={it.id + it.title} className="w-32 shrink-0 snap-start sm:w-40 lg:w-44">
            <AnimeCard item={it} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function Grid({ items }: { items: AnimeItem[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {items.map((it, i) => (
        <div key={it.id + i} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
          <AnimeCard item={it} />
        </div>
      ))}
    </div>
  );
}

export function GridSkeleton({ n = 12 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i}>
          <div className="aspect-[2/3] rounded-xl shimmer" />
          <div className="mt-2 h-4 w-3/4 rounded shimmer" />
        </div>
      ))}
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted-foreground">
      <div className="size-10 animate-spin rounded-full border-4 border-muted border-t-primary" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-destructive/15 text-destructive">
        <AlertTriangle className="size-6" />
      </span>
      <h2 className="text-lg font-bold">Couldn't load this</h2>
      <p className="text-sm text-muted-foreground">{message ?? "The anime source didn't respond. Please try again."}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 rounded-full bg-gradient-primary px-5 py-2 text-sm font-bold text-primary-foreground shadow-glow">
          Try again
        </button>
      )}
    </div>
  );
}
