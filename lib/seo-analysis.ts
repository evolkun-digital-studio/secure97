import { countWords, decodeEntities, htmlToText, type Post } from "@/lib/blog";

import { isInternalLink } from "@/lib/content";

export type Check = { level: "good" | "warn" | "bad"; text: string };
export type Analysis = { seo: Check[]; readability: Check[]; seoScore: number; readScore: number; words: number };

type Input = Pick<Post, "title" | "slug" | "excerpt" | "cover" | "coverMeta" | "seo" | "enrichment"> & { html: string };

const SUFFIX = " | Secure 97 Blog";
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s-]/gu, " ");
const has = (hay: string, kw: string) => !!kw && norm(hay).includes(norm(kw).trim());
const all = (re: RegExp, s: string) => [...s.matchAll(re)];
const inner = (s: string) => htmlToText(s);

const score = (cs: Check[]) =>
  cs.length ? Math.round((cs.reduce((n, c) => n + (c.level === "good" ? 1 : c.level === "warn" ? 0.5 : 0), 0) / cs.length) * 100) : 0;

export function analyze(d: Input): Analysis {
  const seo: Check[] = [];
  const read: Check[] = [];
  const html = d.html ?? "";
  const kw = d.seo?.focusKeyword?.trim() ?? "";
  const metaTitle = (d.seo?.title || d.title) + SUFFIX;
  const metaDesc = d.seo?.description || d.excerpt;
  const text = htmlToText(html);
  const words = countWords(text);
  const paragraphs = all(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, html).map((m) => inner(m[1])).filter(Boolean);
  const firstP = paragraphs[0] ?? "";
  const headings = all(/<h([2-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi, html).map((m) => inner(m[2]));
  const images = all(/<img\b[^>]*>/gi, html).map((m) => decodeEntities(/\balt="([^"]*)"/i.exec(m[0])?.[1] ?? ""));
  const hrefs = all(/<a\b[^>]*\bhref="([^"]*)"/gi, html).map((m) => m[1]);

  // --- SEO ---
  if (!kw) seo.push({ level: "bad", text: "Set a focus keyword to get keyword checks." });
  else {
    seo.push(has(d.seo?.title || d.title, kw) ? { level: "good", text: "Focus keyword is in the SEO title." } : { level: "bad", text: "Add the focus keyword to the SEO title." });
    seo.push(has(metaDesc, kw) ? { level: "good", text: "Focus keyword is in the meta description." } : { level: "warn", text: "Add the focus keyword to the meta description." });
    seo.push(has(d.slug.replace(/-/g, " "), kw) ? { level: "good", text: "Focus keyword is in the link." } : { level: "warn", text: "Use the focus keyword in the article link." });
    seo.push(has(firstP, kw) ? { level: "good", text: "Focus keyword appears in the first paragraph." } : { level: "warn", text: "Mention the focus keyword in the first paragraph." });
    seo.push(headings.some((h) => has(h, kw)) ? { level: "good", text: "Focus keyword is in a subheading." } : { level: "warn", text: "Use the focus keyword in at least one subheading." });
    const occurrences = words ? (norm(text).match(new RegExp(norm(kw).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) ?? []).length : 0;
    const density = words ? (occurrences * countWords(kw) * 100) / words : 0;
    seo.push(
      density === 0
        ? { level: "bad", text: "Focus keyword doesn't appear in the content." }
        : density > 3
          ? { level: "warn", text: `Keyword density is ${density.toFixed(1)}% — that may read as stuffing (aim for 0.5–2.5%).` }
          : { level: density < 0.5 ? "warn" : "good", text: `Keyword density is ${density.toFixed(1)}% (${occurrences}×).` },
    );
  }
  seo.push(
    metaTitle.length > 60
      ? { level: "warn", text: `SEO title is ${metaTitle.length} characters with the site name — Google shows about 60.` }
      : metaTitle.length < 35
        ? { level: "warn", text: `SEO title is short (${metaTitle.length} characters).` }
        : { level: "good", text: `SEO title length is good (${metaTitle.length} characters).` },
  );
  seo.push(
    !metaDesc
      ? { level: "bad", text: "Write a meta description (or a summary)." }
      : metaDesc.length > 160
        ? { level: "warn", text: `Meta description is ${metaDesc.length} characters — Google shows about 155–160.` }
        : metaDesc.length < 70
          ? { level: "warn", text: `Meta description is short (${metaDesc.length} characters).` }
          : { level: "good", text: `Meta description length is good (${metaDesc.length} characters).` },
  );
  seo.push(words >= 600 ? { level: "good", text: `${words} words.` } : words >= 300 ? { level: "warn", text: `${words} words — 600+ tends to rank better.` } : { level: "bad", text: `Only ${words} words — aim for at least 300.` });
  seo.push(d.cover && d.coverMeta?.alt ? { level: "good", text: "Cover image has alt text." } : { level: "bad", text: "Add a cover image with alt text." });
  if (images.length) {
    const missing = images.filter((a) => !a.trim()).length;
    seo.push(missing ? { level: "bad", text: `${missing} image(s) in the article are missing alt text.` } : { level: "good", text: "All images in the article have alt text." });
  }
  const internal = hrefs.filter((h) => isInternalLink(h)).length;
  seo.push(internal ? { level: "good", text: `${internal} internal link(s).` } : { level: "warn", text: "Add a link to another page on this site." });
  seo.push(hrefs.length > internal ? { level: "good", text: `${hrefs.length - internal} outbound link(s).` } : { level: "warn", text: "Consider linking to a trusted outside source." });
  if (d.seo?.noindex) seo.push({ level: "bad", text: "Indexing is turned off — this article won't appear in search." });

  // --- Readability ---
  const sentences = text.split(/[.!?]+\s/).map((s) => s.trim()).filter(Boolean);
  const pctLong = sentences.length ? (sentences.filter((s) => countWords(s) > 25).length * 100) / sentences.length : 0;
  read.push(pctLong > 25 ? { level: "warn", text: `${Math.round(pctLong)}% of sentences are over 25 words — try shortening some.` } : { level: "good", text: "Sentence length is easy to read." });
  const longParas = paragraphs.filter((p) => countWords(p) > 150).length;
  read.push(longParas ? { level: "warn", text: `${longParas} paragraph(s) over 150 words — split them up.` } : { level: "good", text: "Paragraphs are a comfortable length." });
  const sections = html.split(/<h[2-4]\b/i).map((s) => countWords(htmlToText(s)));
  const maxRun = Math.max(0, ...sections);
  read.push(
    !headings.length && words > 300
      ? { level: "bad", text: "Add subheadings to break the text up." }
      : maxRun > 350
        ? { level: "warn", text: `One section runs ${maxRun} words without a subheading.` }
        : { level: "good", text: "Subheadings are well spread out." },
  );
  read.push(/<(ul|ol|table)\b/i.test(html) ? { level: "good", text: "Uses lists or tables for scannable content." } : { level: "warn", text: "A list or table would make this easier to scan." });
  const e = d.enrichment;
  read.push(e?.takeaways?.length || e?.summary ? { level: "good", text: "Has a summary or key takeaways." } : { level: "warn", text: "Add a summary or key takeaways for skimmers (Enrich tab)." });
  read.push(e?.faq?.length ? { level: "good", text: `${e.faq.length} FAQ(s) — eligible for FAQ rich results.` } : { level: "warn", text: "Add FAQs to answer common questions (Enrich tab)." });

  return { seo, readability: read, seoScore: score(seo), readScore: score(read), words };
}
