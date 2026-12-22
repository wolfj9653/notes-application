import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

// Supabase client that uses the SECRET key, which bypasses Row Level Security.
// Server-only (the "server-only" import fails the build if a Client Component
// ever imports this). Use it only for server-owned data such as the weather
// cache, never for anything that acts on behalf of a user.
// Returns null when SUPABASE_SECRET_KEY isn't set, so callers can degrade gracefully.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
