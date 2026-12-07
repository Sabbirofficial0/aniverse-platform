import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { meQuery } from "@/lib/auth/auth.functions";
import { isFavoriteQuery, toggleFavorite } from "@/lib/library/library.functions";

export function FavoriteButton({ anime }: { anime: { id: string; title: string; image: string; type: string } }) {
  const me = useQuery(meQuery());
  const fav = useQuery({ ...isFavoriteQuery(anime.id), enabled: !!me.data });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toggle = useServerFn(toggleFavorite);
  const on = !!fav.data;
  const click = async () => {
    if (!me.data) {
      await navigate({ to: "/login", search: { redirect: `/anime/${anime.id}` } });
      return;
    }
    try {
      const r = await toggle({ data: { animeId: anime.id, title: anime.title, image: anime.image, type: anime.type } });
      qc.setQueryData(isFavoriteQuery(anime.id).queryKey, r.favorite);
      await qc.invalidateQueries({ queryKey: ["favorites"] });
      toast.success(r.favorite ? "Added to favorites" : "Removed from favorites");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't update favorites");
    }
  };
  return (
    <button onClick={click} aria-pressed={on} className={`mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold ring-1 transition ${on ? "bg-primary/15 text-primary ring-primary" : "bg-secondary ring-border"}`}>
      <Heart className={`size-4 ${on ? "fill-current" : ""}`} /> {on ? "In favorites" : "Add to favorites"}
    </button>
  );
}
