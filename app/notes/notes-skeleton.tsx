import { Skeleton } from "@/components/ui/skeleton";

// Placeholder shown while the signed-in user's notes load. Mirrors the real layout
// (header, sidebar list, editor) so nothing jumps when the content arrives.
export function NotesSkeleton() {
  return (
    <div role="status" aria-label="Loading notes" className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3">
        <h1 className="text-lg font-semibold">Notes</h1>
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="size-8" />
          <Skeleton className="hidden h-5 w-40 sm:block" />
          <Skeleton className="h-8 w-18" />
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-full flex-col md:w-72 md:border-r">
          <div className="flex flex-col gap-2 p-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
          <ul className="flex flex-col gap-1">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex flex-col gap-2 px-4 py-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-full" />
              </li>
            ))}
          </ul>
        </aside>
        <section className="hidden min-w-0 flex-1 flex-col gap-4 p-4 md:flex">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-7 w-full" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </section>
      </div>
    </div>
  );
}
