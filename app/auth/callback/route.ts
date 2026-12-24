import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { callbackParamsSchema } from "@/lib/validation";

// Landing point for links Supabase emails out (confirm sign-up, reset password) and for
// GitHub sign-in. Exchanges the one-time code for a session, then sends the user on.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;

  // "next" must be on a short allowlist, so this can't be used as an open redirect.
  const { code, next } = callbackParamsSchema.parse({
    code: searchParams.get("code"),
    next: searchParams.get("next") ?? undefined,
  });

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  return NextResponse.redirect(`${origin}/login?error=link`);
}
