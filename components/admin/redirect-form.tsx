"use client";

import { useActionState } from "react";
import { saveRedirect } from "@/app/admin/article-actions";

export function RedirectForm() {
  const [state, action, pending] = useActionState(saveRedirect, {});
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-end">
        <label className="block text-sm text-muted">
          From /blog/
          <input name="from" required placeholder="old-slug" className="admin-input mt-1.5" />
        </label>
        <span className="hidden pb-2.5 text-subtle sm:block">→</span>
        <label className="block text-sm text-muted">
          To /blog/
          <input name="to" required placeholder="new-slug" className="admin-input mt-1.5" />
        </label>
        <button disabled={pending} className="admin-btn">
          Add redirect
        </button>
      </div>
      {state?.error && <p className="text-sm text-orange">{state.error}</p>}
      {state?.ok && <p className="text-sm text-lime">{state.ok}</p>}
    </form>
  );
}
