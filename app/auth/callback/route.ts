import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Landing point for links Supabase emails out (confirm sign-up, reset password).
// Exchanges the one-time code for a session, then sends the user on.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  // Only allow same-site paths, so this can't be used as an open redirect.
  const requested = searchParams.get("next") ?? "/notes";
  const next =
    requested.startsWith("/") && !requested.startsWith("//")
      ? requested
      : "/notes";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?error=link`);
}
