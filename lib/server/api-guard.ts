import "server-only";
import { NextResponse } from "next/server";
import { can, getCurrentUser, type Permission } from "@/lib/server/admin-auth";
import type { PublicUser } from "@/lib/server/users";

/**
 * Auth for admin API routes: same-origin requests only (CSRF), a signed-in enabled account
 * from the existing admin session, and the given permission. Returns the user or an error response.
 */
export async function guardApi(req: Request, perm: Permission): Promise<PublicUser | NextResponse> {
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {}
      if (!host || originHost !== host) return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
    }
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  if (!can(user, perm)) return NextResponse.json({ error: "You don't have permission to do that." }, { status: 403 });
  return user;
}

export const isResponse = (x: unknown): x is NextResponse => x instanceof NextResponse;

/** Readable first message from a zod error. */
export function zodMessage(e: { issues: { path: PropertyKey[]; message: string }[] }) {
  const i = e.issues[0];
  return i ? `${i.path.length ? `${i.path.join(".")}: ` : ""}${i.message}` : "Invalid request.";
}
