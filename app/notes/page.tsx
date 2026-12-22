import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import { NotesApp } from "./notes-app";
import { NOTE_COLUMNS } from "./note-utils";
import { ThemeToggle } from "../theme-toggle";
import { WeatherSkeleton, WeatherWidget } from "./weather-widget";

// Reads the session cookie, so it must render at request time inside <Suspense>.
async function NotesContent() {
  // Supabase auth reads the clock; wait for a real request before running it.
  await connection();
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");

  const { data: notes, error } = await supabase
    .from("notes")
    .select(NOTE_COLUMNS)
    .order("updated_at", { ascending: false });

  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h1 className="text-lg font-semibold">Notes</h1>
        <div className="flex items-center gap-3 text-sm">
          <Suspense fallback={<WeatherSkeleton />}>
            <WeatherWidget />
          </Suspense>
          <ThemeToggle />
          <span className="hidden text-zinc-500 sm:inline">
            {userData.user.email}
          </span>
          <form action={signOut}>
            <button className="rounded-md border border-zinc-300 px-3 py-1.5 dark:border-zinc-700">
              Log out
            </button>
          </form>
        </div>
      </header>
      {error ? (
        <p role="alert" className="p-4 text-sm text-red-700">
          Couldn&apos;t load your notes: {error.message}
        </p>
      ) : (
        <NotesApp initialNotes={notes} />
      )}
    </>
  );
}

export default function NotesPage() {
  return (
    <main className="flex h-dvh flex-col">
      <Suspense
        fallback={<p className="p-4 text-sm text-zinc-500">Loading…</p>}
      >
        <NotesContent />
      </Suspense>
    </main>
  );
}
