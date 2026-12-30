# Security

How the Notes App handles security and privacy: what it protects, what protects it, what was
checked, and what was deliberately left for later. Written to be accurate rather than
reassuring. Where something was **not** tested, it says so.

- **Last reviewed:** 2026-12-24, at commit `d8179a0`
- **Method:** manual code review, git-history secret scan, `npm audit`, live attack tests against
  the database and storage, a local production build for headers. **Not** a penetration test.
- **Deployment:** live on Vercel since 2026-12-24 (<https://notes-application-theta-lovat.vercel.app>).
  Checked from outside on the day it went live: response headers, the http to https redirect, redirects
  for signed-out visitors, the `/auth/callback` hardening and the CSP on the log-in page (see
  [Live check](#live-check-2026-12-24)). The owner then reported, and this review did not observe,
  that GitHub sign-in works and that the console is clean on `/notes` after sign-up. Upstash is not
  set up yet, so rate limits ran per instance at that time; Upstash was added on 2026-12-29.
- **Not legal advice.** The privacy section describes what the software does; it is not a legal
  privacy policy (see [Privacy](#privacy-and-data-deletion)).

## Contents

1. [Reporting a vulnerability](#reporting-a-vulnerability)
2. [Posture and scope](#posture-and-scope)
3. [Authentication](#authentication)
4. [Multi-tenancy isolation](#multi-tenancy-isolation)
5. [Input validation](#input-validation)
6. [Rate limiting](#rate-limiting)
7. [Secret handling](#secret-handling)
8. [Logging](#logging)
9. [Encryption](#encryption)
10. [Privacy and data deletion](#privacy-and-data-deletion)
11. [Incident response](#incident-response)
12. [Other controls](#other-controls-xss-headers-dependencies)
13. [Before going live](#before-going-live)
14. [Live check](#live-check-2026-12-24) and [Not verified](#not-verified)
15. [Deferred](#deferred-on-purpose-or-not-yet-done)

## Reporting a vulnerability

Please report privately, not in a public issue: open the repository's **Security** tab and choose
**Report a vulnerability**. Include what you found, how to reproduce it, and the impact. Allow a
reasonable time for a fix before sharing details. This is a personal project: no bounty, no SLA.
Please do not access other people's data, run load tests, or test against anyone else's deployment.

> Private vulnerability reporting is switched on for the GitHub repo (confirmed 2026-12-30), so the link above works.

## Posture and scope

**What is at stake.** Each user's private notes (rich text, tags, images), their email address, a
password hash (held by Supabase Auth), and a GitHub identity if they sign in that way. Nothing
financial. Notes are **not end-to-end encrypted**: Supabase, and anyone with the project's dashboard
or secret key, can read them.

**Architecture that matters.** A Next.js 16 server plus Supabase (auth, Postgres, file storage). The
browser talks to Supabase directly with a public "publishable" key, so **Row Level Security in the
database is the real access control** and the app's own checks are a second layer. A server-only
secret key exists for one job: the weather cache. There are no user-to-user features (no sharing, no
public notes), so cross-user isolation is the main property to defend, and adding sharing means
re-auditing.

**Overall.** No critical or high findings. For a local, single-owner project the posture is good: no
known vulnerable dependencies, no secrets in git, tested database isolation, validated input, rate
limits and security headers. It is **not ready to launch publicly** until the items in
[Before going live](#before-going-live) are done.

## Authentication

- **Mechanisms:** Supabase Auth with email/password (the owner confirmed on 2026-12-30 that
  **Confirm email** is on in the dashboard) and GitHub OAuth, using the PKCE flow. The GitHub client ID and secret live only in
  the Supabase dashboard, never in this repo.
- **Passwords** are hashed by Supabase (bcrypt); the app never stores or logs them. The server
  requires 10 to 72 bytes on sign-up and reset (72 is bcrypt's limit), and Supabase's own minimum is also set
  to 10 (owner, 2026-12-30), so the two layers agree. Accounts created earlier with an 8 or 9 character
  password still work: log-in accepts any existing password up to a sane length. Leaked-password
  protection was not available or not enabled.
- **Route protection:** `proxy.ts` redirects signed-out visitors away from `/notes` and
  `/reset-password`, and the notes page calls `supabase.auth.getUser()` again. The user id is never
  taken from the client. Signed-in users are redirected away from `/login` and `/signup`.
- **No account probing:** a failed log-in says "Invalid email or password."; signing up with an
  existing email gets the same reply as a new sign-up; password reset always answers identically.
  "Confirm your email first" appears only after the correct password was given.
- **Emailed and OAuth links** use the `SITE_URL` environment variable, never request headers, so a
  forged `Host` or `Origin` can't make the app email a link to an attacker's site. Production
  **refuses** to build links if `SITE_URL` is unset. Supabase's Redirect URL allowlist is a second guard.
- **`/auth/callback`:** `next` is an allowlist (`/notes`, `/reset-password`), so `//evil.com`,
  `/\evil.com`, full URLs and encoded variants all fall back to `/notes`. `code` must be 1 to 512
  URL-safe characters.
- **Session cookies** are managed by `@supabase/ssr`: `SameSite=Lax`, `Path=/`, 400-day max age,
  **not `HttpOnly`** (the browser client must read them). Production builds set the **`Secure`**
  flag (`authCookieOptions` in `lib/supabase/env.ts`, passed to all three Supabase clients); the
  flag could not be confirmed on the live site because the cookie only exists after sign-in. Session lifetime and
  refresh-token rules are Supabase dashboard settings that this review could not see.
- **Not present:** multi-factor authentication, a "sign out everywhere" button, and re-entering the
  old password before changing it.

## Multi-tenancy isolation

Every user is a "tenant" of the same tables, so isolation is enforced **in the database**:

- **`notes` has RLS on**, with separate select, insert, update and delete policies keyed to
  `auth.uid()`. The update policy has `with check`, so a user can't hand a note to someone else.
  `user_id` defaults to `auth.uid()`. The `anon` role has no table privileges.
- **Storage bucket `note-images`:** PNG, JPEG, GIF and WebP only, 5 MB max, uploads and deletes only
  inside `<own user id>/`, random UUID file names, no list policy. The bucket is **public**: anyone
  who has an image's URL can fetch it, so the secrecy of image URLs rests on unguessable names.
- **Weather cache tables** (`weather_cache`, `weather_ip_cache`) have RLS on with **no policies** and
  privileges revoked from `anon` and `authenticated`; only the server-side secret key can touch them.
- **The secret key bypasses RLS**, so it is confined to `lib/supabase/admin.ts` (`server-only`: the
  build fails if a client component imports it) and `lib/weather.ts`, and is never used to act on
  behalf of a user.
- **The app adds a second layer:** note saves and deletes go through Server Actions that call
  `getUser()` first, and the table's own constraints (title length, tag count, and the pending size
  limits) apply even to clients that skip the app.

**Isolation test (2026-12-24), run against the real Supabase project.** Two throwaway users were
created and then deleted. As user B, using B's own login: listing, fetching by id, filtering by
`user_id`, title search and counts showed only B's data. Updating, deleting, inserting-as,
re-assigning and upserting over A's notes all failed or changed 0 rows, both through the Supabase
client and through raw REST calls, including a match-everything `DELETE`, which removed only B's own
note. The weather tables and the admin users endpoint returned 403. B could upload only into B's own
folder (a `../` traversal, an HTML file and a file over 5 MB were all rejected), could not delete A's
image, and could not list A's folder. **28 of 31 checks passed.** The 3 that failed were the test's
own read-backs using the secret-key client, which appears to lack read access to `notes` (the error
was not printed, so that cause is an assumption). So "A's data was untouched afterwards" rests on the
0-rows-affected responses, not on a direct read.

**Isolation test, second run (2026-12-30), through the public REST API of the same Supabase project that
production uses.** Two new throwaway users, created with the admin API and deleted afterwards. **27 of 27
checks passed**, and this time A's data was read back with A's own login: after every attack A still
had exactly its two untouched notes.
- *As user B:* listing returned only B's note. Reading A's note by id or by `user_id` returned nothing.
  Updating or deleting A's note changed 0 rows. Inserting a note owned by A, or moving B's own note into
  A's account, was refused (403). B's insert with no user id was owned by B. The admin users API was
  refused (403).
- *Storage:* B could not upload into A's folder, could not delete A's image, could not list A's folder,
  and an HTML upload was refused. A and B could each upload into their own folder.
- *Signed out (public key only):* reading, inserting, updating and deleting notes were all refused (401,
  and A's notes were unchanged). `weather_cache` and `weather_ip_cache` were refused for signed-out
  visitors (401) and for a signed-in user (403), and a signed-out write was refused. Every operation
  targeted one specific test note; nothing was a bulk delete.
- *Not covered:* this exercised the database and storage rules, not the app's own pages, and the two users
  were created with the admin key rather than the sign-up form.
- *Finding, now fixed:* the test's attempt to delete its own uploaded images **did not remove them**: the
  API answered "success" with an empty list. Cause: the bucket had an owner-delete policy but no owner
  `select` policy, and a row you cannot see cannot be deleted. The app's "delete forever" image cleanup
  used the same call, so it was leaving images behind. Fixed by migration
  `20261230000000_note_images_owner_select.sql` (owner can see their own folder only), applied by the
  owner in the SQL Editor. Re-test the same day: the app's bulk delete and the single delete both removed
  the file, and the full isolation test again passed 27 of 27 (B still could not list A's folder or delete
  A's image). Two leftover test files and one leftover test user from my own failed script runs were
  deleted by hand with the admin key; Storage and Auth then held only the real account.
  Image URLs are also public by design: anyone holding a URL can view the image.

## Input validation

Server-side checks use Zod schemas in `lib/validation.ts`. **The client is never trusted:** a Server
Action is a public endpoint, so `maxLength` and `required` only help honest users.

| Input | Client check | Server check |
|---|---|---|
| Log-in, sign-up, reset email and password | `type=email`, `required`, `minLength` | Zod: trimmed valid email (max 254); passwords as above |
| Note save (`saveNote`, `app/notes/actions.ts`) | title `maxLength`, tags normalised and capped | UUID id, title max 255, body max 500,000, boolean `pinned`, at most 20 tags of 1 to 30 characters (lower-cased, de-duplicated), ISO date or null; unknown fields dropped. Then database constraints and RLS |
| Note delete (`deleteNote`) | none | Zod UUID, then RLS |
| `?code`, `?next` on `/auth/callback` | n/a | Zod: URL-safe code; `next` allowlist |
| `?error` on `/login` | n/a | Zod enum (`oauth`, `link`); anything else is ignored, and it only picks a fixed message |
| `x-forwarded-for` (weather, rate limits) | n/a | `net.isIP`, public ranges only, read from the right (`TRUSTED_PROXY_HOPS`) |
| Image upload | Zod type and size, plus a file-signature check | The bucket's type, size and folder rules (no Zod: the browser uploads straight to Storage) |
| Search box, tag filter | none | Not sent anywhere: filtering happens in the browser |

**Limits of this.** The note **body** is checked only for length (it is HTML; see
[XSS](#other-controls-xss-headers-dependencies)). Creating a note is an empty insert straight from
the browser, so there is no input to validate. Calls made directly to Supabase with a user's own token
skip Zod and are limited only by the database constraints and RLS.

## Rate limiting

`lib/rate-limit.ts`, sliding windows, called from the server actions and the weather lookup (never
from `proxy.ts`, so static assets are unlimited):

| Action | Limit |
|---|---|
| Log in | 10 per 5 min per IP and 5 per 5 min per email |
| Sign up | 5 per hour per IP and 3 per hour per email |
| Password reset | 5 per hour per IP and 3 per hour per email |
| Weather (only calls that reach WeatherAPI; cache hits are free) | 10 per hour per visitor, 300 per hour overall |

IPs and emails are HMAC-hashed before being used as keys. With `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` set, counts are shared across servers; without them it uses per-process
memory, which on a serverless host means each instance counts alone (weak). If Upstash is
unreachable, requests are **allowed** and the error logged, so an outage can't lock everyone out.
Supabase also applies its own auth rate limits (not reviewed).

Tested: the log-in per-email and per-IP limits, live, in memory. **Not tested:** the Upstash path
(no credentials yet) and the weather limit. **Not limited:** GitHub sign-in, note saves, image uploads.

## Secret handling

| Secret | Where it lives | Used by |
|---|---|---|
| `SUPABASE_SECRET_KEY` (bypasses RLS) | `.env.local`, host environment | `lib/supabase/admin.ts`, `lib/weather.ts` only |
| `WEATHER_API_KEY` | `.env.local`, host environment | `lib/weather.ts` only |
| `UPSTASH_REDIS_REST_TOKEN` | host environment (not created yet) | `lib/rate-limit.ts` only |
| Supabase URL and publishable key | `NEXT_PUBLIC_*`, public by design | browser and server; safe because RLS protects data |
| GitHub OAuth client secret | Supabase dashboard only | Supabase |

- **No secrets in git.** All history was searched for the Supabase publishable and secret keys, the
  weather key, the project address and the owner's email: none present. `.env.local` is ignored
  (`.env*`, with `.env.example` allowed, placeholders only), as is `.claude/`. Every commit is scanned
  again before pushing, because the repository is public.
- The secret key was verified absent from the browser bundle and page HTML. `NEXT_PUBLIC_` is never
  used on a secret.
- **Known exposure:** the weather API key was pasted into a chat session during development. It is
  not in the repo, but rotating it is a cheap precaution (on the to-do list).
- Rules: real keys only in `.env.local` locally and the host's environment settings in production;
  never in code, commits, issues or chat. To rotate, see [Incident response](#incident-response).

## Logging

- No log statement prints request bodies, form data, note content, emails, passwords, tokens or IP
  addresses, and there is no request-logging middleware.
- Errors are logged with `logError()` (`lib/log.ts`): a context label plus the error's code, status
  or class name, **never** a library message (which can name tables, constraints or policies).
- Users never see a Supabase or Postgres message. Known cases map to fixed sentences; everything else
  gets a generic one. `firstError()` passes on only validation messages written for this app, never
  Zod's built-in text, which would describe the schemas.
- Configuration problems (missing `SITE_URL`, missing weather key) are logged server-side only.
- **Outside the app's control:** the hosting platform's own request logs (these normally include IP
  addresses and URLs) and Supabase's logs. Retention there depends on the providers and plans chosen.
- There is **no audit trail** of sign-ins, password changes or deletions in the app (see Deferred).

## Encryption

**In transit**
- Browser to app: HTTPS is provided by the host (none chosen yet). Production builds send
  `Strict-Transport-Security: max-age=31536000`, which browsers honour only over https. Not
  verifiable until deployed.
- App and browser to Supabase: `https://` and `wss://` (the Supabase URL is https; the CSP's
  `connect-src` allows only that origin).
- Outbound calls from the server: `https://api.weatherapi.com`, `https://api.ipify.org` (local
  development only) and Upstash's HTTPS REST endpoint.
- Cookies: `Secure` in production builds (see Authentication).

**At rest**
- Database and file storage encryption at rest is **provided by Supabase** and its infrastructure
  provider, per Supabase's own documentation. This project did not configure it and has not verified it.
- Passwords are stored only as hashes. Visitor IPs are stored only as HMAC-SHA-256 hashes
  (`weather_ip_cache`, rows deleted after 24 hours) and are hashed again in rate-limit keys.
- **Not encrypted by the app:** note titles, bodies, tags and images are stored as plain text and
  plain files, readable by anyone with database or dashboard access. There is no end-to-end or
  client-side encryption, and no field-level encryption.
- **There are no backups.** The owner confirmed on 2026-12-30 that the free plan does not include them, so
  the database exists in one place. The only recovery paths are the app's Trash (soft delete, never emptied
  automatically) and notes users have exported themselves. Upgrading to a paid plan, or taking scheduled
  dumps, would change this.

## Privacy and data deletion

This describes what the software does today. **It is not a legal privacy policy.** Before inviting
other people to use a deployed copy (especially in the EU, UK or California), publish a real one that
names who runs the service, a contact address, and the lawful basis and retention periods.

**What is collected, where, and why**

| Data | Where it is stored | Purpose | Retention |
|---|---|---|---|
| Email, password hash, GitHub id and profile details if used | Supabase Auth | Sign-in | Until the account is deleted |
| Notes (title, body, tags, pinned, timestamps) | Supabase Postgres | The product | Until permanently deleted (trash is **never** emptied automatically) |
| Uploaded images | Supabase Storage, `note-images/<user id>/` | Images in notes | Until the note is permanently deleted, or manually removed |
| Session cookies | The user's browser | Staying signed in | Up to 400 days or until sign-out |
| Theme choice | Browser `localStorage` | Light or dark mode | Until cleared |
| Approximate location, derived from the visitor's IP | Hashed IP and city row in Supabase | Weather widget cache | IP rows deleted after 24 hours (cleanup runs when new rows are written); city rows are not personal |
| Hashed IPs and emails as rate-limit keys | Process memory or Upstash | Abuse prevention | Expire with the rate-limit window (at most one hour) |
| Server logs | The host (error codes only from the app) | Debugging | Set by the host |

**Shared with third parties:** Supabase (processor for all account and note data); **WeatherAPI.com
receives the visitor's full IP address** to find their location; GitHub (if used to sign in);
Upstash (only hashed keys); the hosting provider (all traffic). On localhost only, ipify is asked
for this machine's own public IP. There are no analytics, advertising or tracking scripts, and no
third-party scripts are allowed by the CSP.

**Deleting data today**
1. **A single note.** Move it to Trash, then "Delete forever". The row is removed, and the new code
   also deletes its uploaded images. That cleanup is type-checked but **not yet exercised in a
   browser**, and images removed while editing a note that stays are left behind.
2. **A whole account.** There is **no self-service account deletion**. The service owner does it:
   in the Supabase dashboard, delete the user under Authentication, which cascades to their notes
   (`on delete cascade`). Then delete the folder `note-images/<user id>/` in Storage by hand,
   because storage files are **not** removed by that cascade. There are currently no backups, so deleted
   data is not kept elsewhere; if backups are enabled later, deleted data would persist in them until they
   roll over.
3. **Weather and rate-limit data** need no action: they are hashed, not tied to an account, and expire.
4. **Export:** users can download any note as Markdown or print it.

Building a self-service "delete my account" flow is deferred, partly because it needs the secret key
(see Deferred), which the project rules currently forbid using on behalf of a user.

## Incident response

Minimal, because this is a small project, but written down so nobody improvises under stress.

**What counts as an incident:** a suspected leaked key, someone reading or changing another user's
data, a vulnerability report that is exploitable, unexplained auth or database activity, or the
Supabase project or GitHub account being compromised.

**First hour**
1. **Contain.** If a secret may be exposed, rotate it now (table below). If data is being exposed,
   take the app offline at the host, or disable sign-ups and sign-ins in the Supabase dashboard.
2. **Cut off sessions** if accounts may be compromised: rotating the Supabase JWT signing key
   invalidates existing sessions (check the dashboard's current wording and effects first), and
   affected users can be deleted or have passwords reset.
3. **Preserve evidence** before cleaning up: host and Supabase logs, the git history, screenshots.
   Do not delete anything you may later need to explain.

**Rotation playbook**

| Secret | Rotate at | Then |
|---|---|---|
| `SUPABASE_SECRET_KEY` | Supabase dashboard → API keys: create a new key, revoke the old one | Update `.env.local` and the host; redeploy |
| Supabase publishable key | Same page | Update `NEXT_PUBLIC_*` and redeploy (it is public, but rotate if tied to abuse) |
| `WEATHER_API_KEY` | weatherapi.com account | Update `.env.local` and the host |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash console | Update the host |
| GitHub OAuth client secret | GitHub developer settings, then the Supabase GitHub provider | Update in Supabase |
| A key committed to git | Rotate first (history is public and copied quickly), then remove it from history if desired | Treat it as compromised permanently |

**Then:** find the cause (what, when, how many users), fix and re-test it (add a test where one is
missing), and tell affected users plainly what happened and what to do. If personal data of people in
the EU or UK was exposed, a regulator may need to be told **within 72 hours**; other jurisdictions have
their own rules. Finally, write a short post-mortem (timeline, cause, fix, what changes) and update
this file.

**Contact:** the repository owner, through GitHub's private vulnerability reporting (enabled). A
monitored email address for security reports should be added before launch.

## Other controls: XSS, headers, dependencies

**XSS and content**
- Note HTML is rendered only through Tiptap, which re-parses it against a schema (unknown tags and
  attributes are dropped). No `dangerouslySetInnerHTML` is used on user content; the single use, in
  `app/layout.tsx`, injects a fixed theme-switching string. Tiptap's link extension rejects
  `javascript:` URLs, and `data:` images are disabled.
- There is no HTML sanitiser (DOMPurify). It isn't needed while the above holds, **but** if note HTML
  is ever rendered anywhere else (sharing, email, a server-rendered preview), add one first.
- Markdown export turns HTML into text and downloads it as a file; it is never rendered in the page.

**Headers** (`next.config.ts`; checked on a local production build)
- `Content-Security-Policy`: `default-src 'self'`; scripts, styles, images and connections limited to
  this site, the Supabase project and `cdn.weatherapi.com`; `object-src 'none'`, `base-uri 'self'`,
  `frame-ancestors 'none'`. Tested: an injected external script, fetch, image, iframe and `<base>`
  were blocked, and the log-in form worked with no violations.
- `Strict-Transport-Security` (production builds only), `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a
  `Permissions-Policy` turning off camera, microphone, geolocation, payment and USB.
- **Limit:** the CSP allows `'unsafe-inline'` scripts and styles. Next.js's bootstrap scripts and the
  theme script are inline, and a nonce policy would force every page to render dynamically and doesn't
  work with Partial Prerendering (Cache Components). So it blocks outside scripts and exfiltration to
  other hosts but **would not stop an injected inline script**; the XSS controls above cover that.
  `form-action` is omitted on purpose: Chrome applies it to redirects, which would break the GitHub
  sign-in chain.

**Dependencies**
- `npm audit`: 0 known vulnerabilities (re-checked 2026-12-30). No package runs install scripts and none is deprecated.
  Licences are permissive apart from LGPL image binaries bundled with Next's optional `sharp` and
  MPL-2.0 `lightningcss`. `cn` (an unusual name) was checked: it is published by the shadcn
  maintainer from the shadcn-ui organisation, not a look-alike.
- Updated: `tailwindcss` and `@tailwindcss/turbopack` to 4.3.5 (pinned, must match) and
  `lucide-react` to 1.96. `shadcn` (a CLI) moved to devDependencies. Held back: `typescript` 7 and
  `@types/node` 26 (major migrations; neither ships to users).
- Server Actions use Next.js's built-in same-origin check against cross-site form posts.

## Before going live

Nothing here is done by the code alone.

- [x] **Size-limit migration** `supabase/migrations/20261224000000_note_size_limits.sql` is applied: the owner
      ran a catalog query on 2026-12-30 and both constraints (`notes_body_length_check`,
      `notes_tags_length_check`) exist, so the database now enforces body and tag size, not only the app.
      The constraints were added `not valid`, so they apply to new and edited notes; rows that already
      existed were not re-checked.
- [x] **Set `SITE_URL`** to the real https origin in the host's environment, and keep Supabase's
      Redirect URLs to exact addresses (local and production `/auth/callback`, no wildcards).
      Done 2026-12-24. See "First-deploy findings" for what went wrong first.
- [x] **Upstash Redis** created and both `UPSTASH_REDIS_REST_*` variables set in Vercel Production on
      2026-12-29. Verified: after five wrong log-ins for a made-up email the sixth was refused, and the
      database then held two keys, both hashed (`...login:id:<hash>` and `...login:ip:<hash>`), no raw email or IP.
      The REST token was pasted into a chat session, so it was **reset in Upstash and replaced in Vercel on
      2026-12-29**; the old token is refused (401) and the new one works in production (new hashed keys appeared
      after test log-ins).
- [ ] **`TRUSTED_PROXY_HOPS`** is set to 1 in Vercel, but what Vercel puts in `x-forwarded-for` has
      **not** been checked. Verify it before trusting the IP limits.
- [x] **`WEATHER_API_KEY` and `SUPABASE_SECRET_KEY`** are set in Vercel (the weather key for Production and Preview,
      the secret key for Production only, as a sensitive variable). Whether the weather-cache migration has been run on this project is not confirmed.
- [x] **Confirm the `Secure` flag on auth cookies** in the browser on the deployed https URL (the code sets it in production builds). Done 2026-12-30: the owner checked DevTools → Application → Cookies on the live site and the `sb-` cookie shows Secure (owner-reported, not observed by me).
- [x] **Re-check headers on the real URL** (done 2026-12-24, see Live check).
- [x] **Signed-in `/notes` on the live site, console open, no CSP violations.** Reported clean by the
      owner on 2026-12-24 after sign-up; this review did not see it. Worth one more look after any CSP change.
- [x] **Supabase Site URL and Redirect URLs** now point at the live address (fixed by the owner on
      2026-12-24; GitHub sign-in works after it).
- [ ] **Backups:** none on the free plan. Decide whether that is acceptable, or upgrade, or schedule
      database dumps, before real people depend on the app.
- [ ] **Supabase dashboard review.** Done 2026-12-30: email confirmation is on, minimum password length is 10.
      Still unchecked: leaked-password protection (plan-dependent), auth rate limits, session lifetime,
      the GitHub provider's secret. (Backups were checked: the free plan has none.)
- [x] **GitHub repo settings** turned on 2026-12-30 and re-read to confirm: secret scanning, push
      protection, Dependabot alerts, Dependabot security updates, and private vulnerability reporting
      (which the contact page's security link uses). **Branch protection on `main` was deliberately left off**:
      it would force every change through a pull request, and this is a one-person project that pushes
      directly. Dependabot *version* updates (a `dependabot.yml`) are not configured.
- [x] **Weather API key rotated** on 2026-12-30: the new key works (200) and the old one is refused (401).
      Updated in Vercel (Production and Preview, sensitive) and in `.env.local`, then redeployed.
- [x] **Privacy, Terms and Contact pages are published** (`/privacy`, `/terms`, `/contact`, linked from the
      signed-out pages). They are plain-language descriptions written from this document, **not
      lawyer-reviewed**, and name no legal entity. The security contact is GitHub's private vulnerability
      report, which only works once you switch it on (see the GitHub settings item below). Set
      `SUPPORT_EMAIL` in the host to add a public email address.
- [ ] Re-run `npm audit` and `npm outdated` before release.

## Live check (2026-12-24)

Read-only requests and one page load against the deployed site, from outside:

- **Headers** on `/login`, `/signup`, `/forgot-password`, the `/notes` redirect and a 404: all carry
  `Strict-Transport-Security: max-age=31536000`, the Content-Security-Policy, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy` and `Permissions-Policy`.
- **HTTPS:** `http://` requests get a 308 redirect to `https://`.
- **Routes:** `/notes` redirects signed-out visitors to `/login`; `/` redirects to `/notes`.
- **`/auth/callback`:** `next=//evil.com`, `next=https://evil.com` and a malformed `code` all end at the
  live `/login?error=link`; nothing redirects off-site. A junk `?error=` value is not reflected.
- **CSP in a real browser:** the log-in page loaded with no violations from the app, an injected
  external script was blocked, and one wrong log-in returned "Invalid email or password.", so the
  Server Action and the Supabase connection work in production.
- **Not covered:** anything behind a sign-in, the `Secure` cookie flag, the confirmation-email link
  (it tests `SITE_URL` and the Supabase redirect URLs), Upstash-backed rate limits, and what Vercel
  actually puts in `x-forwarded-for` (the default of one trusted proxy is an assumption).

### Lighthouse on the live site (2026-12-30)

Performance / Accessibility / Best Practices / SEO, run against the deployed pages:
`/login` 100 / 100 / 96 / 100 (the 96 is an empty "CSP issue" entry that Edge reports),
`/signup` 99 / 100 / 100 / 100, `/privacy` 91 / 100 / 100 / 100, `/terms` 90 / 100 / 100 / 100,
`/contact` 99 / 100 / 100 / 100. The signed-in `/notes` page was not measured. Mobile check at 375 px on
`/signup`: no horizontal scroll, viewport tag present, one `h1`, `lang="en"`.

### First-deploy findings (2026-12-24)

What actually went wrong on the first deploy, so the same mistakes are not repeated:

- **`SITE_URL` was missing, then malformed.** The app refuses to build sign-in links without a valid
  `SITE_URL` in production, so sign-up, log-in, GitHub and password reset all failed with "Sign-in isn't
  configured correctly". The first saved value was not a valid URL (the runtime log said so). It was
  removed and re-added, then redeployed, and password reset worked.
- **Supabase's Site URL was still `localhost`.** After approving on GitHub the browser landed on a
  localhost page. Fixed in the Supabase dashboard (Site URL plus the exact live `/auth/callback`
  Redirect URL).
- **Variables were only partly imported.** Vercel had four of the planned variables until the rest
  were added from the command line: `SUPABASE_SECRET_KEY`, `TRUSTED_PROXY_HOPS`. The two
  `UPSTASH_REDIS_REST_*` variables are still not set; the logs confirm rate limiting is using per-process
  memory.
- **Secret-handling slips, both contained:** the Vercel CLI wrote a `VERCEL_OIDC_TOKEN` into the
  local `.env.local` (removed; the file is git-ignored). A file holding the production secrets
  (`.env.vercel`) was created for import and, with the Upstash token file, was deleted on 2026-12-30 once
  every value was confirmed present in Vercel.

The repo and GitHub were never given any of these values.

## Not verified

Stated plainly so they aren't mistaken for tested:
- The Server Actions `saveNote` and `deleteNote`, image upload, and the image cleanup were
  type-checked and tested at the schema level. On 2026-12-30 the owner exercised create, edit, refresh,
  tag, pin, trash, restore and delete on the live site and reported no problems and a clean console.
  **I did not observe it** (no signed-in session was available to me), and image upload and the image
  cleanup were not named in the report. That test also exposed a real bug (an uncaught Server Action
  error left the page on "Saving…" with nothing saved after a deploy), now fixed in `notes-app.tsx`. The
  earlier isolation test exercised the database and storage rules directly.
- Signed-out access with only the public key was run on 2026-12-30 (see the second isolation test), with
  single-row operations only; a bulk delete as the public key was deliberately not attempted.
- The Upstash code path has run once for the log-in limit (see Before going live). The sign-up, password-reset
  and weather limits have not been triggered on the live site.
- The new error mappings (sign-up, password update, note saves) have not been triggered live.
- Encryption at rest and session settings rest on Supabase's documentation and defaults, not
  on anything seen in this project's dashboard.
- On the live site this review itself only examined signed-out behaviour. Signed-in pages, the sign-up
  confirmation email link, the cookie flags, Upstash rate limiting and the real `x-forwarded-for`
  handling were not examined; the owner reported GitHub sign-in and a clean console on `/notes`.
  The other app that
  shares this Supabase project was not reviewed.

## Deferred (on purpose or not yet done)

Ordered roughly by how much they matter.

1. **Shared Supabase project.** This app and an older sibling app appear to share one project. This
   review did not cover the other app's tables or policies, and migration 1 uses `create or replace`
   on a shared `set_updated_at()` function. Safest fix: a separate project.
2. **No self-service account deletion**, and deleting a user does not remove their storage folder.
   A proper flow needs the secret key in a server action, which the project rules currently forbid
   (they would need a deliberate, narrow exception).
3. **Rate limits are partial.** GitHub sign-in, note saves and image uploads have none.
4. **No per-user storage quota.** Size is capped per file (5 MB) and per note body, not per user.
5. **Image cleanup is partial.** Images removed from a note that stays, and notes deleted by other
   means, leave files behind. The bucket is public. A private bucket with signed URLs would fix both.
6. **Image content is not inspected server-side.** The bucket checks the declared type and size; the
   byte-signature check runs only in the browser.
7. **CSP is not strict** (`'unsafe-inline'`). A nonce policy trades away static prerendering. Next.js's
   experimental Subresource Integrity mode is worth re-evaluating later.
8. **HSTS has no `includeSubDomains` or preload**, in case other subdomains of the domain aren't https
   yet. Add them deliberately once that is true.
9. **Session cookies are readable by JavaScript** (needed by the Supabase browser client). Mitigated
    by the XSS controls, not removed.
10. **No multi-factor authentication**, no re-authentication before a password change, and no "sign out
    everywhere".
11. **Image URLs in notes can point anywhere.** Under the CSP such images won't load, but the URL is
    still stored. Restrict sources properly before any sharing feature.
12. **No audit trail** of sign-ins, password changes or deletions.
13. **No encryption beyond Supabase's** (no end-to-end or field-level encryption of notes).
14. **Automatic trash purge** is not built: trashed notes stay until deleted by hand.
15. **Major dependency upgrades** (`typescript` 7, `@types/node` 26) are postponed.
16. **Images of notes deleted before 2026-12-30 may still be in Storage.** Owner image deletion was broken
    until the migration above (fixed and re-tested 2026-12-30), so "delete forever" before then left the
    note's images behind, still reachable by their public URL. Nothing removes them automatically. The
    real account's folder can be listed and cleaned by hand.

Re-audit whenever authentication, database policies, uploads, sharing or hosting change.
