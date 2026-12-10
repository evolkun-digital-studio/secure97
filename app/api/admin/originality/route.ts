import { NextResponse } from "next/server";
import { z } from "zod";
import { guardApi, isResponse, zodMessage } from "@/lib/server/api-guard";
import { checkOriginality } from "@/lib/server/originality";

const Body = z.object({
  id: z.string().max(100).nullish(),
  title: z.string().max(300).default(""),
  html: z.string().max(300_000),
  metaTitle: z.string().max(300).optional(),
  metaDescription: z.string().max(500).optional(),
  external: z.boolean().default(false),
});

// last external check per user, to keep paid API calls deliberate
const lastExternal = new Map<string, number>();

/** POST /api/admin/originality — internal duplicate check, plus the external check on request. */
export async function POST(req: Request) {
  const user = await guardApi(req, "articles.create");
  if (isResponse(user)) return user;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  if (parsed.data.external) {
    const last = lastExternal.get(user.id) ?? 0;
    if (Date.now() - last < 30_000) return NextResponse.json({ error: "Wait 30 seconds between external plagiarism checks." }, { status: 429 });
    lastExternal.set(user.id, Date.now());
  }
  try {
    return NextResponse.json(await checkOriginality(parsed.data));
  } catch (e) {
    console.error("originality check failed", e);
    return NextResponse.json({ error: "The originality check failed. Try again." }, { status: 500 });
  }
}
