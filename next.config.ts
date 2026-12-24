import type { NextConfig } from "next";

// Response headers sent on every page.
const isDev = process.env.NODE_ENV === "development";

// Origin of the Supabase project (API, auth and the public note-images bucket).
let supabaseOrigin = "";
try {
  supabaseOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
} catch {
  // Not set: the app won't start anyway (lib/supabase/env.ts says why).
}
const supabaseWs = supabaseOrigin.replace(/^https/, "wss");

// A basic Content-Security-Policy that needs no per-request nonce. A nonce policy would force
// every page to render dynamically and doesn't work with Partial Prerendering (Cache
// Components), which this app uses; see node_modules/next/dist/docs/app/guides/content-security-policy.md.
// What it still does: blocks scripts, frames, plugins and requests to any origin not listed,
// stops the page being framed, and stops note images loading from arbitrary external sites.
// What it can't do: 'unsafe-inline' is needed for Next.js's own inline bootstrap scripts and
// for the theme script in app/layout.tsx, so it won't stop injected inline script. That is
// covered by never rendering note HTML outside Tiptap (see SECURITY.md).
// form-action is left out on purpose: Chrome applies it to redirects, which would break the
// GitHub sign-in redirect chain.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Note images (Supabase Storage), weather icons, pasted/blob previews.
  `img-src 'self' blob: data: ${supabaseOrigin} https://cdn.weatherapi.com`.trim(),
  "font-src 'self' data:",
  // Browser Supabase client (auth, database, storage); dev server hot reload.
  `connect-src 'self' ${supabaseOrigin} ${supabaseWs}${isDev ? " ws://localhost:* http://localhost:*" : ""}`.trim(),
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  // Tells browsers to use https only, for a year. Browsers ignore it over plain http, and
  // it is only sent by production builds so local http development is never affected.
  // Add "; includeSubDomains" only once every subdomain of your domain serves https.
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
    : []),
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  // The app is a single page at /notes.
  async redirects() {
    return [{ source: "/", destination: "/notes", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
