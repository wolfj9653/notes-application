"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { requestPasswordReset, type AuthState } from "../login/actions";

const initialState: AuthState = {};

export function ForgotForm() {
  const [state, action, pending] = useActionState(
    requestPasswordReset,
    initialState,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.message && (
        <p className="text-sm text-green-700 dark:text-green-500">{state.message}</p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending && <Spinner />}
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
