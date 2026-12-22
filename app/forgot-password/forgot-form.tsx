"use client";

import { useActionState } from "react";
import { requestPasswordReset, type AuthState } from "../login/actions";
import { inputClass, primaryButtonClass } from "../login/styles";

const initialState: AuthState = {};

export function ForgotForm() {
  const [state, action, pending] = useActionState(
    requestPasswordReset,
    initialState,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state.message && (
        <p className="text-sm text-green-700">{state.message}</p>
      )}
      <button disabled={pending} className={primaryButtonClass}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
