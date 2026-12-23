"use client";

import { useSearchParams } from "next/navigation";

// Shows a message when the user lands on /login after a failed email link.
export function AuthNotice() {
  const error = useSearchParams().get("error");
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error === "oauth"
        ? "Couldn't sign in with GitHub. Please try again."
        : "That link is invalid or has expired. Log in, or request a new one."}
    </p>
  );
}
