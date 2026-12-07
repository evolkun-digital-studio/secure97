"use client";

import { useActionState } from "react";
import { login } from "@/app/admin/actions";

export function LoginForm({ firstRun }: { firstRun: boolean }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="mt-6 space-y-4">
      {firstRun && (
        <p className="rounded-xl bg-lime/10 p-3 text-sm text-text">
          First sign-in: use username <b>admin</b> and the <code>ADMIN_PASSWORD</code> from the server environment. This creates the
          owner account; you can change the password and add your team afterwards.
        </p>
      )}
      <label className="block text-sm text-muted">
        Username
        <input name="username" required autoFocus autoComplete="username" defaultValue={firstRun ? "admin" : undefined} className="admin-input mt-1.5" />
      </label>
      <label className="block text-sm text-muted">
        Password
        <input name="password" type="password" required autoComplete="current-password" className="admin-input mt-1.5" />
      </label>
      {state?.error && (
        <p className="text-sm text-orange" role="alert">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="admin-btn w-full">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
