import { NextResponse } from "next/server";
import { AiRequestSchema } from "@/lib/ai-schemas";
import { acquire, AiError } from "@/lib/server/ai/client";
import { runTask } from "@/lib/server/ai/tasks";
import { guardApi, isResponse, zodMessage } from "@/lib/server/api-guard";

// POST /api/admin/ai  { task, ... }  → structured, schema-validated JSON.
// Admin session required (any role that can write articles). Nothing here saves or publishes:
// results go back to the editor, where a person reviews and accepts them.
export async function POST(req: Request) {
  const user = await guardApi(req, "articles.create");
  if (isResponse(user)) return user;

  const raw = await req.text();
  if (raw.length > 200_000) return NextResponse.json({ error: "Request too large." }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const parsed = AiRequestSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });

  let release: (() => void) | undefined;
  try {
    release = await acquire(user, parsed.data.task, parsed.data);
    const result = await runTask(user, parsed.data);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof AiError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("ai route failed", e);
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
  } finally {
    release?.();
  }
}
