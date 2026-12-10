import { buildLlmsTxt } from "@/lib/server/llms";

/** /llms.txt — Markdown index of public content; refreshed with the article cache. */
export async function GET() {
  return new Response(await buildLlmsTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}
