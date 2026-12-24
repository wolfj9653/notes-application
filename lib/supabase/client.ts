import { createBrowserClient } from "@supabase/ssr";
import { authCookieOptions, supabasePublishableKey, supabaseUrl } from "./env";

// Supabase client for Client Components (runs in the browser).
export function createClient() {
  return createBrowserClient(supabaseUrl, supabasePublishableKey, {
    cookieOptions: authCookieOptions,
  });
}
