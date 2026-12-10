import "server-only";
import { htmlToText, isLive, postId, type Post } from "@/lib/blog";
import { listAllPosts } from "@/lib/server/blog-store";

// Originality checks.
// Internal: compares the draft against every other live Secure 97 article using 5-word phrase
// overlap (shingles). It's a measured overlap, not a guess, and it's only as good as that method:
// it catches copied or lightly edited passages, not reworded ideas.
// External (optional): PLAGIARISM_API_KEY enables a third-party web check. Only a score the
// provider actually returns is shown; nothing is estimated or invented.

const SHINGLE = 5;
const FLAG_AT = 0.3; // share of a paragraph's phrases found in one other article

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

function shingles(text: string): string[] {
  const w = words(text);
  const out: string[] = [];
  for (let i = 0; i + SHINGLE <= w.length; i++) out.push(w.slice(i, i + SHINGLE).join(" "));
  return out;
}

/** Paragraph-level blocks of an article (p, li, blockquote, td, figcaption), with enough words to compare. */
export function blocksOf(html: string): string[] {
  return [...html.matchAll(/<(p|li|blockquote|td|th|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => htmlToText(m[2]))
    .filter((t) => words(t).length >= 12);
}

const articleText = (p: Post) => htmlToText(p.content ?? p.body.map((b) => ("text" in b ? b.text : "items" in b ? b.items.join(" ") : "")).join(" "));
const norm = (s?: string) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const jaccard = (a: string, b: string) => {
  const A = new Set(words(a));
  const B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / (A.size + B.size - n);
};

export type FlaggedBlock = { text: string; overlap: number; matchTitle: string; matchSlug: string; phrases: string[] };
export type OriginalityReport = {
  checkedAt: string;
  comparedWith: number;
  internal: { overlap: number; status: "clear" | "minor" | "review"; flagged: FlaggedBlock[] };
  metadata: { field: string; value: string; matchTitle: string; similarity: number }[];
  external: null | { provider: string; score: number | null; matches: { url: string; score?: number }[]; message?: string };
  suggestions: string[];
};

export async function checkOriginality(input: {
  id?: string | null;
  title: string;
  html: string;
  metaTitle?: string;
  metaDescription?: string;
  external?: boolean;
}): Promise<OriginalityReport> {
  const others = (await listAllPosts()).filter((p) => isLive(p) && postId(p) !== input.id);

  // index: shingle -> article indexes
  const index = new Map<string, Set<number>>();
  others.forEach((p, i) => {
    for (const s of shingles(`${p.title} ${articleText(p)} ${(p.enrichment?.faq ?? []).map((f) => `${f.q} ${f.a}`).join(" ")}`)) {
      let set = index.get(s);
      if (!set) index.set(s, (set = new Set()));
      set.add(i);
    }
  });

  const all = shingles(htmlToText(input.html));
  const found = all.filter((s) => index.has(s)).length;
  const overlap = all.length ? found / all.length : 0;

  const flagged: FlaggedBlock[] = [];
  for (const text of blocksOf(input.html)) {
    const sh = shingles(text);
    if (!sh.length) continue;
    const hits = new Map<number, string[]>();
    for (const s of sh) for (const i of index.get(s) ?? []) (hits.get(i) ?? hits.set(i, []).get(i)!).push(s);
    let best = -1;
    let bestHits: string[] = [];
    for (const [i, h] of hits) if (h.length > bestHits.length) [best, bestHits] = [i, h];
    const ratio = bestHits.length / sh.length;
    if (best >= 0 && ratio >= FLAG_AT && bestHits.length >= 3) {
      flagged.push({ text, overlap: Math.round(ratio * 100) / 100, matchTitle: others[best].title, matchSlug: others[best].slug, phrases: [...new Set(bestHits)].slice(0, 8) });
    }
  }

  const metadata: OriginalityReport["metadata"] = [];
  for (const p of others) {
    const t = jaccard(input.title, p.title);
    if (norm(input.title) && (norm(input.title) === norm(p.title) || t >= 0.75)) metadata.push({ field: "Title", value: input.title, matchTitle: p.title, similarity: Math.round(t * 100) / 100 });
    const mt = input.metaTitle || input.title;
    const pmt = p.seo?.title || p.title;
    if (mt !== input.title && norm(mt) && jaccard(mt, pmt) >= 0.75) metadata.push({ field: "SEO title", value: mt, matchTitle: p.title, similarity: Math.round(jaccard(mt, pmt) * 100) / 100 });
    if (input.metaDescription && p.seo?.description) {
      const d = jaccard(input.metaDescription, p.seo.description);
      if (d >= 0.6) metadata.push({ field: "Meta description", value: input.metaDescription, matchTitle: p.title, similarity: Math.round(d * 100) / 100 });
    }
  }

  const status: OriginalityReport["internal"]["status"] = flagged.length || overlap >= 0.15 ? "review" : overlap >= 0.05 ? "minor" : "clear";
  const suggestions: string[] = [];
  if (flagged.length) suggestions.push(`Rewrite the ${flagged.length} flagged passage${flagged.length > 1 ? "s" : ""} in fresh words, or link to the existing article instead of repeating it.`);
  if (metadata.some((m) => m.field === "Title")) suggestions.push("Give this article a distinct title so it doesn't compete with an existing page in search.");
  if (metadata.some((m) => m.field !== "Title")) suggestions.push("Write unique SEO metadata; near-identical titles and descriptions confuse search engines.");
  if (status === "minor") suggestions.push("Some stock phrases are shared with other articles. That's normal in small doses; vary the wording where it reads repetitive.");
  if (!suggestions.length) suggestions.push("No meaningful overlap with other Secure 97 articles. Add your own examples and up-to-date sources to keep it that way.");
  if (!input.external) suggestions.push("The internal check doesn't cover the wider web. Run the external check (if configured) before publishing important pages.");

  const external = input.external ? await externalCheck(input.title, htmlToText(input.html)) : null;
  if (external?.score != null && external.score >= 15) suggestions.push("The external check found similar text on the web. Review the matching URLs and rewrite or cite those passages.");

  return {
    checkedAt: new Date().toISOString(),
    comparedWith: others.length,
    internal: { overlap: Math.round(overlap * 1000) / 1000, status, flagged: flagged.slice(0, 20) },
    metadata: metadata.slice(0, 10),
    external,
    suggestions,
  };
}

export const externalCheckConfigured = () => !!process.env.PLAGIARISM_API_KEY?.trim();

/**
 * Optional third-party check. Defaults to Originality.ai's plagiarism scan endpoint;
 * PLAGIARISM_API_URL can point at another version of it. The response is parsed defensively:
 * if no score can be read, none is shown.
 */
async function externalCheck(title: string, text: string): Promise<NonNullable<OriginalityReport["external"]>> {
  const provider = "Originality.ai";
  if (!externalCheckConfigured()) return { provider, score: null, matches: [], message: "No external plagiarism API is configured (PLAGIARISM_API_KEY)." };
  const url = process.env.PLAGIARISM_API_URL?.trim() || "https://api.originality.ai/api/v1/scan/plag";
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "X-OAI-API-KEY": process.env.PLAGIARISM_API_KEY!.trim(), Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.slice(0, 200), content: text.slice(0, 100_000) }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) return { provider, score: null, matches: [], message: `The plagiarism API answered ${res.status}${typeof body?.error === "string" ? `: ${body.error}` : ""}.` };
    const rawScore = body?.total_text_score ?? body?.score ?? (body?.plagiarism as Record<string, unknown> | undefined)?.score;
    const n = typeof rawScore === "number" ? rawScore : typeof rawScore === "string" ? Number.parseFloat(rawScore) : NaN;
    const matches: { url: string; score?: number }[] = [];
    const results = Array.isArray(body?.results) ? (body!.results as Record<string, unknown>[]) : [];
    for (const r of results) {
      for (const s of Array.isArray(r.scores) ? (r.scores as Record<string, unknown>[]) : [r]) {
        if (typeof s.url === "string" && /^https?:\/\//.test(s.url)) matches.push({ url: s.url, ...(typeof s.score === "number" && { score: s.score }) });
      }
    }
    const unique = [...new Map(matches.map((m) => [m.url, m])).values()].slice(0, 15);
    return Number.isFinite(n)
      ? { provider, score: Math.max(0, Math.min(100, n)), matches: unique }
      : { provider, score: null, matches: unique, message: "The plagiarism API answered, but no similarity score could be read from its response." };
  } catch (e) {
    return { provider, score: null, matches: [], message: `External check failed: ${(e as Error).message}` };
  }
}
