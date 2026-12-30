"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { createClient } from "@/lib/supabase/client";
import { firstError, imageFileSchema } from "@/lib/validation";
import { deleteNote, saveNote } from "./actions";
import { RichTextEditor } from "./rich-text-editor";
import {
  MAX_TAG_LENGTH,
  MAX_TAGS,
  NOTE_COLUMNS,
  countWords,
  htmlToText,
  looksLikeImage,
  normalizeTag,
  noteImagePaths,
  type Note,
} from "./note-utils";

type SaveStatus = "idle" | "saving" | "saved" | "error";
type View = "notes" | "trash";
type Patch = Partial<
  Pick<Note, "title" | "body" | "tags" | "pinned" | "deleted_at">
>;

const SAVE_DELAY_MS = 800;

// A Server Action can throw instead of returning a result. After a deploy, an open page may
// call an action the new server no longer knows (UnrecognizedActionError); offline gives a
// network error. Map both to fixed sentences, never the raw error text.
function thrownMessage(err: unknown): string {
  if (err instanceof Error && err.name === "UnrecognizedActionError") {
    return "the app was just updated. Copy your latest text, then reload the page.";
  }
  return "the server could not be reached. Check your connection and try again.";
}

function TagEditor({
  tags,
  disabled,
  onChange,
}: {
  tags: string[];
  disabled: boolean;
  onChange: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    const tag = normalizeTag(raw);
    setDraft("");
    if (!tag || tags.includes(tag) || tags.length >= MAX_TAGS) return;
    onChange([...tags, tag]);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2 text-xs">
      {tags.map((tag) => (
        <Badge key={tag} variant="secondary">
          #{tag}
          {!disabled && (
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              className="text-muted-foreground hover:text-foreground"
            >
              ×
            </button>
          )}
        </Badge>
      ))}
      {!disabled && (
        <input
          aria-label="Add tag"
          value={draft}
          maxLength={MAX_TAG_LENGTH + 1}
          placeholder={tags.length ? "" : "Add tag…"}
          onChange={(e) => {
            const value = e.target.value;
            if (value.endsWith(",")) add(value.slice(0, -1));
            else setDraft(value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && tags.length) {
              onChange(tags.slice(0, -1));
            }
          }}
          onBlur={() => draft && add(draft)}
          className="min-w-20 bg-transparent outline-none placeholder:text-muted-foreground"
        />
      )}
    </div>
  );
}

export function NotesApp({ initialNotes }: { initialNotes: Note[] }) {
  const [supabase] = useState(() => createClient());
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  // Always holds the latest notes, so delayed callbacks never use stale values.
  const notesRef = useRef<Note[]>(initialNotes);
  const [view, setView] = useState<View>("notes");
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialNotes.find((n) => !n.deleted_at)?.id ?? null,
  );
  const [editingOnMobile, setEditingOnMobile] = useState(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Note | null>(null);
  const [creating, setCreating] = useState(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const searchRef = useRef<HTMLInputElement>(null);

  const commit = useCallback((next: Note[]) => {
    notesRef.current = next;
    setNotes(next);
  }, []);

  // ---- Saving -------------------------------------------------------------

  const save = useCallback(
    async (id: string) => {
      timers.current.delete(id);
      const note = notesRef.current.find((n) => n.id === id);
      if (!note) return;
      // Saved through a Server Action, which validates the note with Zod again.
      // The call can also throw (offline, or this page is older than the live server after
      // a deploy), so catch that instead of leaving "Saving…" on screen with nothing saved.
      let result: Awaited<ReturnType<typeof saveNote>>;
      try {
        result = await saveNote({
          id,
          title: note.title,
          body: note.body,
          pinned: note.pinned,
          tags: note.tags,
          deleted_at: note.deleted_at,
        });
      } catch (err) {
        setStatus("error");
        setError(`Couldn't save: ${thrownMessage(err)}`);
        return;
      }
      if (!result.ok) {
        setStatus("error");
        setError(`Couldn't save: ${result.error}`);
        return;
      }
      const data = { updated_at: result.updated_at };
      setError(null);
      setStatus(timers.current.size > 0 ? "saving" : "saved");
      commit(
        notesRef.current.map((n) =>
          n.id === id ? { ...n, updated_at: data.updated_at } : n,
        ),
      );
    },
    [commit],
  );

  // Updates the UI immediately and saves to Supabase after a short pause.
  function edit(id: string, patch: Patch, delay = SAVE_DELAY_MS) {
    const current = notesRef.current.find((n) => n.id === id);
    if (!current) return;
    commit(
      notesRef.current.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    );
    setStatus("saving");
    clearTimeout(timers.current.get(id));
    timers.current.set(
      id,
      setTimeout(() => void save(id), delay),
    );
  }

  // Save pending edits right away when the tab is hidden or closed.
  useEffect(() => {
    function flush() {
      for (const [id, timer] of [...timers.current]) {
        clearTimeout(timer);
        void save(id);
      }
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") flush();
    }
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (timers.current.size > 0) {
        flush();
        e.preventDefault(); // asks the browser to confirm leaving
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [save]);

  // ---- Derived lists ------------------------------------------------------

  const q = query.trim().toLowerCase();
  const inView = notes.filter((n) => (view === "trash") === (n.deleted_at !== null));
  const activeCount = notes.filter((n) => !n.deleted_at).length;
  const trashCount = notes.length - activeCount;
  const allTags = [
    ...new Set(notes.filter((n) => !n.deleted_at).flatMap((n) => n.tags)),
  ].sort();
  const visible = inView
    .filter(
      (n) =>
        (!tagFilter || n.tags.includes(tagFilter)) &&
        (!q ||
          n.title.toLowerCase().includes(q) ||
          htmlToText(n.body).toLowerCase().includes(q) ||
          n.tags.some((t) => t.includes(q))),
    )
    .sort(
      (a, b) =>
        (view === "notes" ? Number(b.pinned) - Number(a.pinned) : 0) ||
        b.updated_at.localeCompare(a.updated_at),
    );
  const selected = inView.find((n) => n.id === selectedId) ?? null;
  const inTrash = selected?.deleted_at != null;

  // ---- Actions ------------------------------------------------------------

  function select(id: string) {
    setSelectedId(id);
    setEditingOnMobile(true);
  }

  function switchView(next: View) {
    setView(next);
    setTagFilter(null);
    setQuery("");
    const first = notesRef.current
      .filter((n) => (next === "trash") === (n.deleted_at !== null))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
    setSelectedId(first?.id ?? null);
    setEditingOnMobile(false);
  }

  async function createNote() {
    if (creating) return;
    setError(null);
    setCreating(true);
    const { data, error } = await supabase
      .from("notes")
      .insert({})
      .select(NOTE_COLUMNS)
      .single();
    setCreating(false);
    if (error) {
      setError("Couldn't create the note. Please try again.");
      return;
    }
    setView("notes");
    setQuery("");
    setTagFilter(null);
    commit([data, ...notesRef.current]);
    select(data.id);
  }

  function selectNextAfter(id: string) {
    setSelectedId(visible.find((n) => n.id !== id)?.id ?? null);
    setEditingOnMobile(false);
  }

  function moveToTrash(note: Note) {
    edit(note.id, { deleted_at: new Date().toISOString() }, 0);
    selectNextAfter(note.id);
  }

  function restore(note: Note) {
    edit(note.id, { deleted_at: null }, 0);
    selectNextAfter(note.id);
  }

  async function deleteForever(note: Note) {
    clearTimeout(timers.current.get(note.id));
    timers.current.delete(note.id);
    let result: Awaited<ReturnType<typeof deleteNote>>;
    try {
      result = await deleteNote(note.id);
    } catch (err) {
      setError(`Couldn't delete the note: ${thrownMessage(err)}`);
      return;
    }
    if (!result.ok) {
      setError(`Couldn't delete the note: ${result.error}`);
      return;
    }
    setError(null);
    selectNextAfter(note.id);
    commit(notesRef.current.filter((n) => n.id !== note.id));
    // Remove the note's uploaded images too (the storage policy only lets you delete your own).
    const images = noteImagePaths(note.body);
    if (images.length > 0) {
      void supabase.storage.from("note-images").remove(images);
    }
  }

  async function uploadImage(file: File) {
    const checked = imageFileSchema.safeParse({ type: file.type, size: file.size });
    if (!checked.success) throw new Error(firstError(checked.error));
    if (!(await looksLikeImage(file))) {
      throw new Error("That file doesn't look like a real image.");
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("You're signed out. Log in again.");

    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage
      .from("note-images")
      .upload(path, file, { contentType: file.type });
    if (error) throw new Error("Couldn't upload the image. Check the file and try again.");
    return supabase.storage.from("note-images").getPublicUrl(path).data
      .publicUrl;
  }

  async function exportMarkdown(note: Note) {
    const { default: Turndown } = await import("turndown");
    const turndown = new Turndown({
      headingStyle: "atx",
      codeBlockStyle: "fenced",
      bulletListMarker: "-",
    });
    const title = note.title || "Untitled";
    const markdown = `# ${title}\n\n${turndown.turndown(note.body)}\n`;
    const url = URL.createObjectURL(
      new Blob([markdown], { type: "text/markdown" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "note"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Keyboard shortcuts: Alt+N new note, Ctrl/Cmd+K search.
  const actionsRef = useRef({ createNote });
  useEffect(() => {
    actionsRef.current = { createNote };
  });
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        void actionsRef.current.createNote();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // ---- Render -------------------------------------------------------------

  const emptyText =
    inView.length === 0
      ? view === "trash"
        ? "Trash is empty."
        : "No notes yet. Tap “New note” to start."
      : "No matching notes.";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {error && (
        <p role="alert" className="bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex min-h-0 flex-1">
        <aside
          className={`${
            editingOnMobile ? "hidden" : "flex"
          } w-full flex-col md:flex md:w-72 md:border-r`}
        >
          <div className="flex flex-col gap-2 p-3">
            <Button
              onClick={createNote}
              title="New note (Alt+N)"
              size="lg"
              className="w-full"
              disabled={creating}
            >
              {creating && <Spinner />}
              New note
            </Button>
            <Input
              ref={searchRef}
              type="search"
              aria-label="Search notes"
              placeholder="Search (Ctrl+K)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="flex gap-1" role="tablist" aria-label="Notes or trash">
              <Button
                role="tab"
                aria-selected={view === "notes"}
                variant={view === "notes" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => switchView("notes")}
                className="flex-1"
              >
                Notes ({activeCount})
              </Button>
              <Button
                role="tab"
                aria-selected={view === "trash"}
                variant={view === "trash" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => switchView("trash")}
                className="flex-1"
              >
                Trash ({trashCount})
              </Button>
            </div>
            {view === "notes" && allTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-xs" aria-label="Filter by tag">
                {allTags.map((tag) => (
                  <Badge
                    key={tag}
                    render={<button type="button" />}
                    aria-pressed={tagFilter === tag}
                    onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                    variant={tagFilter === tag ? "default" : "secondary"}
                    className="cursor-pointer"
                  >
                    #{tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          {visible.length === 0 && (
            <p className="px-4 py-3 text-sm text-muted-foreground">{emptyText}</p>
          )}
          <ul className="flex-1 overflow-y-auto">
            {visible.map((note) => (
              <li key={note.id}>
                <button
                  onClick={() => select(note.id)}
                  aria-current={note.id === selectedId}
                  className={`w-full px-4 py-3 text-left text-sm hover:bg-muted ${
                    note.id === selectedId ? "bg-muted" : ""
                  }`}
                >
                  <span className="block truncate font-medium">
                    {note.pinned && <span aria-label="Pinned">📌 </span>}
                    {note.title || "Untitled"}
                  </span>
                  <span className="block truncate text-muted-foreground">
                    {htmlToText(note.body) || "No content"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section
          className={`${
            editingOnMobile ? "flex" : "hidden"
          } min-w-0 flex-1 flex-col md:flex`}
        >
          {selected ? (
            <>
              <div className="flex items-center justify-between gap-2 px-4 pt-3 text-sm">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditingOnMobile(false)}
                  className="text-muted-foreground md:invisible"
                >
                  ← All notes
                </Button>
                <div className="flex items-center gap-3">
                  <span className="text-muted-foreground" aria-live="polite">
                    {status === "saving" && "Saving…"}
                    {status === "saved" && "Saved"}
                  </span>
                  {inTrash ? (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => restore(selected)}
                      >
                        Restore
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setConfirmDelete(selected)}
                      >
                        Delete forever
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          edit(selected.id, { pinned: !selected.pinned }, 0)
                        }
                        aria-pressed={selected.pinned}
                      >
                        {selected.pinned ? "Unpin" : "Pin"}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="sm" />}
                        >
                          Export
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => void exportMarkdown(selected)}
                          >
                            Markdown (.md)
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => window.print()}>
                            Print / PDF
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => moveToTrash(selected)}
                      >
                        Trash
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {inTrash && (
                <p className="mx-4 mt-2 rounded bg-muted px-3 py-1.5 text-sm text-muted-foreground">
                  This note is in the trash. Restore it to edit.
                </p>
              )}
              <div className="print-area flex min-h-0 flex-1 flex-col">
                <input
                  aria-label="Title"
                  value={selected.title}
                  disabled={inTrash}
                  onChange={(e) => edit(selected.id, { title: e.target.value })}
                  placeholder="Title"
                  maxLength={255}
                  className="w-full bg-transparent px-4 py-3 text-2xl font-semibold outline-none placeholder:text-muted-foreground"
                />
                <TagEditor
                  key={`tags-${selected.id}`}
                  tags={selected.tags}
                  disabled={inTrash}
                  onChange={(tags) => edit(selected.id, { tags }, 300)}
                />
                {/* Keyed by note id so switching notes loads that note's content. */}
                <RichTextEditor
                  key={`editor-${selected.id}`}
                  initialHtml={selected.body}
                  editable={!inTrash}
                  onChange={(html) => edit(selected.id, { body: html })}
                  onUploadImage={uploadImage}
                  onError={setError}
                />
              </div>
              <div className="flex justify-between border-t px-4 py-1.5 text-xs text-muted-foreground">
                <span>
                  {countWords(selected.body)}{" "}
                  {countWords(selected.body) === 1 ? "word" : "words"}
                </span>
                <span suppressHydrationWarning>
                  Edited {new Date(selected.updated_at).toLocaleString()}
                </span>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <p>
                {view === "trash"
                  ? "Trash is empty."
                  : activeCount === 0
                    ? "No notes yet."
                    : "Select a note."}
              </p>
              {view === "notes" && activeCount === 0 && (
                <Button variant="outline" onClick={createNote}>
                  Create your first note
                </Button>
              )}
            </div>
          )}
        </section>
      </div>

      <AlertDialog
        open={confirmDelete !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note forever?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete?.title || "Untitled"} will be permanently deleted.
              This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const note = confirmDelete;
                setConfirmDelete(null);
                if (note) void deleteForever(note);
              }}
            >
              Delete forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
