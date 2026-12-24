# Security

What this app protects, what protects it, what has and hasn't been checked, and what was
knowingly left for later. Written to be accurate rather than reassuring: where something was
not tested, it says so.

- **Last reviewed:** 2026-12-24 (changes since commit `0939d50`, not yet committed when written)
- **Method:** manual code review, git-history secret scan, `npm audit`, live attack tests against
  the database and storage, local production build for headers. **Not** a penetration test.
- **Deployment:** none yet. The app has only run on `localhost`. Everything marked "deploy" below
  is untested in a real environment.

## Reporting a vulnerability

Please report privately, not in a public issue: open the repository's **Security** tab and choose
**Report a vulnerability**, with what you found, how to reproduce it, and the impact. Allow a
reasonable time for a fix before sharing details. This is a personal project: no bounty, no SLA.

> **Not yet working:** private vulnerability reporting must first be switched on in the GitHub
> repo under **Settings → Code security**. Until then the link above does nothing.

## Posture

**What is at stake.** Each user's private notes (rich text, tags, images), their email address and
password hash (held by Supabase Auth), and a GitHub identity if they sign in that way. Nothing
financial. Notes are not end-to-end encrypted: Supabase (and anyone with the project's secret key
or dashboard access) can read them.

**Architecture that matters for security.**
- Next.js 16 server, Supabase for auth, Postgres, and file storage. The browser talks to Supabase
  directly with a public "publishable" key, so **Row Level Security (RLS) in the database is the
  real access control**; the app's own checks are a second layer.
- A server-only secret key exists for exactly one job (the weather cache).
- No user-to-user features: no sharing, no public notes. That is why cross-user isolation is the
  main property to defend, and why adding sharing means re-auditing.

**Overall.** For a local, single-owner project the posture is good: no known vulnerable
dependencies, no secrets in git, tested database isolation, validated inputs, rate limits, and
security headers. It is **not ready to launch publicly** until the deploy items under
[Before going live](#before-going-live) are done.

**Result of this review.** No critical or high findings. Findings fixed in code are listed under
Controls; the rest are under [Deferred](#deferred-on-purpose-or-not-yet-done).

## Controls

### Authentication and sessions
- Supabase Auth: email/password (with email confirmation expected) and GitHub OAuth, PKCE flow.
- `/notes` and `/reset-password` redirect signed-out visitors to `/login` in `proxy.ts`, and the
  notes page calls `supabase.auth.getUser()` again. The user id is never taken from the client.
- **No account probing:** a failed log-in says "Invalid email or password."; signing up with an
  existing email gets the same reply as a new sign-up; password reset always answers identically.
  "Confirm your email first" appears only after the correct password.
- **Emailed and OAuth links** use the `SITE_URL` environment variable, not request headers, so a
  forged `Host`/`Origin` can't make us email a link to an attacker's site. Production **refuses**
  to build links if `SITE_URL` is unset. Supabase's own Redirect URL allowlist is a second guard.
- **`/auth/callback`:** `next` is an allowlist (`/notes`, `/reset-password`), so `//evil.com`,
  `/\evil.com`, full URLs and encoded variants all fall back to `/notes`. `code` must be 1 to 512
  URL-safe characters.
- Passwords: 8 to 72 bytes enforced on the server (72 is bcrypt's limit); Supabase applies its own
  rules on top.

### Database and storage (the part that matters most)
- **RLS is on for `notes`**, with separate select/insert/update/delete policies keyed to
  `auth.uid()`; the update policy has `with check`, so a user can't hand a note to someone else.
  Signed-out visitors get no table privileges.
- **Storage bucket `note-images`:** PNG/JPEG/GIF/WebP only, 5 MB max, uploads and deletes only
  inside `<own user id>/`, random UUID file names, no list policy.
- **Weather cache tables** are locked down: RLS on with no policies, privileges revoked from
  `anon` and `authenticated`. Only the server-side secret key can touch them. Visitor IPs are stored
  only as an HMAC hash, and rows unused for 24 hours are dropped.
- **The secret key** (`SUPABASE_SECRET_KEY`) is read only in `lib/supabase/admin.ts` (`server-only`:
  the build fails if a client component imports it) and `lib/weather.ts`. It has no `NEXT_PUBLIC_`
  prefix and was verified absent from the browser bundle and page HTML.
- **Size limits in the database** (migration `20261224000000_note_size_limits.sql`: body at most
  500,000 characters, tags at most 30 characters each; titles at most 255 and 20 tags per note
  already existed). They hold even against clients that skip the app.

**Isolation test (2026-12-24), run against the real Supabase project.** Two throwaway users were
created and deleted afterwards. As user B, with B's own login: listing, fetching by id, filtering
by `user_id`, title search and counts showed only B's data; updating, deleting, inserting-as,
re-assigning and upserting over A's notes all failed or changed 0 rows, both through the Supabase
client and raw REST calls (including a match-everything `DELETE`, which removed only B's own note);
the weather tables and the admin users endpoint returned 403; B could upload only into B's own
folder (a `../` traversal, an HTML file and a file over 5 MB were all rejected), could not delete A's
image and could not list A's folder. **28 of 31 checks passed.** The 3 that failed were the
test's own read-backs using the secret-key client (it appears to lack read access to `notes`, which
this project never granted; the error was not printed, so that cause is an assumption). So "A's data
was untouched afterwards" rests on the 0-rows-affected responses, not on a direct read.

### Input validation
Server-side checks use Zod schemas in `lib/validation.ts`. The client is never trusted: a Server
Action is a public endpoint, so `maxLength` and `required` only help honest users.

| Input | Server check |
|---|---|
| Log-in, sign-up, reset email and password | Zod: trimmed valid email (max 254); passwords as above |
| Note save (`saveNote`, `app/notes/actions.ts`) | UUID id, title max 255, body max 500,000, boolean `pinned`, at most 20 tags of 1 to 30 characters (lower-cased, de-duplicated), ISO date or null; unknown fields dropped. Then database constraints and RLS |
| Note delete | UUID, then RLS |
| `?code`, `?next` on `/auth/callback` | Zod, as above |
| `?error` on `/login` | Zod enum (`oauth`, `link`); anything else ignored, and it only selects a fixed message |
| `x-forwarded-for` (weather) | `net.isIP`, public ranges only, read from the right (`TRUSTED_PROXY_HOPS`) |
| Image upload | Client: Zod type and size, plus a file-signature check. Server: the bucket's type, size and folder rules |
| Search box, tag filter | Not sent anywhere: filtering happens in the browser |

Limits of this: the note **body** is checked only for length (it is HTML; see XSS below); notes are
created with an empty insert straight from the browser, so there is no input to validate there.

### XSS and content
- Note HTML is rendered only through Tiptap, which re-parses it against a schema (unknown tags and
  attributes are dropped). No `dangerouslySetInnerHTML` is used on user content. The single use,
  in `app/layout.tsx`, injects a fixed theme-switching string.
- Tiptap's link extension rejects `javascript:` URLs; `data:` images are disabled.
- There is no HTML sanitiser (DOMPurify). It isn't needed while the above holds, **but** if note
  HTML is ever rendered anywhere else (sharing, email, server-rendered preview), add one first.

### Headers
Sent on every response (`next.config.ts`), checked on a local production build:
- `Content-Security-Policy`: `default-src 'self'`; scripts, styles, images and connections limited to
  this site, the Supabase project and `cdn.weatherapi.com`; `object-src 'none'`, `base-uri 'self'`,
  `frame-ancestors 'none'`. Tested: an injected external script, fetch, image, iframe and `<base>`
  were all blocked, and the log-in form worked with no violations.
- `Strict-Transport-Security: max-age=31536000` (production builds only), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a
  `Permissions-Policy` turning off camera, microphone, geolocation, payment and USB.

**Honest limits.** The CSP allows `'unsafe-inline'` scripts and styles. Next.js's own bootstrap
scripts and the theme script are inline, and the nonce approach would force every page to render
dynamically and doesn't work with Partial Prerendering (Cache Components), which this app uses. So
it blocks outside scripts and exfiltration to other hosts, but **would not stop an injected inline
script**; that is covered by the XSS controls above, not by the CSP. `form-action` is left out on
purpose: Chrome applies it to redirects and it would break the GitHub sign-in redirect chain.

### Rate limiting
`lib/rate-limit.ts`, sliding windows, called from the server actions and the weather lookup (never
from `proxy.ts`, so static assets are unlimited):

| Action | Limit |
|---|---|
| Log in | 10 per 5 min per IP and 5 per 5 min per email |
| Sign up | 5 per hour per IP and 3 per hour per email |
| Password reset | 5 per hour per IP and 3 per hour per email |
| Weather (calls that reach WeatherAPI only; cache hits are free) | 10 per hour per visitor, 300 per hour overall |

IPs and emails are HMAC-hashed before being used as keys. With `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` set, counts are shared across servers; without them it uses per-process
memory, which on a serverless host means each instance counts alone (weak). If Upstash is
unreachable, requests are **allowed** and the error logged, so an outage can't lock everyone out.
Tested: the log-in per-email and per-IP limits, live, in memory. **Not tested:** the Upstash path
(no credentials yet) and the weather limit.

### Logging and error messages
- No log statement prints request bodies, form data, note content, emails, tokens or IPs, and
  there is no request-logging middleware.
- Errors are logged with `logError()` (`lib/log.ts`): a context label plus the error's code, status
  or class name, never a library message (which can name tables, constraints or policies).
- Users never see a Supabase/Postgres message. Known cases map to fixed sentences; everything else
  gets a generic one. `firstError()` passes on only validation messages we wrote, never Zod's
  built-in text, which would describe our schemas.
- Configuration problems (missing `SITE_URL`, missing weather key) are logged server-side only.

### Secrets and dependencies
- **No secrets in git.** All history was searched for the Supabase publishable and secret keys,
  the weather key, the project address and the owner's email: none present. `.env.local` is ignored
  (`.env*`, with `.env.example` allowed, placeholders only), as is `.claude/`. Scanned again before
  every commit.
- `npm audit`: 0 known vulnerabilities. No package runs install scripts, none is deprecated.
  Licences are permissive apart from LGPL image binaries bundled with Next's optional `sharp` and
  MPL-2.0 `lightningcss`. `cn` (an unusual name) was checked: it is published by the shadcn
  maintainer from the shadcn-ui organisation, not a look-alike.
- Updated: `tailwindcss` and `@tailwindcss/turbopack` to 4.3.5 (pinned, must match) and
  `lucide-react` to 1.96. `shadcn` (a CLI) moved to devDependencies. Held back: `typescript` 7 and
  `@types/node` 26 (major migrations; neither ships to users).
- Server Actions use Next.js's built-in same-origin check against cross-site form posts.

## Before going live

Nothing here is done by the code alone.

- [ ] **Run the migration** `supabase/migrations/20261224000000_note_size_limits.sql` in the
      Supabase SQL Editor (it is not confirmed applied; until then only the app, not the database,
      enforces body and tag size).
- [ ] **Set `SITE_URL`** to the real https origin in the host's environment, and keep Supabase's
      Redirect URLs to exact addresses (the local and production `/auth/callback`, no wildcards).
- [ ] **Create an Upstash Redis database** and set both `UPSTASH_REDIS_REST_*` variables in the host.
- [ ] **Set `TRUSTED_PROXY_HOPS`** to the number of proxies you run in front of the app, and check
      what your host puts in `x-forwarded-for`. Getting this wrong makes the IP limits either useless
      or shared by everyone.
- [ ] **Set `WEATHER_API_KEY` and `SUPABASE_SECRET_KEY`** in the host only, and run the weather-cache
      migration there if it is a different Supabase project.
- [ ] **Re-check headers on the real URL** (HSTS only counts over https), and open a signed-in
      `/notes` with the browser console open to confirm there are **no CSP violations**. This page
      has never been checked under the CSP, because testing it needs a signed-in session.
- [ ] **Supabase dashboard review**, none of which this audit could see: email confirmation on,
      leaked-password protection and a stronger minimum length if your plan offers them, auth rate
      limits, the GitHub provider's secret, backups.
- [ ] **GitHub repo settings**: secret scanning, push protection, Dependabot alerts and updates,
      private vulnerability reporting, and branch protection on `main`. All are currently off.
- [ ] **Rotate the weather API key.** It was pasted into a chat session during development. It is not
      in the repo, but a cheap precaution.
- [ ] Re-run `npm audit` and `npm outdated` before release.

## Not verified

Stated plainly so they aren't mistaken for tested:
- The Server Actions `saveNote` / `deleteNote`, image upload, and the new image cleanup were
  type-checked and unit-tested at the schema level, but **not exercised end to end in the browser**
  (no signed-in session was available). The earlier isolation test exercised the database and
  storage rules directly.
- Signed-out access with only the public key (reading, writing and mass-deleting `notes`, the
  weather tables and storage) was **not run**; the signed-out URL redirects were.
- The Upstash code path and the weather rate limit have never run.
- The error mappings for sign-up, password update and note saves have not been triggered live.
- No deployed environment, TLS, or hosting configuration has been examined, and the other app that
  shares this Supabase project (see below) was not reviewed.

## Deferred (on purpose or not yet done)

Ordered roughly by how much they matter.

1. **Shared Supabase project.** This app and an older sibling app appear to share one project. This
   review did not cover the other app's tables or policies, and migration 1 uses
   `create or replace` on a shared `set_updated_at()` function. Safest fix: a separate project.
2. **Rate limits are partial.** GitHub sign-in, note saves and image uploads have none. A signed-in
   user can still save in a tight loop or upload up to the bucket's limits repeatedly.
3. **No per-user storage quota.** Size is capped per file (5 MB) and per note body, but not per user.
4. **Image cleanup is partial.** Permanently deleting a note now removes its uploaded images, but
   images removed from a note that stays, and notes deleted by other means, leave files behind. The
   bucket is public (unguessable UUID names, but anyone with a URL can fetch an image, and a deleted
   note's image stays reachable until cleaned up). A private bucket with signed URLs would fix this.
5. **Image content is not inspected server-side.** The bucket checks the declared type and size;
   the byte-signature check runs only in the browser.
6. **CSP is not strict** (`'unsafe-inline'`, see above). A nonce policy is possible but trades away
   static prerendering. Next.js's experimental Subresource Integrity mode is an alternative worth
   re-evaluating later.
7. **HSTS has no `includeSubDomains` or preload**, in case other subdomains of your domain aren't
   https yet. Add them deliberately once that is true.
8. **Session cookies are readable by JavaScript.** The Supabase browser client needs this; it
   makes any script injection more damaging. Mitigated by the XSS controls, not removed.
9. **Passwords can change without re-entering the old one** for any signed-in session, and there
   is no multi-factor authentication.
10. **Image URLs in notes can point anywhere.** Under the CSP such images won't load, but the URL is
    still stored. Restrict sources properly before any sharing feature.
11. **No audit trail** of sign-ins, password changes or deletions, and no account-deletion flow.
12. **Notes are not encrypted at rest beyond what Supabase provides**, and not end-to-end.
13. **Major dependency upgrades** (`typescript` 7, `@types/node` 26) are postponed.

## Secrets: handling rules

- Real keys live only in `.env.local` (ignored) locally and in the host's environment settings in
  production. Never in code, commits, issues or chat.
- `NEXT_PUBLIC_*` values are visible to every visitor: only the Supabase URL and publishable key
  belong there. `SUPABASE_SECRET_KEY` and `WEATHER_API_KEY` stay server-side and never get that prefix.
- If a key may have leaked, create a new one in the provider's dashboard, update `.env.local` and the
  host, then revoke the old one.
- Re-audit whenever authentication, database policies, uploads or sharing change.
