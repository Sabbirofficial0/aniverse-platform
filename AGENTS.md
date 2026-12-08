<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- All external video iframes use the shared player sandbox policy without popup or top-navigation grants, so provider ads cannot open windows or redirect AniVerse.
- User data lives in Cloudflare D1 (binding `DB`, schema in `migrations/`), accessed only through `getDB()` in `src/lib/db/db.server.ts`; the dev server falls back to a local SQLite file with the same schema so the preview works without the Workers runtime.
- Auth is self-hosted: PBKDF2 (Web Crypto) password hashes and HttpOnly `av_session` cookies whose SHA-256 is stored in `sessions`; every private server function calls `requireUser()` itself because route guards don't protect RPC endpoints.
- Android REST API lives under `src/routes/api/public/v1/` (read-only, CORS *, `Envelope<T>` = {data,meta,error}); mapping and helpers are in `src/lib/api/v1.server.ts`; season ids are `<mediaId>~<n>` so episodes need no extra lookup.
