import { createFileRoute, Link } from "@tanstack/react-router";

const G = ["action","adventure","comedy","drama","fantasy","romance","sci-fi","shounen","horror","mystery","slice-of-life","sports","supernatural","thriller"];
const L = ["hindi","tamil","telugu","english","japanese","bengali","malayalam"];
const N = ["crunchyroll","netflix","prime-video","cartoon-network","disney","sony-yay","hungama-tv"];
const LET = ["0-9", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

export const Route = createFileRoute("/genres")({
  head: () => ({ meta: [{ title: "Genres & Categories — AniVerse" }, { name: "description", content: "Browse anime by genre, language, network and A–Z." }, { property: "og:title", content: "Genres & Categories — AniVerse" }, { property: "og:description", content: "Browse anime by genre and category." }] }),
  component: () => (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8">
      {([["Genres", "genre", G], ["Languages", "language", L], ["Networks", "network", N], ["A–Z", "letter", LET]] as const).map(([t, pre, list]) => (
        <section key={t}>
          <h2 className="mb-3 text-xl font-bold">{t}</h2>
          <div className="flex flex-wrap gap-2">
            {list.map((x) => (
              <Link key={x} to="/browse/$" params={{ _splat: `${pre}/${x}` }} search={{ page: 1 }} className="rounded-full bg-secondary px-4 py-2 text-sm font-semibold capitalize transition hover:bg-primary hover:text-primary-foreground">{x.replace(/-/g, " ")}</Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
});
