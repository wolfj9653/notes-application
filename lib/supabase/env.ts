// Fails fast with a clear message if the Supabase env vars are missing.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local and fill them in.",
  );
}

export const supabaseUrl: string = url;
export const supabasePublishableKey: string = key;

// Options for the Supabase auth cookies, shared by the browser, server and proxy clients.
// `secure` keeps the session cookie off plain http in production (the library's default
// leaves it unset). Development stays unset so http://localhost keeps working on any browser.
// The cookie must stay readable by the browser client, so it cannot be HttpOnly.
export const authCookieOptions = {
  secure: process.env.NODE_ENV === "production",
};
