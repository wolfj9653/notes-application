"use client";

import { useSearchParams } from "next/navigation";
import { loginErrorParamSchema } from "@/lib/validation";

// Shows a message when the user lands on /login after a failed email link.
export function AuthNotice() {
  // Only known values are shown; anything else in the URL is ignored.
  const error = loginErrorParamSchema.parse(useSearchParams().get("error") ?? undefined);
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error === "oauth"
        ? "Couldn't sign in with GitHub. Please try again."
        : "That link is invalid or has expired. Log in, or request a new one."}
    </p>
  );
}
