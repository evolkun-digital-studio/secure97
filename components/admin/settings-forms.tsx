"use client";

import Link from "next/link";
import { useActionState, useTransition } from "react";
import {
  changeOwnPassword,
  markNotificationsRead,
  saveNotificationPrefs,
  signOutEverywhere,
  updateProfile,
  type ActionState,
} from "@/app/admin/team-actions";

const Msg = ({ s }: { s: ActionState }) =>
  s?.error ? <p className="text-sm text-[#b42318]">{s.error}</p> : s?.ok ? <p className="text-sm text-emerald-700">{s.ok}</p> : null;

export function ProfileForm({ name, email, username, role }: { name: string; email?: string; username: string; role: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateProfile, undefined);
  return (
    <form action={action} className="space-y-4 text-sm text-muted">
      <p>
        Signed in as <b className="text-text">@{username}</b> · <span className="capitalize">{role}</span>
      </p>
      <label className="block">
        Display name
        <input name="name" defaultValue={name} required className="admin-input mt-1.5" />
        <span className="mt-1 block text-xs text-subtle">Used as the default author on new articles and in the activity log.</span>
      </label>
      <label className="block">
        Email <span className="text-subtle">(optional)</span>
        <input name="email" type="email" defaultValue={email} className="admin-input mt-1.5" />
      </label>
      <Msg s={state} />
      <button disabled={pending} className="admin-btn">
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(changeOwnPassword, undefined);
  const [signingOut, start] = useTransition();
  return (
    <form action={action} className="space-y-4 text-sm text-muted">
      <label className="block">
        Current password
        <input name="current" type="password" required autoComplete="current-password" className="admin-input mt-1.5" />
      </label>
      <label className="block">
        New password
        <input name="next" type="password" required minLength={10} autoComplete="new-password" className="admin-input mt-1.5" />
        <span className="mt-1 block text-xs text-subtle">At least 10 characters.</span>
      </label>
      <label className="block">
        Confirm new password
        <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className="admin-input mt-1.5" />
      </label>
      <Msg s={state} />
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="admin-btn">
          {pending ? "Saving…" : "Change password"}
        </button>
        <button type="button" disabled={signingOut} onClick={() => start(() => signOutEverywhere())} className="text-sm text-muted hover:text-text">
          {signingOut ? "Signing out…" : "Sign out of all other devices"}
        </button>
      </div>
    </form>
  );
}

export function NotificationPrefsForm({ kinds, prefs }: { kinds: { kind: string; label: string; hint: string }[]; prefs: Record<string, boolean | undefined> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveNotificationPrefs, undefined);
  return (
    <form action={action} className="space-y-4 text-sm">
      {kinds.map((k) => (
        <label key={k.kind} className="flex items-start gap-3">
          <input type="checkbox" name={k.kind} defaultChecked={prefs[k.kind] !== false} className="mt-1 h-4 w-4 accent-[#0b6bde]" />
          <span>
            <span className="block font-medium text-text">{k.label}</span>
            <span className="block text-xs text-subtle">{k.hint}</span>
          </span>
        </label>
      ))}
      <Msg s={state} />
      <button disabled={pending} className="admin-btn">
        {pending ? "Saving…" : "Save preferences"}
      </button>
      <p className="text-xs text-subtle">Notifications appear in the admin panel (the bell in the sidebar).</p>
    </form>
  );
}

type Note = { id: string; at: string; text: string; href?: string; read: boolean };

export function NotificationList({ items }: { items: Note[] }) {
  const [pending, start] = useTransition();
  const unread = items.filter((n) => !n.read).length;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-muted">{unread ? `${unread} unread` : "All caught up"}</p>
        {unread > 0 && (
          <button disabled={pending} onClick={() => start(() => markNotificationsRead())} className="text-sm text-lime hover:underline">
            Mark all as read
          </button>
        )}
      </div>
      {items.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
          {items.map((n) => (
            <li key={n.id} className={`flex items-start gap-3 px-4 py-3 text-sm ${n.read ? "" : "bg-[#f4f8fe]"}`}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-[#0b6bde]"}`} />
              <div className="min-w-0 flex-1">
                {n.href ? (
                  <Link href={n.href} onClick={() => !n.read && start(() => markNotificationsRead(n.id))} className="text-text hover:text-lime">
                    {n.text}
                  </Link>
                ) : (
                  <p className="text-text">{n.text}</p>
                )}
                <p className="text-xs text-subtle">{new Date(n.at).toLocaleString()}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-line bg-panel p-6 text-center text-sm text-muted">No notifications yet.</p>
      )}
    </div>
  );
}
