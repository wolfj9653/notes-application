// Safe server-side error logging.
//
// Library errors (Supabase, Postgres, Redis, fetch) carry messages that can include table,
// column, constraint and policy names, request URLs or even a slice of the data being
// written. We log only a short context label plus the error's code, status or class name:
// enough to find the cause in the provider's dashboard, never any request or user content.
// Never log form data, note bodies, emails, tokens or full error objects.
export function logError(context: string, error: unknown) {
  const e = (error ?? {}) as { code?: unknown; status?: unknown; name?: unknown };
  const detail = [e.code, e.status, e.name].find(
    (v) => typeof v === "string" || typeof v === "number",
  );
  console.error(`${context}: ${detail ?? "unknown error"}`);
}
