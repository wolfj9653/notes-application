@AGENTS.md

# notes-application

A single-page note-taking app built with Next.js (App Router) and Supabase. Email/password auth (login, sign-up, email-confirmation callback, forgot/reset password), and a protected `/notes` page with a rich-text editor, autosave, search, pinning, tags, trash with restore, image uploads, Markdown/print export, theme toggle and keyboard shortcuts (Alt+N new note, Ctrl/Cmd+K search). `/` redirects to `/notes` (config redirect in `next.config.ts`).

## Stack

- Next.js 16.5.3 (Turbopack), React 19, TypeScript (strict), Tailwind CSS 4 (loaded via `@tailwindcss/turbopack`, see `next.config.ts`)
- Supabase (Postgres + Auth + Row Level Security) via `@supabase/supabase-js` and `@supabase/ssr`
- Rich text: Tiptap 3 (`@tiptap/react`, `@tiptap/starter-kit`). Notes are stored as HTML in `notes.body`; `app/notes/rich-text-editor.tsx` is the editor + toolbar, styled by `.tiptap-content` in `app/globals.css`. List previews strip tags (`htmlToText` in `notes-app.tsx`). Render stored HTML only through Tiptap, never with `dangerouslySetInnerHTML`.
- Images: Tiptap Image extension, uploaded to the public Supabase Storage bucket `note-images` under `<user id>/` (see migration `20261222000100_...`). Markdown export uses `turndown` (loaded on demand).
- Theme: `.dark` class on `<html>`, set by an inline script in `app/layout.tsx` and `app/theme-toggle.tsx`.
- shadcn/ui (style `base-nova`, built on Base UI, `neutral` base colour, lucide icons). Config in `components.json`; components live in `components/ui/` and are added with `npx shadcn@latest add <name>`. `cn()` is in `lib/utils.ts`. Its theme variables (`:root` light, `.dark` dark) are in `app/globals.css`: keep `:root` ABOVE `.dark` (same specificity, so the later block wins) or dark mode breaks. The app UI uses shadcn components (Button, Input, Label, Badge, Separator, DropdownMenu, AlertDialog) and theme tokens (`text-muted-foreground`, `bg-muted`, `text-destructive`, `border`) instead of hard-coded zinc/red colours. Add new UI with these, not raw `<button>`/`<input>`. Loading states: `components/ui/skeleton.tsx` and `spinner.tsx`. `app/notes/notes-skeleton.tsx` is the `<Suspense>` fallback for `/notes` (keep it matching the real layout); submit buttons show `<Spinner />` while pending. The decorative raccoon strip under the `/notes` header is `app/notes/raccoon-parade.tsx` with inline SVG raccoons (runners left to right, dancers) and pure-CSS keyframes (`.raccoon-*` in `globals.css`); it is `aria-hidden`, honours `prefers-reduced-motion`, and is hidden when printing. Delete-forever uses an `AlertDialog` (controlled by `confirmDelete` state in `notes-app.tsx`), never `window.confirm`.
- ESLint 10 with `eslint-config-next`
- Path alias: `@/*` maps to the project root (e.g. `@/lib/supabase/server`)

## Commands

Run from this folder (`notes-application/`):

```powershell
npm run dev     # dev server, http://localhost:3000 by default
npm run build   # production build
npm run lint    # eslint
```

The Claude preview config lives in the parent folder's `.claude/launch.json` (entry `notes-application`, port 3001, because the sibling app in the parent folder uses 3000).

## Next.js rules — read before coding

This Next.js version differs from older releases. Before writing code, read the matching guide in `node_modules/next/dist/docs/` (start at `app/index.md`; also see `AGENTS.md`). Things already confirmed here:

- **Cache Components is on** (`cacheComponents: true`, `partialPrefetching: true` in `next.config.ts`). Data fetching is dynamic by default; opt into caching with the `use cache` directive, `cacheLife`, `cacheTag`. Anything that reads cookies/headers/session (including Supabase auth) is a request-time read and must sit behind a `<Suspense>` boundary. Guides: `app/api-reference/config/next-config-js/cacheComponents.md`, `app/guides/authentication-with-cache-components.md`.
- Don't use the `runtime` route segment config (unsupported with Cache Components).
- **Middleware is now called Proxy**: the file is `proxy.ts` (not `middleware.ts`). Guide: `app/getting-started/proxy.md`.
- Page/layout props use the generated global helper types (e.g. `LayoutProps<"/">` in `app/layout.tsx`); run `next typegen` / `next dev` to regenerate.
- Prefer Server Components; add `"use client"` only where interactivity requires it. Mutations go through Server Actions (`app/getting-started/mutating-data.md`).

## Supabase conventions

These follow the sibling project in the parent folder, which already uses Supabase:

- Env vars in `.env.local` (gitignored); commit a `.env.example` with placeholders:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (new-style `sb_publishable_...` key)
- The secret / `service_role` key (`SUPABASE_SECRET_KEY`) bypasses Row Level Security. It may only be used in `lib/supabase/admin.ts` (server-only), for server-owned data like the weather cache. Never put it in client code, in a `NEXT_PUBLIC_` variable, in chat, or in git, and never use the admin client to act on behalf of a user.
- Schema changes are SQL migrations in `supabase/migrations/`, named `<timestamp>_<description>.sql`. Never edit an applied migration; add a new one.
- Every table gets Row Level Security enabled with explicit policies; access control lives in the database, not in app code. Tables reference `auth.users` via a `profiles`-style table with `on delete cascade`.
- Clients live in `lib/supabase/`: `client.ts` (browser), `server.ts` (Server Components/Actions, async), `proxy.ts` (session refresh used by root `proxy.ts`). Env vars are validated in `env.ts`. Check the current Supabase docs for changes rather than relying on memory.
- Authorize on the server with `supabase.auth.getUser()`, not by trusting client-supplied user ids.

## Code style

- TypeScript strict; no `any` — generate DB types from the Supabase schema once it exists.
- Keep data access in one place (e.g. `lib/` functions or a data-access layer), not scattered across components.
- Tailwind utility classes for styling; global CSS only in `app/globals.css`.

## Git

- This folder is its own git repo; `main` is pushed to the public GitHub repo `wolfj9653/notes-application`. Vercel redeploys the live site from every push to `main`, so a push is a release. Commits use short descriptive messages and end with the `Co-Authored-By` line.
- Remotes use SSH (`git@github.com:...`), not HTTPS.
- `.env*` files (except `.env.example`) are gitignored — never commit secrets.

## Open decisions (update this file as they're settled)

- Supabase: a hosted project is used (shared by dev and production; a separate production project is the next step). Keys are in `.env.local` and Vercel only.
- Migrations to apply in the Supabase SQL Editor (in order): `20261222000000_create_notes.sql`, `20261222000100_notes_tags_trash_images.sql`, `20261222000200_weather_cache.sql` (optional), `20261224000000_note_size_limits.sql` and `20261230000000_note_images_owner_select.sql` (owners need a select policy on their own images, or deleting them silently does nothing). All are safe to re-run. Migrations are not applied by deploys. New tables also need an explicit `grant ... to authenticated` (this project does not auto-expose tables to the API).
- Weather: `lib/weather.ts` (server-only, `import "server-only"`) calls WeatherAPI.com using `WEATHER_API_KEY` from `.env.local`; `app/notes/weather-widget.tsx` renders it in the notes header inside `<Suspense>`. Location comes from the visitor IP (`x-forwarded-for`), falling back to `auto:ip` on localhost. The key must never get a `NEXT_PUBLIC_` prefix. The free plan requires the visible "WeatherAPI.com" link.
- Weather cache: `lib/weather.ts` caches in two locked-down tables (`weather_cache`: one row per city, `weather_ip_cache`: HMAC-hashed visitor IP -> city, never raw IPs), both with a 1-hour TTL (`WEATHER_CACHE_TTL_SECONDS` overrides, for testing). Hit = no API call; expired = one API call; API down = serves the stale row. Without `SUPABASE_SECRET_KEY` it falls back to uncached API calls. Migration: `20261222000200_weather_cache.sql`.
- GitHub OAuth: `signInWithGitHub` in `app/login/actions.ts` + `app/login/github-button.tsx`; returns through `/auth/callback`. The GitHub provider (client ID/secret) is configured only in the Supabase dashboard, never in this repo.
- Supabase dashboard settings the app relies on: Authentication → URL Configuration must list `http://localhost:3001/auth/callback` and `https://notes-application-theta-lovat.vercel.app/auth/callback` as redirect URLs, with the Site URL set to the live address, so confirmation and reset-password emails can sign users in.
- Security: `SECURITY.md` holds the reporting policy and the latest audit (open findings, pre-launch checklist). Re-audit and update it when auth, database policies, uploads or sharing change.
- `SITE_URL` (env) is the origin used for emailed and GitHub sign-in links (`siteOrigin()` in `app/login/actions.ts`); required in production, must match a Supabase Redirect URL. `TRUSTED_PROXY_HOPS` (default 1) sets which `x-forwarded-for` entry counts as the visitor IP (`lib/client-ip.ts`). Migration `20261224000000_note_size_limits.sql` adds body/tag size limits. `next.config.ts` sends security headers.
- Validation: server input is validated with Zod schemas in `lib/validation.ts` (auth forms, `?next`/`?code`/`?error`, note saves). Notes are saved and deleted through Server Actions in `app/notes/actions.ts`, not directly from the browser. Add a schema there for any new form, URL parameter or action; the matrix is in `SECURITY.md`.
- Rate limiting: `lib/rate-limit.ts` (`checkLimit(action, { id })`) is called from the auth actions in `app/login/actions.ts` and from `lib/weather.ts` before WeatherAPI calls. Rules live in its `RULES` table. It uses Upstash Redis when `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` are set, otherwise per-process memory (`lib/memory-limiter.ts`). Never call it from `proxy.ts`, so static assets stay unlimited.
- Logging and errors: log with `logError(context, error)` from `lib/log.ts` (code only), never request bodies, emails, note content or full error objects. Never show a library `error.message` to users: map known error codes to fixed sentences. `firstError()` only passes on Zod messages registered with `msg()` in `lib/validation.ts`.
- Deployed: live at https://notes-application-theta-lovat.vercel.app on Vercel (Production env vars set there, not in the repo). Operations (logs, rollback) are in the README's Deploying section. A custom domain is not used.
- Public pages and SEO: `/privacy`, `/terms` and `/contact` (shared layout `app/legal-page.tsx`, footer `app/site-footer.tsx`), `app/robots.ts`, `app/sitemap.ts`, and icons in `app/`. `lib/site.ts` holds the site origin (from `SITE_URL`), the GitHub issue links and the optional `SUPPORT_EMAIL`. Pages set their own `title` (template `%s | Notes App`); private pages are `noindex`. Keep `/notes` and `/reset-password` out of the sitemap.
- Built: search, tags, trash, images, export. Not built yet: folders, sharing, realtime sync, AI features, self-service account deletion, error monitoring.
