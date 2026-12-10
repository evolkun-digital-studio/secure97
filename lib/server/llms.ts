import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { DISCLAIMER_TEXT, formatDate, htmlToText, postHtml, type Post } from "@/lib/blog";
import { getPublishedPosts, POSTS_TAG } from "@/lib/server/blog-store";
import { SITE_URL } from "@/lib/content";

// llms.txt (https://llmstxt.org): a plain Markdown map of the site's public content for AI tools.
// It's a convenience for crawlers that choose to read it, not a ranking or citation guarantee.
// Built from the same cached, published-only article list as the sitemap, so it updates on publish.

const SITE_NAME = "Secure 97";
const DESCRIPTION =
  "Secure 97 (secure971.ae) publishes educational articles for adults in the United Arab Emirates about commercial gaming: UAE regulation and the GCGRA, responsible gaming, player protection, game rules, probability, online safety and identity verification.";

const indexable = (p: Post) =>
  !p.seo?.noindex && (!p.seo?.canonical || p.seo.canonical === `/blog/${p.slug}` || p.seo.canonical === `${SITE_URL}/blog/${p.slug}`);
const url = (p: Post) => `${SITE_URL}/blog/${p.slug}`;
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

async function articles() {
  return (await getPublishedPosts()).filter(indexable);
}

export async function buildLlmsTxt(): Promise<string> {
  "use cache";
  cacheTag(POSTS_TAG);
  cacheLife("hours");
  const posts = await articles();
  const byCategory = new Map<string, Post[]>();
  for (const p of posts) (byCategory.get(p.category) ?? byCategory.set(p.category, []).get(p.category)!).push(p);

  const out = [
    `# ${SITE_NAME}`,
    "",
    `> ${DESCRIPTION}`,
    "",
    "Content is written for readers aged 21 and over and is general information, not legal or financial advice. Secure 97 does not claim any regulatory licence or approval. For current UAE rules, refer to the General Commercial Gaming Regulatory Authority (GCGRA).",
    "",
    "## Main pages",
    "",
    `- [Home](${SITE_URL}/): Secure 97 home page`,
    `- [Blog](${SITE_URL}/blog): All published articles, newest first`,
    `- [Full article text](${SITE_URL}/llms-full.txt): Every published article as plain Markdown`,
    "",
  ];
  for (const [cat, list] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    out.push(`## ${cat}`, "");
    for (const p of list) out.push(`- [${oneLine(p.title)}](${url(p)}): ${oneLine(p.seo?.description || p.excerpt)}`);
    out.push("");
  }
  out.push("## Optional", "", `- [Sitemap](${SITE_URL}/sitemap.xml): XML sitemap with last-modified dates`, "");
  return out.join("\n");
}

/** Very small HTML → Markdown for article bodies (headings, lists, links, emphasis, quotes, tables). */
function toMarkdown(html: string): string {
  const inline = (s: string) =>
    htmlToText(
      s
        .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h: string, t: string) => `[${htmlToText(t)}](${h.startsWith("/") ? SITE_URL + h : h})`)
        .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**")
        .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, "*$2*"),
    );
  return html
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, (_, t: string) => `\n## ${inline(t)}\n`)
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, (_, t: string) => `\n### ${inline(t)}\n`)
    .replace(/<h4\b[^>]*>([\s\S]*?)<\/h4>/gi, (_, t: string) => `\n#### ${inline(t)}\n`)
    .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, t: string) => `\n${[...t.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m, i) => `${i + 1}. ${inline(m[1])}`).join("\n")}\n`)
    .replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, t: string) => `\n${[...t.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => `- ${inline(m[1])}`).join("\n")}\n`)
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, t: string) => `\n> ${inline(t)}\n`)
    .replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, t: string) => {
      const rows = [...t.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => inline(c[1]).replace(/\|/g, "/")));
      if (!rows.length) return "";
      const head = `| ${rows[0].join(" | ")} |\n|${rows[0].map(() => " --- ").join("|")}|`;
      return `\n${head}\n${rows.slice(1).map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`;
    })
    .replace(/<figure\b[^>]*>[\s\S]*?<figcaption>([\s\S]*?)<\/figcaption>[\s\S]*?<\/figure>/gi, (_, c: string) => (htmlToText(c) ? `\n*Image: ${inline(c)}*\n` : ""))
    .replace(/<img\b[^>]*alt="([^"]+)"[^>]*>/gi, "\n*Image: $1*\n")
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_, t: string) => `\n${inline(t)}\n`)
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function buildLlmsFullTxt(): Promise<string> {
  "use cache";
  cacheTag(POSTS_TAG);
  cacheLife("hours");
  const posts = await articles();
  const out = [`# ${SITE_NAME}: full article text`, "", `> ${DESCRIPTION}`, "", `Source index: ${SITE_URL}/llms.txt`, ""];
  for (const p of posts) {
    out.push(
      "---",
      "",
      `# ${oneLine(p.title)}`,
      "",
      `URL: ${url(p)}`,
      `Category: ${p.category} | Published: ${formatDate(p.date)}${p.updatedAt ? ` | Updated: ${p.updatedAt.slice(0, 10)}` : ""} | Author: ${p.author ?? SITE_NAME}`,
      "",
      `> ${oneLine(p.seo?.description || p.excerpt)}`,
      "",
      toMarkdown(postHtml(p)),
      "",
    );
    if (p.enrichment?.faq?.length) {
      out.push("## Frequently asked questions", "");
      for (const f of p.enrichment.faq) out.push(`**${oneLine(f.q)}**`, "", oneLine(f.a), "");
    }
    if (p.editorial?.references?.length) {
      out.push("## Sources", "");
      for (const r of p.editorial.references) out.push(`- ${r.title ? `[${r.title}](${r.url})` : r.url}`);
      out.push("");
    }
    if (p.editorial?.disclaimer !== false) out.push(`*${DISCLAIMER_TEXT}*`, "");
  }
  return out.join("\n");
}
