import { findStyleIssues } from "@/lib/style-guide";
import { bodyWordCount, decodeEntities, htmlToText, WORD_RANGE, type CoverMeta, type PostEditorial, type PostSeo } from "@/lib/blog";
import { isInternalLink } from "@/lib/content";

// Live editorial checklist shown in the article editor (Checks tab).
// Each item says what's wrong and what to do, rather than rolling everything into one score.

export type QLevel = "good" | "warn" | "bad" | "info";
export type QItem = { key: string; label: string; level: QLevel; detail: string; action?: "seo" | "publish" | "checks" | "ai" | "cover" };

export type SiblingMeta = { id: string; title: string; slug: string; seoTitle?: string; description?: string; keyword?: string; live: boolean };

export type QualityInput = {
  id: string | null;
  title: string;
  slug: string;
  excerpt: string;
  html: string;
  cover: string;
  coverMeta?: CoverMeta;
  seo?: PostSeo;
  editorial?: PostEditorial;
  faqCount: number;
  siblings: SiblingMeta[];
  originality?: { status: "clear" | "minor" | "review"; flagged: number; checkedAt: string } | null;
};

const norm = (s?: string) => (s ?? "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const has = (hay: string, kw: string) => !!kw && ` ${norm(hay)} `.includes(` ${norm(kw)} `);
const GAMING = /\b(gaming|gambl\w*|casino|bet|betting|wager\w*|lottery|poker|roulette|blackjack|slots?|odds|jackpot|bonus)\b/i;

export const SEO_SUFFIX = " | Secure 97 Blog";

/** Headings in document order: [level, text]. */
export const headingsOf = (html: string) => [...html.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => [Number(m[1]), htmlToText(m[2])] as const);

export function qualityChecklist(d: QualityInput): QItem[] {
  const out: QItem[] = [];
  const text = htmlToText(d.html);
  const words = bodyWordCount(d.html);
  const kw = d.seo?.focusKeyword?.trim() ?? "";
  const metaTitle = d.seo?.title || d.title;
  const metaDesc = d.seo?.description || d.excerpt;
  const headings = headingsOf(d.html);
  const firstP = htmlToText(/<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(d.html)?.[1] ?? "");
  const hrefs = [...d.html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)].map((m) => decodeEntities(m[1]));
  const imgs = [...d.html.matchAll(/<img\b[^>]*>/gi)].map((m) => ({ alt: decodeEntities(/\balt="([^"]*)"/i.exec(m[0])?.[1] ?? ""), decorative: /data-decorative/i.test(m[0]) }));
  const ed = d.editorial ?? {};

  // --- length
  out.push(
    words === 0
      ? { key: "words", label: "Word count", level: "bad", detail: `No body text yet. Aim for ${WORD_RANGE.min}–${WORD_RANGE.max} words.` }
      : words < WORD_RANGE.min
        ? { key: "words", label: "Word count", level: "bad", detail: `${words} words. Add about ${WORD_RANGE.min - words} more to reach ${WORD_RANGE.min}. Expand thin sections rather than padding.`, action: "ai" }
        : words > WORD_RANGE.max
          ? { key: "words", label: "Word count", level: "bad", detail: `${words} words. Cut about ${words - WORD_RANGE.max} to stay under ${WORD_RANGE.max}. Use Shorten on long sections.`, action: "ai" }
          : { key: "words", label: "Word count", level: "good", detail: `${words} words, within ${WORD_RANGE.min}–${WORD_RANGE.max}.` },
  );

  // --- keyword
  if (!kw) out.push({ key: "keyword", label: "Primary keyword", level: "bad", detail: "Set a primary keyword in the SEO tab to get placement checks.", action: "seo" });
  else {
    const missing = [
      !has(d.title, kw) && "title",
      !has(firstP, kw) && "first paragraph",
      !headings.some(([l, h]) => l === 2 && has(h, kw)) && "an H2 heading",
      !has(metaDesc, kw) && "meta description",
    ].filter(Boolean) as string[];
    const count = text ? (` ${norm(text)} `.split(` ${norm(kw)} `).length - 1) : 0;
    const density = words ? (count * kw.split(/\s+/).length * 100) / words : 0;
    out.push(
      missing.length
        ? { key: "keyword", label: "Primary keyword placement", level: missing.length > 2 ? "bad" : "warn", detail: `Add “${kw}” naturally to the ${missing.join(", ")}.` }
        : { key: "keyword", label: "Primary keyword placement", level: "good", detail: `“${kw}” is in the title, opening, a heading and the meta description.` },
    );
    if (density > 2.5) out.push({ key: "density", label: "Keyword use", level: "warn", detail: `“${kw}” appears ${count} times (${density.toFixed(1)}%). That can read as stuffing; use synonyms in a few places.` });
    else if (count === 0 && words > 100) out.push({ key: "density", label: "Keyword use", level: "bad", detail: `“${kw}” doesn't appear in the body.` });
  }

  // --- headings
  const h2 = headings.filter(([l]) => l === 2).length;
  const issues: string[] = [];
  if (headings.some(([l]) => l === 1)) issues.push("the body contains an H1 (the title is the page's only H1)");
  const firstH3 = headings.findIndex(([l]) => l === 3);
  const firstH2 = headings.findIndex(([l]) => l === 2);
  if (firstH3 >= 0 && (firstH2 < 0 || firstH3 < firstH2)) issues.push("an H3 comes before any H2");
  headings.forEach(([l], i) => i > 0 && l - headings[i - 1][0] > 1 && issues.push(`a heading skips from H${headings[i - 1][0]} to H${l}`));
  if (headings.some(([, t]) => !t)) issues.push("a heading is empty");
  out.push(
    issues.length
      ? { key: "headings", label: "Heading hierarchy", level: "bad", detail: `Fix: ${[...new Set(issues)].join("; ")}.`, action: "ai" }
      : h2 < 3 && words > 400
        ? { key: "headings", label: "Heading hierarchy", level: "warn", detail: `Only ${h2} H2 section${h2 === 1 ? "" : "s"}. Most ${WORD_RANGE.min}+ word articles read better with 4–7.` }
        : { key: "headings", label: "Heading hierarchy", level: "good", detail: `${h2} H2 and ${headings.length - h2} H3/H4 headings in a clean order.` },
  );

  // --- metadata
  const tl = (metaTitle + SEO_SUFFIX).length;
  out.push(
    !metaTitle
      ? { key: "meta_title", label: "Meta title", level: "bad", detail: "Add a title.", action: "seo" }
      : metaTitle.length < 40 || metaTitle.length > 60
        ? { key: "meta_title", label: "Meta title", level: "warn", detail: `${metaTitle.length} characters (${tl} with “${SEO_SUFFIX.trim()}”). About 50–60 is the usual recommendation; Google may rewrite long titles.`, action: "seo" }
        : { key: "meta_title", label: "Meta title", level: "good", detail: `${metaTitle.length} characters.` },
  );
  out.push(
    !metaDesc
      ? { key: "meta_desc", label: "Meta description", level: "bad", detail: "Write a meta description (or a summary).", action: "seo" }
      : metaDesc.length < 120 || metaDesc.length > 165
        ? { key: "meta_desc", label: "Meta description", level: "warn", detail: `${metaDesc.length} characters. About 140–160 is the usual recommendation.`, action: "seo" }
        : { key: "meta_desc", label: "Meta description", level: "good", detail: `${metaDesc.length} characters.` },
  );

  // --- slug
  const slugWords = d.slug.split("-").filter(Boolean).length;
  out.push(
    !d.slug
      ? { key: "slug", label: "URL slug", level: "warn", detail: "The link will be generated from the title. Set a short one with the keyword." }
      : d.slug.length > 75 || slugWords > 8
        ? { key: "slug", label: "URL slug", level: "warn", detail: `“${d.slug}” is long. Aim for 3–6 words.` }
        : kw && !has(d.slug.replace(/-/g, " "), kw)
          ? { key: "slug", label: "URL slug", level: "warn", detail: "Consider including the primary keyword in the link." }
          : { key: "slug", label: "URL slug", level: "good", detail: `/blog/${d.slug}` },
  );

  // --- images
  const cm = d.coverMeta ?? {};
  out.push(
    !d.cover
      ? { key: "cover", label: "Featured image", level: "bad", detail: "Add a featured image. It's also used for social sharing and structured data.", action: "cover" }
      : !cm.alt && !cm.decorative
        ? { key: "cover", label: "Featured image", level: "bad", detail: "Add alt text to the featured image (Publish tab → Featured image).", action: "cover" }
        : { key: "cover", label: "Featured image", level: "good", detail: cm.decorative ? "Marked decorative (empty alt)." : "Has alt text." },
  );
  if (imgs.length) {
    const missing = imgs.filter((i) => !i.alt.trim() && !i.decorative).length;
    const alts = imgs.map((i) => norm(i.alt)).filter(Boolean);
    const repeated = alts.length - new Set(alts).size;
    out.push(
      missing
        ? { key: "img_alt", label: "Image ALT text", level: "bad", detail: `${missing} of ${imgs.length} images have no alt text. Add it, or mark purely decorative images as decorative (SEO tab → Images).`, action: "seo" }
        : repeated
          ? { key: "img_alt", label: "Image ALT text", level: "warn", detail: `${repeated} image(s) reuse the same alt text. Describe each image specifically.`, action: "seo" }
          : { key: "img_alt", label: "Image ALT text", level: "good", detail: `All ${imgs.length} images have alt text or are marked decorative.` },
    );
  }

  // --- links
  const internal = hrefs.filter((h) => isInternalLink(h)).length;
  const external = hrefs.length - internal;
  out.push(internal ? { key: "internal", label: "Internal links", level: "good", detail: `${internal} link(s) to other Secure 97 pages.` } : { key: "internal", label: "Internal links", level: "warn", detail: "Link to at least one related Secure 97 article (AI tab → Suggest internal links).", action: "ai" });
  const refs = ed.references?.length ?? 0;
  out.push(
    external || refs
      ? { key: "external", label: "External references", level: "good", detail: `${external} outbound link(s)${refs ? `, ${refs} listed source(s)` : ""}.` }
      : { key: "external", label: "External references", level: "warn", detail: "Cite an authoritative source (for UAE regulation, official GCGRA pages) where you state facts." },
  );

  // --- readability
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.split(/\s+/).length > 2);
  const avg = sentences.length ? Math.round(sentences.reduce((n, s) => n + s.split(/\s+/).length, 0) / sentences.length) : 0;
  const long = sentences.filter((s) => s.split(/\s+/).length > 28).length;
  const paras = [...d.html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => htmlToText(m[1]).split(/\s+/).length);
  const longParas = paras.filter((n) => n > 120).length;
  const style = findStyleIssues(text);
  const read: string[] = [];
  if (avg > 22) read.push(`average sentence is ${avg} words`);
  if (long > 2) read.push(`${long} sentences run over 28 words`);
  if (longParas) read.push(`${longParas} paragraph(s) over 120 words`);
  if (style.length) read.push(`overused phrasing: ${style.slice(0, 4).map((s) => `“${s.phrase}”${s.count > 1 ? ` ×${s.count}` : ""}`).join(", ")}`);
  out.push(
    words < 50
      ? { key: "readability", label: "Readability", level: "info", detail: "Write some content to check readability." }
      : read.length
        ? { key: "readability", label: "Readability", level: style.length || long > 4 ? "warn" : "warn", detail: `Consider revising: ${read.join("; ")}. Try Improve readability on those passages.`, action: "ai" }
        : { key: "readability", label: "Readability", level: "good", detail: `Average sentence ${avg} words; paragraphs are a comfortable length.` },
  );

  // --- duplicates
  out.push(
    !d.originality
      ? { key: "duplicate", label: "Duplicate content", level: "info", detail: "Not checked yet. Run the originality check below.", action: "checks" }
      : d.originality.status === "review"
        ? { key: "duplicate", label: "Duplicate content", level: "bad", detail: `${d.originality.flagged} passage(s) overlap with other Secure 97 articles. Rewrite them before publishing.`, action: "checks" }
        : { key: "duplicate", label: "Duplicate content", level: d.originality.status === "minor" ? "warn" : "good", detail: d.originality.status === "minor" ? "Minor shared phrasing with other articles." : "No meaningful overlap with other Secure 97 articles." },
  );
  const others = d.siblings.filter((s) => s.id !== d.id);
  const dupTitle = others.find((s) => norm(s.title) === norm(d.title) || (metaTitle && norm(s.seoTitle || s.title) === norm(metaTitle)));
  const dupDesc = metaDesc ? others.find((s) => s.description && norm(s.description) === norm(metaDesc)) : undefined;
  const dupKw = kw ? others.find((s) => s.live && s.keyword && norm(s.keyword) === norm(kw)) : undefined;
  out.push(
    dupTitle || dupDesc
      ? { key: "dup_meta", label: "Duplicate metadata", level: "bad", detail: `${dupTitle ? `Title matches “${dupTitle.title}”. ` : ""}${dupDesc ? `Meta description matches “${dupDesc.title}”.` : ""}`.trim(), action: "seo" }
      : dupKw
        ? { key: "dup_meta", label: "Duplicate metadata", level: "warn", detail: `“${dupKw.title}” already targets “${kw}”. Two pages competing for one keyword can split rankings.` }
        : { key: "dup_meta", label: "Duplicate metadata", level: "good", detail: "Title and meta description are unique." },
  );

  // --- canonical / indexing
  const canon = d.seo?.canonical?.trim();
  const self = `/blog/${d.slug}`;
  out.push(
    d.seo?.noindex
      ? { key: "canonical", label: "Canonical & indexing", level: "warn", detail: "Set to noindex: it won't appear in search, the sitemap or llms.txt.", action: "seo" }
      : canon && canon !== self && !canon.endsWith(self)
        ? { key: "canonical", label: "Canonical & indexing", level: "warn", detail: `Canonical points to ${canon}, so search engines will index that page instead. Clear it unless this is intentional.`, action: "seo" }
        : { key: "canonical", label: "Canonical & indexing", level: "good", detail: "Self-canonical and indexable." },
  );

  // --- disclaimer
  const gaming = GAMING.test(`${d.title} ${text}`);
  out.push(
    gaming && ed.disclaimer === false
      ? { key: "disclaimer", label: "21+ disclaimer", level: "bad", detail: "This is gaming-related content. Turn the 21+ / responsible gaming notice back on.", action: "publish" }
      : { key: "disclaimer", label: "21+ disclaimer", level: ed.disclaimer === false ? "info" : "good", detail: ed.disclaimer === false ? "Notice turned off." : "The 21+ / responsible gaming notice is shown." },
  );

  // --- facts
  const flags = ed.reviewFlags?.length ?? 0;
  out.push(
    ed.factCheck === "verified"
      ? { key: "facts", label: "Factual accuracy review", level: "good", detail: `Verified${ed.factCheckedBy ? ` by ${ed.factCheckedBy}` : ""}.` }
      : ed.aiAssisted
        ? { key: "facts", label: "Factual accuracy review", level: "bad", detail: `Contains AI-assisted text. An editor must check every claim${flags ? ` (${flags} section${flags > 1 ? "s" : ""} flagged)` : ""} against current official sources and mark it verified before publishing.`, action: "checks" }
        : { key: "facts", label: "Factual accuracy review", level: gaming ? "warn" : "info", detail: gaming ? "Regulatory and legal details change. Check them against current GCGRA guidance and mark the review as done." : "Mark the facts as verified once checked.", action: "checks" },
  );

  // --- FAQ (structured data)
  if (!d.faqCount) out.push({ key: "faq", label: "FAQs", level: "info", detail: "Optional: add FAQs (Extras tab or AI) for an FAQ section and FAQPage structured data." });

  return out;
}

export const qualitySummary = (items: QItem[]) => ({
  bad: items.filter((i) => i.level === "bad").length,
  warn: items.filter((i) => i.level === "warn").length,
  good: items.filter((i) => i.level === "good").length,
});
