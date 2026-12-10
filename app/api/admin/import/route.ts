import { NextResponse } from "next/server";
import { BriefSchema } from "@/lib/ai-schemas";
import { logActivity } from "@/lib/server/activity";
import { acquire, AiError } from "@/lib/server/ai/client";
import { generateArticle } from "@/lib/server/ai/tasks";
import { guardApi, isResponse, zodMessage } from "@/lib/server/api-guard";
import { importDocument, ImportError, MAX_IMPORT_BYTES } from "@/lib/server/doc-import";

const recent = new Map<string, number[]>();

/**
 * POST /api/admin/import  multipart: file, mode ("original" | "optimise"), keyword?, articleId?
 * Returns the extracted article for review in the editor. Nothing is saved as an article here.
 */
export async function POST(req: Request) {
  const user = await guardApi(req, "articles.create");
  if (isResponse(user)) return user;
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_IMPORT_BYTES + 100_000) return NextResponse.json({ error: "Files can be up to 10 MB." }, { status: 413 });

  const now = Date.now();
  const r = (recent.get(user.id) ?? []).filter((t) => now - t < 60_000);
  if (r.length >= 10) return NextResponse.json({ error: "Too many imports. Wait a minute." }, { status: 429 });
  recent.set(user.id, [...r, now]);

  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return NextResponse.json({ error: "Upload a file." }, { status: 400 });
  }
  const file = fd.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to import." }, { status: 400 });
  if (file.size > MAX_IMPORT_BYTES) return NextResponse.json({ error: "Files can be up to 10 MB." }, { status: 413 });
  const mode = fd.get("mode") === "optimise" ? "optimise" : "original";
  const articleId = String(fd.get("articleId") ?? "").slice(0, 100) || null;

  try {
    const doc = await importDocument(file.name.slice(0, 200), Buffer.from(await file.arrayBuffer()));
    await logActivity(user, { action: "article.import", targetType: "article", targetId: articleId ?? undefined, targetTitle: doc.title, detail: `${file.name} (${mode})` });
    if (mode === "original") return NextResponse.json({ import: doc });

    const brief = BriefSchema.safeParse({
      topic: doc.title,
      primaryKeyword: String(fd.get("keyword") ?? ""),
      instructions: String(fd.get("instructions") ?? ""),
      wordCount: 900,
    });
    if (!brief.success) return NextResponse.json({ error: zodMessage(brief.error) }, { status: 400 });
    const source = `TITLE: ${doc.title}\n\n${doc.html}${doc.faq.length ? `\n\nFAQ:\n${doc.faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n")}` : ""}`.slice(0, 60_000);
    let release: (() => void) | undefined;
    try {
      release = await acquire(user, "import_optimise", { source });
      const ai = await generateArticle(user, { task: "article", brief: brief.data, articleId }, source);
      return NextResponse.json({ import: doc, ai });
    } finally {
      release?.();
    }
  } catch (e) {
    if (e instanceof ImportError || e instanceof AiError) return NextResponse.json({ error: e.message }, { status: e instanceof AiError ? e.status : 400 });
    console.error("import route failed", e);
    return NextResponse.json({ error: "The document couldn't be imported." }, { status: 500 });
  }
}
