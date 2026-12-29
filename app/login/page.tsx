import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "../site-footer";
import { AuthNotice } from "./auth-notice";
import { GitHubButton, OrDivider } from "./github-button";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to Notes App to read and write your notes from any device.",
};

export default function LoginPage() {
  return (
    <>
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <div>
        <h1 className="text-2xl font-semibold">Log in to Notes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Welcome back. Enter your email and password.
        </p>
      </div>
      <Suspense>
        <AuthNotice />
      </Suspense>
      <GitHubButton />
      <OrDivider />
      <LoginForm />
      <div className="flex flex-col gap-2 text-sm text-muted-foreground">
        <Link href="/forgot-password" className="underline">
          Forgot your password?
        </Link>
        <p>
          New here?{" "}
          <Link href="/signup" className="font-medium text-foreground underline">
            Create an account
          </Link>
        </p>
      </div>
    </main>
    <SiteFooter />
    </>
  );
}
