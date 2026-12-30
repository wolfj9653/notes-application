# Notes App: write-up

**Live:** https://notes-application-theta-lovat.vercel.app · **Code:** https://github.com/wolfj9653/notes-application · Written 2026-12-30

## What it is, and who it is for

Notes App is a single-page note-taking app for people who want a fast, private place to write and find notes from any device: students, developers and anyone who keeps lists and drafts. You sign up with an email or GitHub, write rich-text notes (headings, lists, code, links, images) that autosave, then pin, tag, search, export (Markdown or print) and trash them. A weather widget shows current conditions in the header.

Built with Next.js 16, React 19 and TypeScript, Tailwind and shadcn/ui, and Supabase for sign-in, a Postgres database with row-level security (RLS) and image storage. It is hosted on Vercel, with Upstash Redis for rate limiting. Each person sees only their own notes, and the database enforces that, not just the app. Secrets stay on the server: the weather key and the Supabase secret key are never sent to the browser, and the GitHub sign-in secret lives only in the Supabase dashboard.

## Pre-launch checklist

**Done** means I verified it. **Explained** means it is not finished, and why.

| Area | Item | Status |
|---|---|---|
| Functionality | Sign-up, log-in and GitHub sign-in work in production | **Done** (log-in error paths and the GitHub hand-off checked by me; a full sign-in confirmed by the owner, and a second sign-up with a real email and its confirmation email, owner-reported 2026-12-30) |
| | Image upload and image removal when a note is deleted | **Done** by the owner on the live site after the fix below (owner-reported; Storage held no leftover image afterwards, which I checked) |
| | Create, edit and delete a note end to end | **Done** by the owner on the live site (2026-12-30, console clean after the fix below). I could not run it myself, as it needs a signed-in session. It first exposed a real bug: a failed autosave after a deploy stayed on "Saving…" silently. Fixed and redeployed. |
| | Weather works and fails gracefully | **Done** (an hour of caching, a stale copy if the API is down; the owner confirmed the widget shows on the live site, 2026-12-30); a live API failure was not triggered |
| Data | RLS on every table, per-user policies | **Done** (`notes`, plus two locked-down weather tables) |
| | Two-account isolation | **Done** (re-run 2026-12-30 through the public API of the production database: 27 of 27 checks passed, including signed-out access and A's data read back intact). It also found that owner image deletion did not work (missing owner select policy); fixed with a migration and re-tested the same day |
| | Production database is separate from development | **Explained:** they share one Supabase project; a separate one is the next step |
| | Backups | **Explained:** checked, and the free plan has none; mitigated only by the app's Trash and per-note export, so a paid plan or scheduled dumps is the fix |
| Configuration | Every `.env.example` variable set in production | **Done** (Upstash included) |
| | No `NEXT_PUBLIC_` on a secret | **Done** (also scanned the live JavaScript for the keys: none present) |
| | Supabase and GitHub URLs include production | **Done** for Supabase (Site URL and Redirect URLs); **Explained** for the GitHub app's homepage URL, which I cannot see |
| | Custom domain and SSL | **Explained:** not used by choice; the `vercel.app` address has valid HTTPS |
| Performance and SEO | Lighthouse of at least 90 | **Done** on five public pages (`/login`, `/signup`, `/privacy`, `/terms`, `/contact`): every category 90 or higher and Accessibility 100 on each (see `SECURITY.md`); the signed-in page is not measured |
| | Responsive on a phone | **Done** (375 px wide on the live sign-up page: no sideways scroll, viewport tag present; the owner also checked the signed-in notes page on a phone or narrow window on 2026-12-30, owner-reported, with no measurements taken) |
| | Titles, descriptions, Open Graph tags, sitemap, robots, icons | **Done** and live |
| Security | Audit findings patched and verified | **Done** (see `SECURITY.md`); `npm audit` reports 0 vulnerabilities |
| | Rate limits on log-in, sign-up, reset and weather | **Done:** active in Upstash; the log-in limit was triggered live, the other three share the same code but were not |
| | No secrets in any commit | **Done** (all history scanned) |
| | HSTS and a basic CSP | **Done** and verified on the live site |
| | Size-limit migration applied | **Done** (both database constraints confirmed to exist) |
| | GitHub secret scanning, push protection, Dependabot, private vulnerability reporting | **Done** (enabled and re-read; branch protection left off on purpose for a solo project) |
| | Weather key rotated | **Done** (new key works, old key refused) |
| Observability | Logs reachable; error monitoring | **Done** for Vercel and Supabase logs; **Explained:** no Sentry, optional |
| Communication | Contact route; privacy and terms pages | **Done:** `/contact` (GitHub issues), `/privacy`, `/terms`; they are plain-language and **not lawyer-reviewed** |
| | Rollback | **Done:** Vercel → Promote the previous deployment (database changes are not rolled back) |

The full list, with evidence and the open items, is in [SECURITY.md](SECURITY.md).

## What I would build next

1. **A separate production database,** with real backups, so testing can never touch real notes.
2. **Self-service account deletion and data export,** which today needs the owner.
3. **An end-to-end test suite** for sign-up, note flows and two-account isolation, run on every deploy.
4. **Error monitoring** (such as Sentry) with personal data stripped.
5. **Folders, share-by-link and realtime sync**, then an optional AI summary of long notes.
