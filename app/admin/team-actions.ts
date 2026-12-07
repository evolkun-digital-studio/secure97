"use server";

import { revalidatePath } from "next/cache";
import { logActivity, markRead, notify, setPreferences, NOTIFICATION_KINDS } from "@/lib/server/activity";
import { assertUser, setSessionCookie } from "@/lib/server/admin-auth";
import {
  bumpSession,
  countActiveAdmins,
  createUser,
  findUserWithSecret,
  getUser,
  getUserWithSecret,
  passwordProblem,
  ROLES,
  setPassword,
  updateUser,
  USERNAME_RE,
  verifyPassword,
  type Role,
} from "@/lib/server/users";

export type ActionState = { error?: string; ok?: string } | undefined;
const fail = (e: unknown): ActionState => ({ error: (e as Error).message });
const s = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- team (admins only) ----------

export async function addMember(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const me = await assertUser("team.manage");
    const username = s(fd, "username", 32).toLowerCase();
    const name = s(fd, "name", 100);
    const email = s(fd, "email", 200);
    const role = s(fd, "role") as Role;
    const password = String(fd.get("password") ?? "");
    if (!USERNAME_RE.test(username)) return { error: "Username: 3–32 characters, lowercase letters, numbers, dot, dash or underscore." };
    if (!name) return { error: "Name is required." };
    if (email && !EMAIL_RE.test(email)) return { error: "That email doesn't look right." };
    if (!ROLES.includes(role)) return { error: "Pick a role." };
    const pw = passwordProblem(password);
    if (pw) return { error: pw };
    if (await findUserWithSecret(username)) return { error: `The username “${username}” is taken.` };
    const u = await createUser({ username, name, email, role, password });
    await logActivity(me, { action: "user.create", targetType: "user", targetId: u.id, targetTitle: name, detail: role });
    revalidatePath("/admin/team");
    return { ok: `${name} can now sign in as “${username}”. Share the temporary password with them privately.` };
  } catch (e) {
    return fail(e);
  }
}

export async function updateMember(id: string, patch: { role?: Role; disabled?: boolean }): Promise<ActionState> {
  try {
    const me = await assertUser("team.manage");
    const target = await getUser(id);
    if (!target) return { error: "Team member not found." };
    if (id === me.id && (patch.disabled || (patch.role && patch.role !== "admin")))
      return { error: "You can't demote or disable your own account. Ask another admin." };
    const losesAdmin = target.role === "admin" && !target.disabled && (patch.disabled || (patch.role && patch.role !== "admin"));
    if (losesAdmin && (await countActiveAdmins()) <= 1) return { error: "There must be at least one active admin." };
    if (patch.role && !ROLES.includes(patch.role)) return { error: "Unknown role." };
    await updateUser(id, { ...(patch.role && { role: patch.role }), ...(patch.disabled !== undefined && { disabled: patch.disabled }) });
    if (patch.disabled) await bumpSession(id); // sign them out now
    await logActivity(me, {
      action: "user.update",
      targetType: "user",
      targetId: id,
      targetTitle: target.name,
      detail: patch.role ? `role → ${patch.role}` : patch.disabled ? "disabled" : "enabled",
    });
    if (patch.role) await notify({ userIds: [id] }, { kind: "team", text: `${me.name} changed your role to ${patch.role}.` });
    revalidatePath("/admin/team");
    return { ok: "Saved." };
  } catch (e) {
    return fail(e);
  }
}

export async function resetMemberPassword(id: string, password: string): Promise<ActionState> {
  try {
    const me = await assertUser("team.manage");
    const target = await getUser(id);
    if (!target) return { error: "Team member not found." };
    const pw = passwordProblem(password);
    if (pw) return { error: pw };
    const sv = await setPassword(id, password);
    if (id === me.id) await setSessionCookie(id, sv);
    await logActivity(me, { action: "user.reset_password", targetType: "user", targetId: id, targetTitle: target.name });
    if (id !== me.id) await notify({ userIds: [id] }, { kind: "team", text: `${me.name} reset your password.` });
    return { ok: `Password reset. ${target.name} has been signed out everywhere.` };
  } catch (e) {
    return fail(e);
  }
}

// ---------- my profile ----------

export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const me = await assertUser();
    const name = s(fd, "name", 100);
    const email = s(fd, "email", 200);
    if (!name) return { error: "Name is required." };
    if (email && !EMAIL_RE.test(email)) return { error: "That email doesn't look right." };
    await updateUser(me.id, { name, email });
    await logActivity({ ...me, name }, { action: "user.profile", targetType: "user", targetId: me.id, targetTitle: name });
    revalidatePath("/admin", "layout");
    return { ok: "Profile saved." };
  } catch (e) {
    return fail(e);
  }
}

export async function changeOwnPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const me = await assertUser();
    const current = String(fd.get("current") ?? "");
    const next = String(fd.get("next") ?? "");
    if (next !== String(fd.get("confirm") ?? "")) return { error: "The new passwords don't match." };
    const pw = passwordProblem(next);
    if (pw) return { error: pw };
    const full = await getUserWithSecret(me.id);
    if (!full || !(await verifyPassword(current, full.passwordHash))) return { error: "Your current password is incorrect." };
    const sv = await setPassword(me.id, next);
    await setSessionCookie(me.id, sv); // keep this browser signed in; others are signed out
    await logActivity(me, { action: "user.password", targetType: "user", targetId: me.id, targetTitle: me.name });
    return { ok: "Password changed. Other devices have been signed out." };
  } catch (e) {
    return fail(e);
  }
}

export async function signOutEverywhere() {
  const me = await assertUser();
  await bumpSession(me.id);
  const u = await getUser(me.id);
  await setSessionCookie(me.id, u!.sessionVersion);
}

// ---------- notifications ----------

export async function saveNotificationPrefs(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const me = await assertUser();
    await setPreferences(me.id, Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k.kind, fd.get(k.kind) === "on"])));
    return { ok: "Preferences saved." };
  } catch (e) {
    return fail(e);
  }
}

export async function markNotificationsRead(id?: string) {
  const me = await assertUser();
  await markRead(me.id, id);
  revalidatePath("/admin", "layout");
}
