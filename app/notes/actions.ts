"use server";

import { logError } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";
import { noteIdSchema, noteSaveSchema, firstError, type NoteSaveInput } from "@/lib/validation";

// Database errors name tables, constraints and policies, so users get a plain sentence
// and the real cause goes to the server log (code only, never the note's content).
function failure(error: { code?: string }) {
  switch (error.code) {
    case "PGRST116": // .single() matched no row: gone, or not this user's
      return "This note no longer exists.";
    case "23514": // check constraint (size limits)
      return "This note is too long or has invalid content.";
    case "42501": // row level security / privileges
      return "You're signed out. Log in again.";
    default:
      return "Couldn't save this note. Please try again.";
  }
}

export type SaveResult =
  | { ok: true; updated_at: string }
  | { ok: false; error: string };

// Saves one note. Everything from the browser is re-validated here: a Server Action is a
// public endpoint, so the client's own checks (maxLength etc.) prove nothing. Row Level
// Security still limits the update to the signed-in user's own rows.
export async function saveNote(input: NoteSaveInput): Promise<SaveResult> {
  const parsed = noteSaveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { id, ...fields } = parsed.data;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "You're signed out. Log in again." };

  const { data, error } = await supabase
    .from("notes")
    .update(fields)
    .eq("id", id)
    .select("updated_at")
    .single();
  if (error) {
    logError("Saving a note failed", error);
    return { ok: false, error: failure(error) };
  }
  return { ok: true, updated_at: data.updated_at };
}

export type DeleteResult = { ok: true } | { ok: false; error: string };

export async function deleteNote(id: string): Promise<DeleteResult> {
  const parsed = noteIdSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "That note doesn't exist." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "You're signed out. Log in again." };

  const { error } = await supabase.from("notes").delete().eq("id", parsed.data);
  if (error) {
    logError("Deleting a note failed", error);
    return { ok: false, error: "Couldn't delete this note. Please try again." };
  }
  return { ok: true };
}
