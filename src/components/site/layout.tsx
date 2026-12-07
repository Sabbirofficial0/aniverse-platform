import { Link, useNavigate } from "@tanstack/react-router";
import { Search, Menu, X, Flame, User } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { meQuery } from "@/lib/auth/auth.functions";
import { useState } from "react";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/browse/$", params: { _splat: "type/anime" }, label: "Anime" },
  { to: "/browse/$", params: { _splat: "movies" }, label: "Movies" },
  { to: "/browse/$", params: { _splat: "status/ongoing" }, label: "Ongoing" },
  { to: "/genres", label: "Genres" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const me = useQuery(meQuery());
  const account = me.data ? (
    <Link to="/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-full bg-secondary py-1 pl-1 pr-3 text-sm font-semibold">
      <span className="grid size-8 place-items-center overflow-hidden rounded-full bg-gradient-primary text-primary-foreground">
        {me.data.avatarUrl ? <img src={me.data.avatarUrl} alt="" className="size-full object-cover" /> : (me.data.displayName || me.data.username).slice(0, 1).toUpperCase()}
      </span>
      <span className="max-w-24 truncate">{me.data.displayName || me.data.username}</span>
    </Link>
  ) : (
    <Link to="/login" search={{ redirect: "/profile" }} onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-sm font-bold text-primary-foreground">
      <User className="size-4" /> Sign in
    </Link>
  );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    navigate({ to: "/search", search: { q: q.trim() } });
  };
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 md:gap-4">
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-primary shadow-glow">
            <Flame className="size-4 text-primary-foreground" />
          </span>
          <span>Ani<span className="text-gradient">Verse</span></span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link key={n.label} to={n.to} {...("params" in n ? { params: n.params, search: { page: 1 } } : {})} className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground" activeProps={{ className: "text-foreground" }} activeOptions={{ exact: true }}>
              {n.label}
            </Link>
          ))}
        </nav>
        <form onSubmit={submit} className="ml-auto hidden items-center md:flex">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search anime…" className="h-10 w-64 rounded-full border border-input bg-secondary pl-9 pr-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/30" />
          </div>
        </form>
        <div className="ml-auto shrink-0 md:ml-0">{account}</div>
        <button aria-label="Menu" onClick={() => setOpen((o) => !o)} className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary md:hidden">
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-border px-4 pb-4 md:hidden animate-fade-up">
          <form onSubmit={submit} className="relative mt-3">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search anime…" className="h-11 w-full rounded-full border border-input bg-secondary pl-9 pr-4 text-sm outline-none focus:border-primary" />
          </form>
          <nav className="mt-3 grid grid-cols-2 gap-2">
            {NAV.map((n) => (
              <Link key={n.label} to={n.to} {...("params" in n ? { params: n.params, search: { page: 1 } } : {})} onClick={() => setOpen(false)} className="rounded-lg bg-secondary px-3 py-2.5 text-sm font-medium">
                {n.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground">
      <p>AniVerse does not host any files. All content is provided by Renime-API sources.</p>
    </footer>
  );
}
