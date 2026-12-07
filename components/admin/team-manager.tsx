"use client";

import { useActionState, useState, useTransition } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { addMember, resetMemberPassword, updateMember, type ActionState } from "@/app/admin/team-actions";
import { Dialog } from "./editor/menu";

type Member = { id: string; username: string; name: string; email?: string; role: "admin" | "editor" | "author"; disabled?: boolean; lastLoginAt?: string; createdAt: string };
type RoleInfo = Record<Member["role"], string>;

/** Random 14-char password for "generate" buttons (shown once, shared privately). */
function genPassword() {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const a = new Uint32Array(14);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join("");
}

export function TeamManager({ members, meId, roleInfo }: { members: Member[]; meId: string; roleInfo: RoleInfo }) {
  const [state, action, adding] = useActionState<ActionState, FormData>(addMember, undefined);
  const [msg, setMsg] = useState<ActionState>(undefined);
  const [pending, start] = useTransition();
  const [resetFor, setResetFor] = useState<Member | null>(null);
  const [newPw, setNewPw] = useState("");
  const [addPw, setAddPw] = useState("");

  const run = (p: Promise<ActionState>) => start(async () => setMsg(await p));

  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_380px]">
      <div className="min-w-0 space-y-3">
        {msg?.error && <p className="rounded-xl bg-[#fdecea] p-3 text-sm text-[#b42318]">{msg.error}</p>}
        {msg?.ok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{msg.ok}</p>}
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f7f8f9] text-xs uppercase tracking-wider text-subtle">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Last sign-in</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className={`border-t border-line ${m.disabled ? "opacity-55" : ""}`}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-text">
                      {m.name} {m.id === meId && <span className="text-xs font-normal text-subtle">(you)</span>}
                    </p>
                    <p className="text-xs text-subtle">
                      @{m.username}
                      {m.email && ` · ${m.email}`}
                      {m.disabled && " · disabled"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Role for ${m.name}`}
                      value={m.role}
                      disabled={pending || m.id === meId}
                      onChange={(e) => run(updateMember(m.id, { role: e.target.value as Member["role"] }))}
                      className="admin-input h-9 w-auto py-1 capitalize"
                    >
                      {(Object.keys(roleInfo) as Member["role"][]).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">{m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleString() : "Never"}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-3 whitespace-nowrap text-xs">
                      <button
                        type="button"
                        className="flex items-center gap-1 text-muted hover:text-text"
                        onClick={() => {
                          setNewPw(genPassword());
                          setResetFor(m);
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Reset password
                      </button>
                      {m.id !== meId && (
                        <button type="button" disabled={pending} className={m.disabled ? "text-lime hover:underline" : "text-orange hover:underline"} onClick={() => run(updateMember(m.id, { disabled: !m.disabled }))}>
                          {m.disabled ? "Enable" : "Disable"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="text-sm font-semibold text-text">What each role can do</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            {(Object.entries(roleInfo) as [Member["role"], string][]).map(([r, info]) => (
              <li key={r}>
                <span className="font-medium capitalize text-text">{r}</span> — {info}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <form action={action} className="h-fit space-y-4 rounded-2xl border border-line bg-panel p-5 text-sm text-muted">
        <h2 className="flex items-center gap-2 text-base font-semibold text-text">
          <UserPlus className="h-5 w-5" /> Add team member
        </h2>
        <label className="block">
          Name
          <input name="name" required className="admin-input mt-1.5" />
        </label>
        <label className="block">
          Username
          <input name="username" required pattern="[a-z0-9][a-z0-9._\-]{2,31}" title="3–32 lowercase letters, numbers, dot, dash or underscore" className="admin-input mt-1.5" />
        </label>
        <label className="block">
          Email <span className="text-subtle">(optional)</span>
          <input name="email" type="email" className="admin-input mt-1.5" />
        </label>
        <label className="block">
          Role
          <select name="role" defaultValue="author" className="admin-input mt-1.5 capitalize">
            {(Object.keys(roleInfo) as Member["role"][]).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Temporary password
          <span className="mt-1.5 flex gap-2">
            <input name="password" required minLength={10} value={addPw} onChange={(e) => setAddPw(e.target.value)} className="admin-input font-mono" />
            <button type="button" className="admin-btn-ghost shrink-0 text-xs" onClick={() => setAddPw(genPassword())}>
              Generate
            </button>
          </span>
          <span className="mt-1 block text-xs text-subtle">At least 10 characters. Ask them to change it under Profile &amp; password.</span>
        </label>
        {state?.error && <p className="text-[#b42318]">{state.error}</p>}
        {state?.ok && <p className="text-emerald-700">{state.ok}</p>}
        <button disabled={adding} className="admin-btn w-full">
          {adding ? "Adding…" : "Add member"}
        </button>
      </form>

      {resetFor && (
        <Dialog title={`Reset password for ${resetFor.name}`} onClose={() => setResetFor(null)}>
          <p className="mb-3 text-sm text-muted">They’ll be signed out everywhere. Share the new password with them privately.</p>
          <div className="flex gap-2">
            <input value={newPw} onChange={(e) => setNewPw(e.target.value)} className="admin-input font-mono" aria-label="New password" />
            <button type="button" className="admin-btn-ghost shrink-0 text-xs" onClick={() => setNewPw(genPassword())}>
              Generate
            </button>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              className="admin-btn"
              disabled={pending || newPw.length < 10}
              onClick={() => {
                const m = resetFor;
                setResetFor(null);
                run(resetMemberPassword(m.id, newPw));
              }}
            >
              Reset password
            </button>
            <button type="button" className="admin-btn-ghost" onClick={() => navigator.clipboard.writeText(newPw)}>
              Copy
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
