import "server-only";
import sharp from "sharp";
import {
  AltTextOutputSchema,
  ArticleOutputSchema,
  FaqOutputSchema,
  findStyleIssues,
  HeadingsOutputSchema,
  ImageKeywordsOutputSchema,
  ImageMetadataOutputSchema,
  InternalLinksOutputSchema,
  OptionsOutputSchema,
  OutlineOutputSchema,
  RewriteOutputSchema,
  SeoOutputSchema,
  type AiParsedRequest,
  type AiResponse,
  type ArticleOutput,
  type Brief,
} from "@/lib/ai-schemas";
import { bodyWordCount, escapeHtml, htmlToText, isLive, postId, slugify, WORD_RANGE } from "@/lib/blog";
import { listAllPosts } from "@/lib/server/blog-store";
import { readUpload } from "@/lib/server/media-store";
import { htmlPageToText, safeFetch } from "@/lib/server/safe-fetch";
import { sanitizeArticleHtml } from "@/lib/server/sanitize";
import type { PublicUser } from "@/lib/server/users";
import { AiError, callStructured } from "./client";
import {
  altTextPrompt,
  articlePrompt,
  contextTaskPrompt,
  imageMetadataPrompt,
  lengthFixPrompt,
  outlinePrompt,
  rewritePrompt,
  type Reference,
  type SiteArticle,
} from "./prompts";

type User = Pick<PublicUser, "id" | "name">;
type Req<T extends AiParsedRequest["task"]> = Extract<AiParsedRequest, { task: T }>;

/** Published articles, for internal links and to avoid duplicate angles. */
async function siteArticles(exceptId?: string | null): Promise<SiteArticle[]> {
  const posts = await listAllPosts();
  return posts
    .filter((p) => isLive(p) && postId(p) !== exceptId)
    .map((p) => ({ title: p.title, slug: p.slug, excerpt: p.excerpt, keyword: p.seo?.focusKeyword }));
}

/** Fetches reference URLs as untrusted text. Failures are reported, never fatal. */
async function fetchReferences(urls: string[]): Promise<{ refs: Reference[]; warnings: string[] }> {
  const refs: Reference[] = [];
  const warnings: string[] = [];
  await Promise.all(
    urls.map(async (url) => {
      try {
        const r = await safeFetch(url, { timeoutMs: 8000, maxBytes: 1_500_000, accept: "text/html,text/plain" });
        if (!/text\/(html|plain)|application\/xhtml/.test(r.contentType)) throw new Error("not a web page");
        const raw = r.body.toString("utf8");
        const page = r.contentType.includes("html") ? htmlPageToText(raw, 6000) : { title: url, text: raw.slice(0, 6000) };
        if (page.text.length < 200) throw new Error("almost no readable text");
        refs.push({ url, title: page.title || url, text: page.text });
      } catch (e) {
        warnings.push(`Couldn't read ${url}: ${(e as Error).message}`);
      }
    }),
  );
  return { refs, warnings };
}

const H = (level: 2 | 3, text: string) => `<h${level}>${escapeHtml(text.trim())}</h${level}>`;

/** Builds article HTML from the structured output and sanitizes it. Internal links point only at real slugs. */
function assembleArticle(o: ArticleOutput, validSlugs: Set<string>) {
  const body = [o.introduction, ...o.sections.map((s) => `${H(s.level, s.heading)}${s.html}`), `${H(2, o.conclusion.heading)}${o.conclusion.html}`].join("");
  let html = sanitizeArticleHtml(body.replace(/<h1\b/gi, "<h2").replace(/<\/h1>/gi, "</h2>"));
  // drop links to /blog/<slug> that don't exist (keep the text)
  html = html.replace(/<a\b[^>]*href="\/blog\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/gi, (m, slug: string, text: string) => (validSlugs.has(slug) ? m : text));
  return html;
}

export async function generateArticle(user: User, req: Req<"article">, sourceDocument?: string): Promise<Extract<AiResponse, { task: "article" }> & { warnings: string[] }> {
  const brief: Brief = req.brief;
  const existing = await siteArticles(req.articleId);
  const { refs, warnings } = await fetchReferences(brief.referenceUrls);
  const prompt = articlePrompt(brief, existing, refs, sourceDocument);
  const validSlugs = new Set(existing.map((e) => e.slug));

  let { data, usage } = await callStructured({ user, task: sourceDocument ? "import_optimise" : "article", schema: ArticleOutputSchema, input: prompt, articleId: req.articleId, maxOutputTokens: 9000, timeoutMs: 150_000 });
  let html = assembleArticle(data, validSlugs);
  let words = bodyWordCount(html);

  // one corrective pass if the length is clearly outside the editorial range
  if (words < WORD_RANGE.min * 0.95 || words > WORD_RANGE.max * 1.05) {
    try {
      const fixed = await callStructured({
        user,
        task: "article_length_fix",
        schema: ArticleOutputSchema,
        input: [
          { role: "user", content: prompt },
          { role: "assistant", content: JSON.stringify(data) },
          { role: "user", content: lengthFixPrompt(words, brief.wordCount) },
        ],
        articleId: req.articleId,
        maxOutputTokens: 9000,
        timeoutMs: 150_000,
      });
      const fixedHtml = assembleArticle(fixed.data, validSlugs);
      const fixedWords = bodyWordCount(fixedHtml);
      if (Math.abs(fixedWords - brief.wordCount) < Math.abs(words - brief.wordCount)) {
        data = fixed.data;
        html = fixedHtml;
        words = fixedWords;
      }
      usage = {
        model: usage.model,
        inputTokens: usage.inputTokens + fixed.usage.inputTokens,
        outputTokens: usage.outputTokens + fixed.usage.outputTokens,
        costUsd: usage.costUsd === null || fixed.usage.costUsd === null ? null : usage.costUsd + fixed.usage.costUsd,
      };
    } catch (e) {
      warnings.push(`Length adjustment failed: ${(e as Error).message}`);
    }
  }
  if (words < WORD_RANGE.min || words > WORD_RANGE.max) warnings.push(`The draft has ${words} words, outside ${WORD_RANGE.min}–${WORD_RANGE.max}. Edit it, or use Expand/Shorten on a section.`);

  // only keep citations to URLs the editor actually supplied
  const allowed = new Set(refs.map((r) => r.url));
  const citations = data.citations.filter((c) => allowed.has(c.url));
  if (citations.length < data.citations.length) warnings.push("Removed citations to URLs that weren't in your reference list.");

  const clean = {
    ...data,
    slug: slugify(data.slug || data.title),
    tags: [...new Set(data.tags.map((t) => t.toLowerCase().trim()).filter(Boolean))].slice(0, 8),
    internalLinks: data.internalLinks.filter((l) => validSlugs.has(l.slug.replace(/^\/?blog\//, ""))),
    citations,
    faqs: data.faqs.filter((f) => f.q.trim() && f.a.trim()).slice(0, 8),
    html,
    words,
  };
  const text = [clean.title, clean.metaDescription, htmlToText(html), ...clean.faqs.map((f) => `${f.q} ${f.a}`)].join(" ");
  return { task: "article", data: clean, styleWarnings: findStyleIssues(text), usage, warnings };
}

export async function runTask(user: User, req: AiParsedRequest): Promise<AiResponse & { warnings?: string[] }> {
  switch (req.task) {
    case "article":
      return generateArticle(user, req);
    case "outline": {
      const existing = await siteArticles(req.articleId);
      const r = await callStructured({ user, task: "outline", schema: OutlineOutputSchema, input: outlinePrompt(req.brief, existing), articleId: req.articleId, maxOutputTokens: 2500 });
      return { task: "outline", ...r, styleWarnings: findStyleIssues(r.data.outline.map((o) => o.heading).join(" ")) };
    }
    case "rewrite": {
      const ctx = req.context;
      const r = await callStructured({
        user,
        task: `rewrite:${req.op}`,
        schema: RewriteOutputSchema,
        input: rewritePrompt(req.op, req.selection, req.before, req.after, ctx, req.note),
        articleId: req.articleId,
        maxOutputTokens: 3000,
        timeoutMs: 60_000,
      });
      const html = sanitizeArticleHtml(r.data.html.replace(/<h1\b/gi, "<h2").replace(/<\/h1>/gi, "</h2>"));
      if (!htmlToText(html)) throw new AiError("The model returned an empty rewrite. Try again.", 502);
      return { task: "rewrite", data: { html, note: r.data.note }, usage: r.usage, styleWarnings: findStyleIssues(htmlToText(html)) };
    }
    case "faqs": {
      const r = await callStructured({ user, task: "faqs", schema: FaqOutputSchema, input: contextTaskPrompt("faqs", req.context), articleId: req.articleId, maxOutputTokens: 2500 });
      return { task: "faqs", ...r, styleWarnings: findStyleIssues(r.data.faqs.map((f) => `${f.q} ${f.a}`).join(" ")) };
    }
    case "meta_title":
    case "meta_description": {
      const r = await callStructured({ user, task: req.task, schema: OptionsOutputSchema, input: contextTaskPrompt(req.task, req.context), articleId: req.articleId, maxOutputTokens: 800 });
      return { task: req.task, ...r, styleWarnings: findStyleIssues(r.data.options.join(" ")) };
    }
    case "headings": {
      const ctx = req.context;
      const headings = [...ctx.html.matchAll(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m, i) => `${i}: H${m[1]}: ${htmlToText(m[2])}`);
      if (!headings.length) throw new AiError("The article has no headings yet.", 400);
      const r = await callStructured({ user, task: "headings", schema: HeadingsOutputSchema, input: contextTaskPrompt("headings", ctx, { headings }), articleId: req.articleId, maxOutputTokens: 1500 });
      return { task: "headings", data: { ...r.data, changes: r.data.changes.filter((c) => c.index >= 0 && c.index < headings.length) }, usage: r.usage, styleWarnings: [] };
    }
    case "seo": {
      const r = await callStructured({ user, task: "seo", schema: SeoOutputSchema, input: contextTaskPrompt("seo", req.context), articleId: req.articleId, maxOutputTokens: 2000 });
      return { task: "seo", data: { ...r.data, slug: slugify(r.data.slug) }, usage: r.usage, styleWarnings: findStyleIssues(`${r.data.metaTitle} ${r.data.metaDescription}`) };
    }
    case "image_keywords": {
      const r = await callStructured({ user, task: "image_keywords", schema: ImageKeywordsOutputSchema, input: contextTaskPrompt("image_keywords", req.context), articleId: req.articleId, maxOutputTokens: 800 });
      return { task: "image_keywords", ...r, styleWarnings: [] };
    }
    case "internal_links": {
      const existing = await siteArticles(req.articleId);
      if (!existing.length) throw new AiError("There are no other published articles to link to yet.", 400);
      const r = await callStructured({ user, task: "internal_links", schema: InternalLinksOutputSchema, input: contextTaskPrompt("internal_links", req.context, { existing }), articleId: req.articleId, maxOutputTokens: 1200 });
      const slugs = new Set(existing.map((e) => e.slug));
      return { task: "internal_links", data: { links: r.data.links.map((l) => ({ ...l, slug: l.slug.replace(/^\/?blog\//, "") })).filter((l) => slugs.has(l.slug)) }, usage: r.usage, styleWarnings: [] };
    }
    case "alt_text": {
      const r = await callStructured({ user, task: "alt_text", schema: AltTextOutputSchema, input: altTextPrompt(req.context, req.images), articleId: req.articleId, maxOutputTokens: 1500 });
      return { task: "alt_text", ...r, styleWarnings: [] };
    }
    case "image_metadata": {
      const dataUrl = await imageAsDataUrl(req.src);
      const r = await callStructured({
        user,
        task: "image_metadata",
        schema: ImageMetadataOutputSchema,
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: imageMetadataPrompt(req.context, req.near) },
              { type: "input_image", image_url: dataUrl, detail: "low" },
            ],
          },
        ],
        articleId: req.articleId,
        maxOutputTokens: 800,
        timeoutMs: 60_000,
      });
      const d = r.data;
      return {
        task: "image_metadata",
        data: { ...d, alt: d.decorative ? "" : d.alt.slice(0, 200), filename: slugify(d.filename).slice(0, 60) },
        usage: r.usage,
        styleWarnings: [],
      };
    }
  }
}

/**
 * The image as a small JPEG data URL, so OpenAI never needs to reach our server
 * (local /uploads paths and dev hosts aren't public). Remote URLs go through the SSRF guard.
 */
async function imageAsDataUrl(src: string): Promise<string> {
  let buf: Buffer | null = null;
  const local = /^\/uploads\/([a-z0-9-]+\.(?:jpg|png|webp|gif))$/.exec(src);
  if (local) buf = (await readUpload(local[1]))?.data ?? null;
  else if (/^\/[\w\-./]+\.(jpe?g|png|webp|gif|avif)$/i.test(src) && !src.includes("..")) {
    const { readFile } = await import("node:fs/promises");
    const path = await import("node:path");
    buf = await readFile(path.join(process.cwd(), "public", src)).catch(() => null);
  } else if (/^https:\/\//.test(src)) buf = (await safeFetch(src, { timeoutMs: 10_000, maxBytes: 10_000_000, accept: "image/*" })).body;
  if (!buf) throw new AiError("Couldn't load that image.", 400);
  try {
    const out = await sharp(buf, { limitInputPixels: 80_000_000 }).rotate().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    throw new AiError("That file isn't an image the server can read.", 400);
  }
}
