import { buildLlmsFullTxt } from "@/lib/server/llms";

/** /llms-full.txt — every published, indexable article as Markdown. */
export async function GET() {
  return new Response(await buildLlmsFullTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}
