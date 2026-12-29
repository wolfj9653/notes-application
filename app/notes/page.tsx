import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { signOut } from "../login/actions";
import { NotesApp } from "./notes-app";
import { NotesSkeleton } from "./notes-skeleton";
import { RaccoonParade } from "./raccoon-parade";
import { NOTE_COLUMNS } from "./note-utils";
import { ThemeToggle } from "../theme-toggle";
import { WeatherSkeleton, WeatherWidget } from "./weather-widget";

export const metadata: Metadata = {
  title: "Your notes",
  robots: { index: false, follow: false },
};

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
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3">
        <h1 className="text-lg font-semibold">Notes</h1>
        <div className="flex items-center gap-3 text-sm">
          <Suspense fallback={<WeatherSkeleton />}>
            <WeatherWidget />
          </Suspense>
          <ThemeToggle />
          <span className="hidden text-muted-foreground sm:inline">
            {userData.user.email}
          </span>
          <form action={signOut}>
            <Button type="submit" variant="outline">
              Log out
            </Button>
          </form>
        </div>
      </header>
      <RaccoonParade />
      {error ? (
        <p role="alert" className="p-4 text-sm text-destructive">
          Couldn&apos;t load your notes. Please refresh the page.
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
      <Suspense fallback={<NotesSkeleton />}>
        <NotesContent />
      </Suspense>
    </main>
  );
}
