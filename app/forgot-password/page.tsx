import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "../site-footer";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: "Reset your password",
  description: "Request a link to choose a new Notes App password.",
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <>
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <div>
        <h1 className="text-2xl font-semibold">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter your email and we&apos;ll send you a link to choose a new one.
        </p>
      </div>
      <ForgotForm />
      <p className="text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground underline">
          Back to log in
        </Link>
      </p>
    </main>
    <SiteFooter />
    </>
  );
}
