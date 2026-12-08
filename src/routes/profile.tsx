import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Heart, History, Settings, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { changePassword, logout, meQuery, updateProfile } from "@/lib/auth/auth.functions";
import { clearHistory, favoritesQuery, historyQuery } from "@/lib/library/library.functions";
import { Field, FormError, SubmitButton, useFormSubmit } from "@/components/auth/auth-form";
import { Poster, Spinner } from "@/components/site/anime";

export const Route = createFileRoute("/profile")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery());
    if (!me) throw redirect({ to: "/login", search: { redirect: "/profile" } });
  },
  head: () => ({ meta: [{ title: "My profile — AniVerse" }, { name: "description", content: "Your AniVerse favorites, watch history and account settings." }, { property: "og:title", content: "My profile — AniVerse" }, { property: "og:description", content: "Your AniVerse dashboard." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Profile,
});

type Tab = "favorites" | "history" | "settings";

function Profile() {
  const { data: me } = useSuspenseQuery(meQuery());
  const [tab, setTab] = useState<Tab>("favorites");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const doLogout = useServerFn(logout);
  if (!me) return null;
  const name = me.displayName || me.username;
  const signOut = async () => {
    await qc.cancelQueries();
    await doLogout();
    qc.clear();
    await navigate({ to: "/", replace: true });
  };
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-col items-center gap-4 rounded-2xl bg-card p-6 ring-1 ring-border sm:flex-row">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-primary text-2xl font-bold text-primary-foreground shadow-glow">
          {me.avatarUrl ? <img src={me.avatarUrl} alt={name} className="size-full object-cover" /> : name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <h1 className="font-display text-2xl font-bold">{name}</h1>
          <p className="text-sm text-muted-foreground">@{me.username} · joined {new Date(me.createdAt).toLocaleDateString()}</p>
          {me.bio && <p className="mt-2 text-sm">{me.bio}</p>}
        </div>
        <button onClick={signOut} className="rounded-full bg-secondary px-5 py-2 text-sm font-semibold sm:ml-auto">Sign out</button>
      </div>
      <div className="mt-6 flex gap-2 overflow-x-auto scrollbar-none">
        {([["favorites", Heart, "Favorites"], ["history", History, "Watch history"], ["settings", Settings, "Settings"]] as const).map(([k, Icon, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${tab === k ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}`}><Icon className="size-4" />{label}</button>
        ))}
      </div>
      <div className="mt-6">{tab === "favorites" ? <Favorites /> : tab === "history" ? <HistoryList /> : <SettingsPanel />}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl bg-card p-8 text-center text-sm text-muted-foreground ring-1 ring-border">{text}</p>;
}

function Favorites() {
  const q = useQuery(favoritesQuery());
  if (q.isLoading) return <Spinner />;
  if (!q.data?.length) return <Empty text="No favorites yet. Tap the heart on any anime to save it here." />;
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
      {q.data.map((f) => (
        <Link key={f.animeId} to="/anime/$id" params={{ id: f.animeId }} className="group">
          <div className="aspect-[2/3] overflow-hidden rounded-xl ring-1 ring-border transition group-hover:ring-primary"><Poster src={f.image ?? ""} alt={f.title} /></div>
          <p className="mt-2 line-clamp-2 text-sm font-semibold">{f.title}</p>
        </Link>
      ))}
    </div>
  );
}

function HistoryList() {
  const q = useQuery(historyQuery());
  const qc = useQueryClient();
  const doClear = useServerFn(clearHistory);
  if (q.isLoading) return <Spinner />;
  if (!q.data?.length) return <Empty text="Nothing watched yet. Episodes you play will show up here." />;
  return (
    <div>
      <button onClick={async () => { await doClear(); await qc.invalidateQueries({ queryKey: ["history"] }); toast.success("History cleared"); }} className="mb-4 flex items-center gap-2 rounded-full bg-secondary px-4 py-2 text-xs font-semibold"><Trash2 className="size-4" />Clear history</button>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {q.data.map((h) => (
          <Link key={h.episodeId} to="/watch/$id" params={{ id: h.episodeId }} search={{ anime: h.animeId }} className="flex gap-3 rounded-xl bg-card p-2 ring-1 ring-border transition hover:ring-primary">
            <div className="aspect-video w-32 shrink-0 overflow-hidden rounded-lg"><Poster src={h.image ?? ""} alt={h.animeTitle ?? ""} /></div>
            <div className="min-w-0 py-1">
              <p className="line-clamp-1 text-sm font-semibold">{h.animeTitle}</p>
              <p className="line-clamp-1 text-xs text-primary">{h.episodeLabel}</p>
              <p className="text-xs text-muted-foreground">{new Date(h.watchedAt).toLocaleString()}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function SettingsPanel() {
  const { data: me } = useSuspenseQuery(meQuery());
  const qc = useQueryClient();
  const doUpdate = useServerFn(updateProfile);
  const doChange = useServerFn(changePassword);
  const profile = useFormSubmit(async (d) => {
    const u = await doUpdate({ data: { displayName: d["displayName"] ?? "", avatarUrl: d["avatarUrl"] ?? "", bio: d["bio"] ?? "" } });
    qc.setQueryData(meQuery().queryKey, u);
    toast.success("Profile saved");
  });
  const pw = useFormSubmit(async (d) => {
    await doChange({ data: { currentPassword: d["currentPassword"] ?? "", newPassword: d["newPassword"] ?? "" } });
    toast.success("Password changed");
  });
  if (!me) return null;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={profile.onSubmit} className="space-y-4 rounded-2xl bg-card p-6 ring-1 ring-border">
        <h2 className="font-display text-lg font-bold">Profile</h2>
        <Field label="Display name" name="displayName" defaultValue={me.displayName ?? ""} />
        <Field label="Avatar image link" name="avatarUrl" defaultValue={me.avatarUrl ?? ""} />
        <Field label="Bio" name="bio" textarea defaultValue={me.bio ?? ""} />
        <FormError error={profile.error} />
        <SubmitButton pending={profile.pending}>Save profile</SubmitButton>
      </form>
      <form onSubmit={async (e) => { await pw.onSubmit(e); }} className="space-y-4 rounded-2xl bg-card p-6 ring-1 ring-border">
        <h2 className="font-display text-lg font-bold">Change password</h2>
        <p className="text-xs text-muted-foreground">Signed in as {me.email}. Changing your password signs out your other devices.</p>
        <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
        <Field label="New password (8+ characters)" name="newPassword" type="password" autoComplete="new-password" />
        <FormError error={pw.error} />
        <SubmitButton pending={pw.pending}>Update password</SubmitButton>
      </form>
    </div>
  );
}
