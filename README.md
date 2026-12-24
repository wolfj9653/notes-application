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
- [Tailwind CSS](https://tailwindcss.com) 4
- [Supabase](https://supabase.com): Postgres, Auth, Row Level Security and Storage (via `@supabase/supabase-js` and `@supabase/ssr`)
- [Tiptap](https://tiptap.dev) 3 for the rich-text editor
- [WeatherAPI.com](https://www.weatherapi.com/) for current weather
- [Turndown](https://github.com/mixmark-io/turndown) for Markdown export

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

Set `SITE_URL` (for example `http://localhost:3001`) to the address the app is served from. It is used in confirmation, password-reset and GitHub sign-in links, and is required in production. Behind a proxy, optionally set `TRUSTED_PROXY_HOPS` (default 1). Also run `supabase/migrations/20261224000000_note_size_limits.sql` in the SQL Editor. Log-in, sign-up, password reset and weather lookups are rate limited: in memory locally, or with Upstash Redis if you set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (recommended in production). See [SECURITY.md](SECURITY.md) for the security notes.

To cache the weather, also add your Supabase **secret key** (Project Settings → API Keys) as `SUPABASE_SECRET_KEY=your-key`. This one is powerful: it bypasses Row Level Security, so keep it server-side only. It is read only by `lib/supabase/admin.ts`, never prefix it with `NEXT_PUBLIC_`, and never commit it. Without it the weather still works, just uncached.

Use the **publishable** key for everything the browser touches. `.env.local` is gitignored.

### 3. Set up the database

In the Supabase dashboard, open the **SQL Editor** and run these files from `supabase/migrations/`, in order:

1. `20261222000000_create_notes.sql` creates the `notes` table, its Row Level Security policies and its access grants.
2. `20261222000100_notes_tags_trash_images.sql` adds tags, trash, and the `note-images` storage bucket.

3. `20261222000200_weather_cache.sql` (optional) creates the two weather cache tables. They are locked down: browsers and signed-in users cannot read or write them.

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
