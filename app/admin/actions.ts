"use server";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/server/activity";
import { authConfigured, getCurrentUser, rateLimited, SESSION_COOKIE, setSessionCookie } from "@/lib/server/admin-auth";
import { countUsers, createUser, findUserWithSecret, updateUser, verifyPassword } from "@/lib/server/users";

export type FormState = { error?: string; ok?: string } | undefined;

const envPasswordMatches = (pw: string) => {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const h = (s: string) => createHmac("sha256", "cmp").update(s).digest();
  return timingSafeEqual(h(pw), h(expected));
};

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  if (!authConfigured()) return { error: "Admin is disabled: set ADMIN_SECRET (32+ characters) on the server." };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
  if (rateLimited(ip)) return { error: "Too many attempts. Try again in 15 minutes." };

  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  // First run: no accounts yet -> "admin" + ADMIN_PASSWORD creates the owner account.
  if ((await countUsers()) === 0) {
    if (username !== "admin" || !envPasswordMatches(password))
      return { error: "No accounts yet. Sign in as “admin” with the ADMIN_PASSWORD from the server environment." };
    const owner = await createUser({ username: "admin", name: "Admin", role: "admin", password });
    await setSessionCookie(owner.id, owner.sessionVersion);
    await logActivity(owner, { action: "session.login", targetType: "session", detail: "Created the first admin account" });
    redirect("/admin/settings/profile?welcome=1");
  }

  const user = await findUserWithSecret(username);
  const ok = user && !user.disabled && (await verifyPassword(password, user.passwordHash));
  if (!ok) return { error: user?.disabled ? "This account is disabled." : "Incorrect username or password." };
  await setSessionCookie(user.id, user.sessionVersion);
  await updateUser(user.id, { lastLoginAt: new Date().toISOString() });
  await logActivity(user, { action: "session.login", targetType: "session" });
  redirect("/admin");
}

export async function logout() {
  const user = await getCurrentUser();
  if (user) await logActivity(user, { action: "session.logout", targetType: "session" });
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}
