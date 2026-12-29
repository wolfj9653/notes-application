import type { Metadata } from "next";
import Link from "next/link";
import { GitHubButton, OrDivider } from "../login/github-button";
import { SiteFooter } from "../site-footer";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Sign up for Notes App with your email or GitHub and start taking notes.",
};

export default function SignupPage() {
  return (
    <>
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <div>
        <h1 className="text-2xl font-semibold">Create your account</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign up with your email to start taking notes.
        </p>
      </div>
      <GitHubButton />
      <OrDivider />
      <SignupForm />
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline">
          Log in
        </Link>
      </p>
    </main>
    <SiteFooter />
    </>
  );
}
