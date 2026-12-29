import Link from "next/link";

// Links to the legal and contact pages. Used on the signed-out pages.
export function SiteFooter() {
  return (
    <footer className="px-4 py-6 text-center text-xs text-muted-foreground">
      <nav aria-label="Legal and support" className="flex justify-center gap-4">
        <Link href="/privacy" className="underline">
          Privacy
        </Link>
        <Link href="/terms" className="underline">
          Terms
        </Link>
        <Link href="/contact" className="underline">
          Contact
        </Link>
      </nav>
    </footer>
  );
}
