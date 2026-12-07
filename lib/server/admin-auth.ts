import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import type { Post } from "@/lib/blog";
import { getUser, type PublicUser, type Role } from "@/lib/server/users";

// Multi-user auth. Accounts live in the "admins" collection (lib/server/users.ts).
// Session cookie = "<userId>:<sessionVersion>:<expiry>.<hmac>"; bumping sessionVersion revokes it.
// Env: ADMIN_SECRET (>= 32 chars, required in production). ADMIN_PASSWORD is only used
// to create the first account (username "admin") when no accounts exist yet.
export const SESSION_COOKIE = "admin_session";
export const TTL_SECONDS = 8 * 60 * 60;

function secret(): string | null {
  const s = process.env.ADMIN_SECRET ?? (process.env.NODE_ENV !== "production" ? `dev-${process.env.ADMIN_PASSWORD ?? "securr97"}` : "");
  if (process.env.NODE_ENV === "production" && s.length < 32) return null;
  return s;
}

const sign = (payload: string, key: string) => createHmac("sha256", key).update(payload).digest("base64url");

function safeEqual(a: string, b: string) {
  const ha = createHmac("sha256", "cmp").update(a).digest();
  const hb = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export const authConfigured = () => secret() !== null;

export function createSessionToken(userId: string, sessionVersion: number) {
  const key = secret()!;
  const payload = `${userId}:${sessionVersion}:${Math.floor(Date.now() / 1000) + TTL_SECONDS}`;
  return { token: `${payload}.${sign(payload, key)}`, maxAge: TTL_SECONDS };
}

export async function setSessionCookie(userId: string, sessionVersion: number) {
  const { token, maxAge } = createSessionToken(userId, sessionVersion);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

/** The signed-in, enabled user for this request, or null. Memoized per request. */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  await connection(); // request-time only: reads cookies + current time
  const key = secret();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!key || !token) return null;
  const dot = token.lastIndexOf(".");
  const payload = token.slice(0, dot);
  if (dot < 0 || !safeEqual(token.slice(dot + 1), sign(payload, key))) return null;
  const [id, sv, exp] = payload.split(":");
  if (!id || Number(exp) <= Date.now() / 1000) return null;
  const user = await getUser(id);
  if (!user || user.disabled || user.sessionVersion !== Number(sv)) return null;
  return user;
});

export const isAdmin = async () => !!(await getCurrentUser());

// ---------- permissions ----------

export type Permission =
  | "articles.create"
  | "articles.editAny"
  | "articles.publish"
  | "articles.delete"
  | "media.upload"
  | "media.manage"
  | "seo.manage"
  | "activity.view"
  | "team.manage";

const RANK: Record<Role, number> = { author: 1, editor: 2, admin: 3 };
const NEEDS: Record<Permission, Role> = {
  "articles.create": "author",
  "media.upload": "author",
  "articles.editAny": "editor",
  "articles.publish": "editor",
  "articles.delete": "editor",
  "media.manage": "editor",
  "seo.manage": "editor",
  "activity.view": "editor",
  "team.manage": "admin",
};

export const can = (user: Pick<PublicUser, "role"> | null | undefined, perm: Permission) => !!user && RANK[user.role] >= RANK[NEEDS[perm]];

/** Can this user change this article's content? Authors: only their own drafts. */
export function canEditPost(user: Pick<PublicUser, "id" | "role">, post: Post | null) {
  if (!post) return can(user, "articles.create");
  if (can(user, "articles.editAny")) return true;
  return post.authorId === user.id && (post.status ?? "published") === "draft";
}

/** For pages: signed-in user (optionally with a permission), else redirect. */
export async function requireUser(perm?: Permission): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (perm && !can(user, perm)) redirect("/admin?denied=1");
  return user;
}

/** Back-compat alias used by older pages. */
export const requireAdmin = () => requireUser();

export class NotAllowedError extends Error {}
/** For server actions: throws if not signed in or lacking the permission. */
export async function assertUser(perm?: Permission): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) throw new NotAllowedError("Your session has expired. Sign in again.");
  if (perm && !can(user, perm)) throw new NotAllowedError("You don't have permission to do that.");
  return user;
}

// Login rate limit: 10 attempts / 15 min per IP (in-memory; per process).
const attempts = new Map<string, { n: number; reset: number }>();
export function rateLimited(ip: string) {
  const now = Date.now();
  const e = attempts.get(ip);
  if (!e || e.reset < now) {
    attempts.set(ip, { n: 1, reset: now + 15 * 60_000 });
    return false;
  }
  e.n += 1;
  return e.n > 10;
}
