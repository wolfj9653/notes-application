// Public facts about this deployment, shared by the metadata files and the legal pages.

export const SITE_NAME = "Notes App";

// The live origin. SITE_URL is required in production (see app/login/actions.ts); locally the
// dev server is used. Invalid values fall back instead of crashing a build.
export function siteUrl(): URL {
  try {
    return new URL(process.env.SITE_URL?.trim() || "http://localhost:3001");
  } catch {
    return new URL("http://localhost:3001");
  }
}

export const REPO = "wolfj9653/notes-application";
export const ISSUES_URL = `https://github.com/${REPO}/issues`;
export const SECURITY_REPORT_URL = `https://github.com/${REPO}/security/advisories/new`;

// Optional. Set SUPPORT_EMAIL in the host's environment to show an address on /contact.
// It is rendered into the page HTML, so only use an address meant to be public.
export function supportEmail(): string | null {
  const e = process.env.SUPPORT_EMAIL?.trim();
  return e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export const LEGAL_UPDATED = "29 December 2026";
