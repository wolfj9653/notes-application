# Notes

A simple, single-page note-taking app. Sign up, write rich-text notes, and find them again with search, tags and pinning. Built with [Next.js](https://nextjs.org) and [Supabase](https://supabase.com).

## Features

- **Accounts:** email and password sign-up and login, email confirmation, password reset, and "Continue with GitHub" sign-in. Each person only sees their own notes.
- **Rich text editor:** bold, italic, underline, strikethrough, headings, bulleted and numbered lists, quotes, code blocks, links and images.
- **Autosave:** notes save as you type, and pending edits are saved when you switch tabs or close the page.
- **Organize:** pin notes to the top, add tags and filter by tag, and search by title, text or tag.
- **Trash:** deleted notes go to a Trash tab where they can be restored or deleted forever.
- **Export:** download a note as Markdown, or print it / save it as a PDF.
- **Weather:** current conditions for your area shown in the top-right of the header (WeatherAPI.com), cached in Supabase for one hour with one row per city.
- **Extras:** word count, last-edited time, light / dark / system theme, and keyboard shortcuts (`Alt+N` new note, `Ctrl/Cmd+K` search).

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router, Cache Components) with React 19 and TypeScript
- [Tailwind CSS](https://tailwindcss.com) 4 and [shadcn/ui](https://ui.shadcn.com) components
- [Supabase](https://supabase.com): Postgres, Auth, Row Level Security and Storage (via `@supabase/supabase-js` and `@supabase/ssr`)
- [Tiptap](https://tiptap.dev) 3 for the rich-text editor
- [WeatherAPI.com](https://www.weatherapi.com/) for current weather
- [Turndown](https://github.com/mixmark-io/turndown) for Markdown export
- [Zod](https://zod.dev) for server-side input validation
- [Upstash Redis](https://upstash.com) for rate limiting (optional locally)
- [Vercel](https://vercel.com) for hosting

## Getting started

### Prerequisites

- Node.js 20 or newer
- A free [Supabase](https://supabase.com) project

### 1. Install

```bash
git clone git@github.com:wolfj9653/notes-application.git
cd notes-application
npm install
```

### 2. Add your Supabase keys

Copy the example file and fill in your project's values (Supabase dashboard → Project Settings → API):

```bash
cp .env.example .env.local
```

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
```

The weather widget is optional. To enable it, get a free key at [weatherapi.com](https://www.weatherapi.com/) and add it as `WEATHER_API_KEY=your-key` (no `NEXT_PUBLIC_` prefix, so it stays on the server). Without it the header shows "Weather unavailable".

Set `SITE_URL` (for example `http://localhost:3000`) to the address the app is served from. It is used in confirmation, password-reset and GitHub sign-in links, and is required in production. Behind a proxy, optionally set `TRUSTED_PROXY_HOPS` (default 1). Log-in, sign-up, password reset and weather lookups are rate limited: in memory locally, or with Upstash Redis if you set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (recommended in production). See [SECURITY.md](SECURITY.md) for the security notes.

To cache the weather, also add your Supabase **secret key** (Project Settings → API Keys) as `SUPABASE_SECRET_KEY=your-key`. This one is powerful: it bypasses Row Level Security, so keep it server-side only. It is read only by `lib/supabase/admin.ts`, never prefix it with `NEXT_PUBLIC_`, and never commit it. Without it the weather still works, just uncached.

Use the **publishable** key for everything the browser touches. `.env.local` is gitignored.

### 3. Set up the database

In the Supabase dashboard, open the **SQL Editor** and run these files from `supabase/migrations/`, in order:

1. `20261222000000_create_notes.sql` creates the `notes` table, its Row Level Security policies and its access grants.
2. `20261222000100_notes_tags_trash_images.sql` adds tags, trash, and the `note-images` storage bucket.
3. `20261222000200_weather_cache.sql` (optional) creates the two weather cache tables. They are locked down: browsers and signed-in users cannot read or write them.
4. `20261224000000_note_size_limits.sql` adds database limits on note and tag size, so they hold even if someone bypasses the app.
5. `20261230000000_note_images_owner_select.sql` lets a user see their own images, which is what makes "Delete forever" actually remove a note's images.

All are safe to run again.

### 4. Configure sign-in emails

In the Supabase dashboard, go to **Authentication → URL Configuration → Redirect URLs** and add:

```
http://localhost:3000/auth/callback
```

Add your live site's `/auth/callback` address here too once you deploy. This lets the confirmation and password-reset emails sign people in.

For quick local testing you can also turn off **Confirm email** under Authentication → Providers → Email.

### 5. Optional: turn on GitHub sign-in

The "Continue with GitHub" button needs the GitHub provider enabled in Supabase:

1. On GitHub, go to **Settings → Developer settings → OAuth Apps → New OAuth App**. Set the **Authorization callback URL** to your Supabase project's callback address, shown on the GitHub provider page in Supabase (it looks like `https://your-project-ref.supabase.co/auth/v1/callback`).
2. Copy the app's **Client ID** and a new **Client Secret**.
3. In Supabase, go to **Authentication → Providers → GitHub**, switch it on and paste in the Client ID and Client Secret.
4. Make sure your app's `/auth/callback` address is in Supabase's Redirect URLs (step 4 above).

The client secret lives only in Supabase and GitHub. It never goes in this app's code or `.env.local`.

If you skip this step, the GitHub button will show an error and email sign-in still works.

### 6. Run it

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). If that port is taken, Next.js picks another one and prints it. Use that port in the redirect URL above.

## Deploying

These steps use [Vercel](https://vercel.com), which suits Next.js and builds straight from GitHub. Any host that runs Node works too (see the end of this section).

You need free accounts at Vercel, Supabase and [Upstash](https://upstash.com). Do these in order.

### 1. Prepare Supabase

- Run **all** the migrations in [step 3](#3-set-up-the-database) on the Supabase project the live app will use, including `20261224000000_note_size_limits.sql` and `20261230000000_note_images_owner_select.sql`.
- Leave **Confirm email** switched **on** (Authentication → Providers → Email) so people have to prove they own their address.

### 2. Create the rate-limit database

In the Upstash console choose **Create Database** (Redis; the free tier is plenty) and pick a region near your Vercel region. Open its **REST API** section and copy the **REST URL** and **REST token**.

This is optional but strongly recommended. Without it, rate limiting falls back to per-instance memory, which does little on serverless hosting.

### 3. Import the project into Vercel

1. In Vercel choose **Add New → Project** and import this repository. The framework is detected as Next.js.
2. **Choose the project name now.** Your address will be `https://<project-name>.vercel.app`, and you need it for `SITE_URL`.
3. Before the first deploy, add these **Environment Variables**:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same page (the `sb_publishable_` key) |
| `SUPABASE_SECRET_KEY` | Same page, **secret** key. Mark it **Sensitive** |
| `WEATHER_API_KEY` | Your weatherapi.com key. Mark it **Sensitive** (optional: without it the widget says "Weather unavailable") |
| `UPSTASH_REDIS_REST_URL` | Step 2 |
| `UPSTASH_REDIS_REST_TOKEN` | Step 2. Mark it **Sensitive** |
| `SITE_URL` | `https://<project-name>.vercel.app` (no trailing slash, no path) |
| `TRUSTED_PROXY_HOPS` | Optional, default `1`. See below |
| `SUPPORT_EMAIL` | Optional. A public address shown on `/contact`. Without it the page points to GitHub issues |

Never paste these values into a chat, an issue or a commit. The two `NEXT_PUBLIC_` values are public by design; the others are not, and must never get a `NEXT_PUBLIC_` prefix.

4. Click **Deploy**.

### 4. Tell Supabase about the live address

In Supabase go to **Authentication → URL Configuration** and:

- set **Site URL** to `https://<project-name>.vercel.app`;
- add `https://<project-name>.vercel.app/auth/callback` to **Redirect URLs** (keep the localhost one for development).

Use exact addresses, not wildcards. GitHub sign-in needs no change on GitHub's side, because it returns through Supabase's own callback.

If you add a custom domain later, add it to `SITE_URL` and to the Redirect URLs, then redeploy.

### 5. Check it works

1. Open the site and sign up with a real email, then confirm it from the email you receive.
2. Add a note, refresh, and check it is still there.
3. Open the browser console on `/notes` and confirm there are no "violates the Content Security Policy" errors.
4. Check the response headers (browser dev tools → Network → the page request). You should see `Strict-Transport-Security`, `Content-Security-Policy` and `X-Frame-Options`.
5. Click **Continue with GitHub** (if you turned it on) and confirm you end up signed in on `/notes`.
6. Work through the **Before going live** checklist in [SECURITY.md](SECURITY.md).

### If something goes wrong

These are the problems people hit on a first deploy:

| What you see | Cause and fix |
| --- | --- |
| "Sign-in isn't configured correctly" on sign-up, log-in, GitHub or password reset | `SITE_URL` is missing or not a valid address. Set it in Vercel for **Production** as `https://<project-name>.vercel.app` (with `https://`, no quotes, no trailing slash), then **redeploy**. Vercel only applies variable changes to new deployments. The runtime logs say either "SITE_URL is not set" or "SITE_URL is not a valid URL". |
| GitHub or an email link sends you to `localhost` | Supabase's **Site URL** is still the local one. In Supabase → Authentication → URL Configuration, set **Site URL** to your live address and add `https://<project-name>.vercel.app/auth/callback` to **Redirect URLs**. No redeploy needed. |
| A variable saved in Vercel but the app acts as if it is missing | The variable isn't ticked for **Production**, or the live build is older than the change. Check the environments next to it and redeploy. |
| Sign-in works but rate limits seem weak | `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` aren't set, so limits fall back to per-instance memory. |


### About `TRUSTED_PROXY_HOPS`

The app reads the visitor's IP from the `x-forwarded-for` header, counting from the right so a visitor can't fake it. `TRUSTED_PROXY_HOPS` is how many proxies *you* run in front of the app. On Vercel the default of `1` should be right, but confirm what your host sends. A wrong value makes the rate limits either useless or shared by everyone.

### Other hosts

Anything that runs Node 20+ works:

```bash
npm ci
npm run build
npm start
```

Set the same environment variables, serve the app over **HTTPS** (put it behind a reverse proxy or your host's TLS; the security headers and secure cookies assume it), and set `TRUSTED_PROXY_HOPS` to match your proxy chain. The app does not need a database of its own: all data lives in Supabase.

### When something breaks

- **App logs:** Vercel → your project → **Logs** (or `npx vercel logs --deployment <url>`). The app logs only error codes, never request bodies, emails or note text, so a log line names the failing area, for example `SITE_URL is not set`.
- **Database and sign-in logs:** Supabase dashboard → **Logs** (Auth, API and Postgres each have their own view). Auth problems usually show up there first.
- **Roll back a bad deploy:** Vercel → **Deployments**, open the last good one, then **⋯ → Promote to Production** (or run `npx vercel rollback`). It takes seconds. Rolling back does **not** undo a database migration, because migrations only move forward; write a new migration to change the schema back.
- **Monitoring:** there is no error-monitoring service installed. [Sentry](https://sentry.io) is a good optional addition; if you add it, turn off sending request bodies and personal data so notes never leave the app.
- **Secrets leaked or lost:** follow the rotation playbook in [SECURITY.md](SECURITY.md#incident-response).

### Updating

Pushing to `main` redeploys automatically on Vercel. New migrations in `supabase/migrations/` are **not** applied automatically: run them in the Supabase SQL Editor before (or right after) deploying code that needs them.

## Scripts

| Command         | What it does                      |
| --------------- | --------------------------------- |
| `npm run dev`   | Start the development server      |
| `npm run build` | Create a production build         |
| `npm start`     | Run the production build          |
| `npm run lint`  | Check the code with ESLint        |

## Project structure

```
app/
  login/ signup/ forgot-password/ reset-password/   Auth pages and server actions
  login/github-button.tsx                           "Continue with GitHub" button
  auth/callback/                                    Email-link landing route
  notes/                                            The notes screen
    notes-app.tsx                                   List, search, tags, trash, autosave
    rich-text-editor.tsx                            Tiptap editor and toolbar
    note-utils.ts                                   Types and helpers
  theme-toggle.tsx                                  Light / dark / system switch
lib/supabase/                                       Browser, server and proxy clients
lib/weather.ts                                      WeatherAPI.com call + Supabase cache (1 hour)
lib/supabase/admin.ts                               Server-only client using the secret key
proxy.ts                                            Refreshes the session, protects /notes
supabase/migrations/                                Database setup SQL
```

## How notes are stored

Each note is one row in the `notes` table: title, rich-text body (saved as HTML), pinned flag, tags, a `deleted_at` time for trash, and timestamps. Row Level Security means a signed-in user can only read and change their own rows. Images are uploaded to a public Supabase Storage bucket, each under a folder named after the user, with random file names.

## Notes for contributors

This project uses a recent Next.js with changes from older versions (for example, middleware is now called Proxy). Read the matching guide in `node_modules/next/dist/docs/` before changing framework-level code. `CLAUDE.md` and `AGENTS.md` describe the conventions used here.

## Not built yet

Folders, sharing notes by link, realtime sync across devices, and AI features.

## License

[MIT](LICENSE).
