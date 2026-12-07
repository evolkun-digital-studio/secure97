import { promises as fs } from "node:fs";
import path from "node:path";
import { readUpload } from "@/lib/server/media-store";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

// Serves admin uploads from MongoDB GridFS, falling back to legacy files in data/uploads.
export async function GET(_: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const match = /^[a-z0-9-]+\.(jpg|png|webp|gif)$/.exec(file);
  if (!match) return new Response("Not found", { status: 404 });
  let data: Uint8Array<ArrayBuffer> | null = null;
  const stored = await readUpload(file);
  if (stored) data = new Uint8Array(stored.data);
  else {
    try {
      data = new Uint8Array(await fs.readFile(path.join(process.cwd(), "data", "uploads", file)));
    } catch {}
  }
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": TYPES[match[1]],
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
