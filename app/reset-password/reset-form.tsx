"use client";

import { useActionState } from "react";
import { updatePassword, type AuthState } from "../login/actions";
import { inputClass, primaryButtonClass } from "../login/styles";

const initialState: AuthState = {};

export function ResetForm() {
  const [state, action, pending] = useActionState(updatePassword, initialState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        New password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className={inputClass}
        />
        <span className="text-xs text-zinc-500">At least 8 characters.</span>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <button disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
