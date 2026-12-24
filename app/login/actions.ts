"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { logError } from "@/lib/log";
import { checkLimit, tooManyMessage } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  firstError,
  loginSchema,
  resetRequestSchema,
  signupSchema,
  updatePasswordSchema,
} from "@/lib/validation";

export type AuthState = { error?: string; message?: string };

// The address used in emailed and OAuth links (confirm sign-up, reset password, GitHub).
// It comes from the SITE_URL environment variable, NOT from request headers, so an attacker
// cannot make us email a link that points at their own host. Without SITE_URL, local
// development falls back to the request headers (localhost only); production fails closed.
async function siteOrigin(): Promise<string | null> {
  const configured = process.env.SITE_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      console.error("Configuration problem: SITE_URL is not a valid URL.");
      return null;
    }
  }
  if (process.env.NODE_ENV === "production") {
    console.error("SITE_URL is not set; refusing to build auth links from request headers.");
    return null;
  }
  const h = await headers();
  const host = h.get("host");
  return host ? `http://${host}` : null;
}

const SETUP_ERROR = "Sign-in isn't configured correctly. Please try again later.";
const RATE_LIMIT_ERROR = "Too many attempts. Please wait a few minutes and try again.";
const RATE_LIMIT_CODES = ["over_request_rate_limit", "over_email_send_rate_limit"];

export async function login(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter your email and password." };
  const { email, password } = parsed.data;

  // Counted per IP and per email, so guessing one account's password is slowed down
  // even when the guesses come from many addresses.
  const limit = await checkLimit("login", { id: email });
  if (!limit.ok) return { error: tooManyMessage(limit.retryAfterSeconds) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Don't say which part was wrong. Supabase only reports an unconfirmed email after
    // the password was correct, so that one is safe (and useful) to show.
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email first. Check your inbox for the link." };
    }
    if (error.code && RATE_LIMIT_CODES.includes(error.code)) {
      return { error: RATE_LIMIT_ERROR };
    }
    return { error: "Invalid email or password." };
  }

  redirect("/notes");
}

export async function signup(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { email, password } = parsed.data;

  const limit = await checkLimit("signup", { id: email });
  if (!limit.ok) return { error: tooManyMessage(limit.retryAfterSeconds) };

  const origin = await siteOrigin();
  if (!origin) return { error: SETUP_ERROR };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // The confirmation email links back here and signs the user in.
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) {
    // Same reply whether or not the email is already registered, so accounts can't be probed.
    if (error.code === "user_already_exists" || error.code === "email_exists") {
      return { message: "Check your email to confirm your account, then log in." };
    }
    if (error.code && RATE_LIMIT_CODES.includes(error.code)) {
      return { error: RATE_LIMIT_ERROR };
    }
    logError("Sign-up failed", error);
    // Raw provider text can reveal account rules or internals, so map known cases only.
    if (error.code === "weak_password") {
      return { error: "Choose a stronger password." };
    }
    if (error.code === "email_address_invalid" || error.code === "validation_failed") {
      return { error: "Enter a valid email address." };
    }
    if (error.code === "signup_disabled" || error.code === "email_provider_disabled") {
      return { error: "Sign-ups are closed right now." };
    }
    return { error: "Couldn't create your account. Please try again." };
  }

  // With email confirmation enabled in Supabase there is no session yet.
  if (!data.session) {
    return { message: "Check your email to confirm your account, then log in." };
  }

  redirect("/notes");
}

export async function requestPasswordReset(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = resetRequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { email } = parsed.data;

  // Stops reset-email floods. The answer doesn't depend on whether the account exists.
  const limit = await checkLimit("reset", { id: email });
  if (!limit.ok) return { error: tooManyMessage(limit.retryAfterSeconds) };

  const origin = await siteOrigin();
  if (!origin) return { error: SETUP_ERROR };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  if (error?.code && RATE_LIMIT_CODES.includes(error.code)) {
    return { error: RATE_LIMIT_ERROR };
  }
  if (error) logError("Password reset request failed", error);

  // Same message whether or not the account exists, so emails can't be probed.
  return {
    message: "If an account exists for that email, a reset link is on its way.",
  };
}

export async function updatePassword(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = updatePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { password } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    logError("Password update failed", error);
    if (error.code === "same_password") {
      return { error: "Choose a password you haven't used before." };
    }
    if (error.code === "weak_password") {
      return { error: "Choose a stronger password." };
    }
    if (
      error.name === "AuthSessionMissingError" ||
      error.code === "session_not_found" ||
      error.code === "reauthentication_needed"
    ) {
      return { error: "Your reset link has expired. Request a new one." };
    }
    return { error: "Couldn't update your password. Please try again." };
  }

  redirect("/notes");
}

// Starts GitHub OAuth: Supabase returns GitHub's authorize URL, we send the browser there.
// GitHub then returns to Supabase, which returns to /auth/callback with a code.
export async function signInWithGitHub() {
  const origin = await siteOrigin();
  if (!origin) redirect("/login?error=oauth");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
