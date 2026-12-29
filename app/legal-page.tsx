import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_UPDATED } from "@/lib/site";
import { SiteFooter } from "./site-footer";

// Shared layout for /privacy, /terms and /contact.
export function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12">
        <p className="text-sm">
          <Link href="/login" className="text-muted-foreground underline">
            ← Back to Notes
          </Link>
        </p>
        <h1 className="mt-6 text-3xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Last updated {LEGAL_UPDATED}</p>
        {intro ? <p className="mt-4 text-muted-foreground">{intro}</p> : null}
        <div className="mt-8 flex flex-col gap-4 text-sm leading-relaxed [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_a]:underline [&_ul]:ml-5 [&_ul]:list-disc [&_ul]:space-y-1">
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
