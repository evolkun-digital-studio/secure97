import "server-only";
import mammoth from "mammoth";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";
import { bodyWordCount, escapeHtml, htmlToText } from "@/lib/blog";
import { saveImageBuffer } from "@/lib/server/media-store";
import { sanitizeArticleHtml } from "@/lib/server/sanitize";

// Smart document import: PDF, DOCX, TXT, Markdown, HTML.
// Everything is treated as untrusted: size and type are checked, HTML is sanitized twice
// (an import allow-list, then the article allow-list), scripts/iframes/styles never survive,
// and embedded images are re-encoded through the media pipeline.
// Legacy .doc (binary Word 97-2003) isn't supported: there's no reliable pure-JS extractor.

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const IMPORT_TYPES = ["pdf", "docx", "txt", "md", "html"] as const;
export type ImportKind = (typeof IMPORT_TYPES)[number];

export type ImportResult = {
  kind: ImportKind;
  title: string;
  html: string;
  excerpt: string;
  faq: { q: string; a: string }[];
  images: { url: string; alt: string }[];
  words: number;
  warnings: string[];
};

export class ImportError extends Error {}

/** File type from extension AND content (magic bytes / text check); mismatches are rejected. */
export function detectKind(name: string, buf: Buffer): ImportKind {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "doc") throw new ImportError("Old .doc files can't be read reliably. Open it in Word or Google Docs and save as .docx, then import that.");
  const isPdf = buf.subarray(0, 5).toString("ascii") === "%PDF-";
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  if (ext === "pdf") {
    if (!isPdf) throw new ImportError("That file doesn't look like a PDF.");
    return "pdf";
  }
  if (ext === "docx") {
    if (!isZip) throw new ImportError("That file doesn't look like a .docx document.");
    return "docx";
  }
  if (["txt", "md", "markdown", "html", "htm"].includes(ext)) {
    if (isPdf || isZip || buf.subarray(0, 4096).includes(0)) throw new ImportError("That file isn't plain text.");
    return ext === "txt" ? "txt" : ext === "html" || ext === "htm" ? "html" : "md";
  }
  throw new ImportError("Supported files: PDF, DOCX, TXT, Markdown (.md) and HTML.");
}

/** Import allow-list: structure and basic formatting only. */
function cleanImportHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ["h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "strong", "b", "em", "i", "u", "a", "ul", "ol", "li", "blockquote", "table", "thead", "tbody", "tr", "th", "td", "img", "figure", "figcaption", "hr"],
    allowedAttributes: { a: ["href"], img: ["src", "alt", "title"], th: ["colspan", "rowspan"], td: ["colspan", "rowspan"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https", "data"] },
    nonTextTags: ["script", "style", "textarea", "noscript", "iframe", "object", "svg", "template", "head", "title"],
    transformTags: { b: "strong", i: "em", h4: "h3", h5: "h3", h6: "h3" },
  });
}

const firstMatch = (re: RegExp, s: string) => re.exec(s)?.[1];

/**
 * Turns clean HTML into article form: the first H1 (or a leading short line) becomes the title,
 * other H1s become H2s, an FAQ section becomes FAQ entries, and the first paragraph becomes the excerpt.
 */
function organise(html: string, fileName: string, warnings: string[]) {
  let body = html.replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, "").trim();
  let title = "";
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(body);
  if (h1) {
    title = htmlToText(h1[1]);
    body = body.replace(h1[0], "");
  } else {
    const firstHeading = /^\s*<(h2|p)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(body);
    const t = firstHeading ? htmlToText(firstHeading[2]) : "";
    if (t && t.split(/\s+/).length <= 14 && !/[.:;]$/.test(t)) {
      title = t;
      body = body.replace(firstHeading![0], "");
    }
  }
  if (!title) {
    title = fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
    warnings.push("No title was found in the document, so the file name was used.");
  }
  body = body.replace(/<h1\b([^>]*)>/gi, "<h2$1>").replace(/<\/h1>/gi, "</h2>");

  // FAQ: a heading containing "FAQ" / "Frequently asked", followed by question headings or Q paragraphs
  const faq: { q: string; a: string }[] = [];
  const faqStart = /<h([23])\b[^>]*>[^<]*(?:faq|frequently asked)[^<]*<\/h\1>/i.exec(body);
  if (faqStart) {
    const level = Number(faqStart[1]);
    const rest = body.slice(faqStart.index + faqStart[0].length);
    const endOfQuestions = (() => {
      // questions are usually one level below the FAQ heading; stop at the next same-level heading that isn't a question
      const re = new RegExp(`<h([2-3])\\b[^>]*>([\\s\\S]*?)<\\/h\\1>`, "gi");
      let m: RegExpExecArray | null;
      // tables, figures and images aren't FAQ answers: the section ends before them
      const block = /<(table|figure|img|hr)\b/i.exec(rest);
      const limit = block ? block.index : rest.length;
      while ((m = re.exec(rest)) && m.index < limit) if (Number(m[1]) <= level && !htmlToText(m[2]).trim().endsWith("?")) return m.index;
      return limit;
    })();
    const section = rest.slice(0, endOfQuestions);
    const parts = section.split(/(<h[2-4]\b[^>]*>[\s\S]*?<\/h[2-4]>|<p>\s*<strong>[^<]*\?\s*<\/strong>\s*<\/p>)/i);
    for (let i = 1; i < parts.length; i += 2) {
      const q = htmlToText(parts[i]);
      const a = htmlToText(parts[i + 1] ?? "");
      if (q.endsWith("?") && a) faq.push({ q: q.slice(0, 300), a: a.slice(0, 3000) });
    }
    if (faq.length) body = body.slice(0, faqStart.index) + rest.slice(section.length);
  }

  const excerpt = htmlToText(firstMatch(/<p\b[^>]*>([\s\S]*?)<\/p>/i, body) ?? "").slice(0, 300);
  return { title: title.slice(0, 200), body, faq, excerpt };
}

// ---------------------------------------------------------------- per format

async function docxToHtml(buf: Buffer, warnings: string[], images: ImportResult["images"]) {
  let count = 0;
  const result = await mammoth.convertToHtml(
    { buffer: buf },
    {
      externalFileAccess: false,
      styleMap: ["p[style-name='Title'] => h1.doc-title:fresh", "p[style-name='Subtitle'] => p:fresh", "p[style-name='Quote'] => blockquote > p:fresh", "p[style-name='Intense Quote'] => blockquote > p:fresh", "p[style-name='Caption'] => p.caption:fresh"],
      convertImage: mammoth.images.imgElement(async (image) => {
        if (++count > 20) return { src: "" };
        try {
          const saved = await saveImageBuffer(await image.readAsBuffer(), `imported-image-${count}.png`);
          if ("error" in saved) {
            warnings.push(`An embedded image was skipped: ${saved.error}`);
            return { src: "" };
          }
          images.push({ url: saved.url, alt: "" });
          return { src: saved.url };
        } catch {
          warnings.push("An embedded image couldn't be read and was skipped.");
          return { src: "" };
        }
      }),
    },
  );
  const unhandled = result.messages.filter((m) => m.type === "warning" && /unrecognised|unsupported/i.test(m.message)).length;
  if (unhandled) warnings.push(`${unhandled} piece(s) of Word formatting weren't recognised and were imported as plain paragraphs.`);
  if (count > 20) warnings.push("Only the first 20 embedded images were imported.");
  let html = result.value;
  // With a Word "Title", Heading 1 is a section heading: shift headings down one level
  // so the title stays the only H1 and Heading 1 becomes H2.
  if (/<h1 class="doc-title">/.test(html)) {
    html = html.replace(/<(\/?)h([1-5])(?![^>]*doc-title)(\b[^>]*)>/gi, (_, close: string, n: string, rest: string) => `<${close}h${Math.min(Number(n) + 1, 6)}${rest}>`);
    html = html.replace(/<h1 class="doc-title">([\s\S]*?)<\/h2>/i, "<h1>$1</h1>");
  }
  // Word captions ("Caption" style) directly after an image become a figure caption
  return html
    .replace(/<p><img ([^>]*)\/?><\/p>\s*<p class="caption">([\s\S]*?)<\/p>/gi, "<figure><img $1><figcaption>$2</figcaption></figure>")
    .replace(/<p class="caption">/gi, "<p>");
}

async function pdfToHtml(buf: Buffer, warnings: string[]) {
  const { extractTextItems, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  if (pdf.numPages > 60) warnings.push("Only the first 60 pages were imported.");
  const { items } = await extractTextItems(pdf, { pages: Array.from({ length: Math.min(60, pdf.numPages) }, (_, i) => i + 1) } as never);
  type Line = { text: string; size: number; y: number; bold: boolean };
  const lines: Line[] = [];
  for (const page of items) {
    let cur: Line | null = null;
    for (const it of page) {
      if (!cur || Math.abs(it.y - cur.y) > Math.max(2, it.fontSize * 0.4)) {
        if (cur?.text.trim()) lines.push(cur);
        cur = { text: "", size: it.fontSize, y: it.y, bold: /bold|black|heavy/i.test(it.fontFamily) };
      }
      cur.text += it.str;
      cur.size = Math.max(cur.size, it.fontSize);
      if (it.hasEOL) {
        if (cur.text.trim()) lines.push(cur);
        cur = null;
      }
    }
    if (cur?.text.trim()) lines.push(cur);
    lines.push({ text: "", size: 0, y: -1, bold: false }); // page break
  }
  if (!lines.some((l) => l.text.trim())) throw new ImportError("No text could be extracted from this PDF. It may be a scanned image; OCR isn't supported.");
  // body font size = the size covering the most characters
  const bySize = new Map<number, number>();
  for (const l of lines) if (l.text) bySize.set(Math.round(l.size), (bySize.get(Math.round(l.size)) ?? 0) + l.text.length);
  const body = [...bySize.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;

  const out: string[] = [];
  let para: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;
  let lastY = 0;
  const flushPara = () => para.length && (out.push(`<p>${linkify(escapeHtml(para.join(" ").replace(/\s+/g, " ").trim()))}</p>`), (para = []));
  const flushList = () => list && (out.push(`<${list.type}>${list.items.map((i) => `<li><p>${linkify(escapeHtml(i))}</p></li>`).join("")}</${list.type}>`), (list = null));
  let titleUsed = false;
  for (const l of lines) {
    const t = l.text.replace(/\s+/g, " ").trim();
    if (!t) {
      flushPara();
      continue;
    }
    if (/^\d+$/.test(t) && t.length <= 3) continue; // page numbers
    const ratio = l.size / body;
    const short = t.split(" ").length <= 16 && !/[.,;:]$/.test(t);
    if (short && (ratio >= 1.15 || (l.bold && ratio >= 1))) {
      flushPara();
      flushList();
      const tag = !titleUsed && ratio >= 1.6 ? "h1" : ratio >= 1.35 ? "h2" : "h3";
      if (tag === "h1") titleUsed = true;
      out.push(`<${tag}>${escapeHtml(t)}</${tag}>`);
      continue;
    }
    const bullet = /^([•●▪◦‣\-–*])\s+(.*)$/.exec(t);
    const numbered = /^(\d{1,2})[.)]\s+(.*)$/.exec(t);
    if (bullet || numbered) {
      flushPara();
      const type = bullet ? "ul" : "ol";
      if (list && list.type !== type) flushList();
      list ??= { type, items: [] };
      list.items.push((bullet ?? numbered)![2]);
      lastY = l.y;
      continue;
    }
    if (list && Math.abs(lastY - l.y) < l.size * 1.8 && !/^[A-Z]/.test(t)) {
      list.items[list.items.length - 1] += ` ${t}`; // wrapped list item
      lastY = l.y;
      continue;
    }
    flushList();
    if (para.length && Math.abs(lastY - l.y) > l.size * 2.2) flushPara(); // paragraph gap
    para.push(t.replace(/-$/, "")); // naive de-hyphenation at line ends
    lastY = l.y;
  }
  flushPara();
  flushList();
  warnings.push("PDF text was rebuilt from layout: headings come from font sizes, and bold/italic, tables and images aren't kept. Check the structure before publishing.");
  return out.join("\n");
}

const linkify = (s: string) => s.replace(/\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:)]/g, (u) => `<a href="${u}">${u}</a>`);

function txtToHtml(text: string) {
  const blocks = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks
    .map((b, i) => {
      const lines = b.split("\n").map((l) => l.trim());
      if (lines.every((l) => /^[-*•]\s+/.test(l))) return `<ul>${lines.map((l) => `<li><p>${linkify(escapeHtml(l.replace(/^[-*•]\s+/, "")))}</p></li>`).join("")}</ul>`;
      if (lines.every((l) => /^\d{1,2}[.)]\s+/.test(l))) return `<ol>${lines.map((l) => `<li><p>${linkify(escapeHtml(l.replace(/^\d{1,2}[.)]\s+/, "")))}</p></li>`).join("")}</ol>`;
      const one = lines.join(" ");
      // short, unpunctuated single lines read as headings
      if (lines.length === 1 && one.split(" ").length <= 12 && !/[.,;:!]$/.test(one)) return i === 0 ? `<h1>${escapeHtml(one)}</h1>` : `<h2>${escapeHtml(one)}</h2>`;
      return `<p>${linkify(escapeHtml(one))}</p>`;
    })
    .join("\n");
}

// ---------------------------------------------------------------- entry point

export async function importDocument(name: string, buf: Buffer): Promise<ImportResult> {
  if (!buf.length) throw new ImportError("The file is empty.");
  if (buf.length > MAX_IMPORT_BYTES) throw new ImportError("Files can be up to 10 MB.");
  const kind = detectKind(name, buf);
  const warnings: string[] = [];
  const images: ImportResult["images"] = [];
  let raw: string;
  try {
    if (kind === "docx") raw = await docxToHtml(buf, warnings, images);
    else if (kind === "pdf") raw = await pdfToHtml(buf, warnings);
    else {
      const text = buf.toString("utf8").replace(/^﻿/, "");
      if (kind === "md") raw = await marked.parse(text.replace(/^---\n[\s\S]*?\n---\n/, ""), { gfm: true, async: true });
      else if (kind === "html") raw = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(text)?.[1] ?? text;
      else raw = txtToHtml(text);
    }
  } catch (e) {
    if (e instanceof ImportError) throw e;
    console.error("import failed", e);
    throw new ImportError(`The ${kind.toUpperCase()} file couldn't be read. It may be damaged or password-protected.`);
  }

  let html = cleanImportHtml(raw);
  if (kind === "html" || kind === "md") {
    // remote images in HTML/Markdown are kept as links only if https; data: URLs are dropped
    const dropped = (html.match(/<img\b[^>]*src="data:[^"]*"[^>]*>/gi) ?? []).length;
    if (dropped) warnings.push(`${dropped} embedded data image(s) were removed. Add images from the media library.`);
    html = html.replace(/<img\b[^>]*src="data:[^"]*"[^>]*>/gi, "");
  }
  const o = organise(html, name, warnings);
  // images on their own line become figures so captions can be added in the editor
  let body = o.body.replace(/<p>\s*(<img\b[^>]*>)\s*<\/p>/gi, "<figure>$1<figcaption></figcaption></figure>");
  body = sanitizeArticleHtml(body);
  const text = htmlToText(body);
  if (!text) throw new ImportError("No readable text was found in this document.");
  const imgCount = (body.match(/<img\b/gi) ?? []).length;
  if (imgCount) warnings.push(`${imgCount} image(s) imported. Add alt text to each one (SEO tab → Images).`);
  if (o.faq.length) warnings.push(`${o.faq.length} FAQ(s) were detected and moved to the FAQ section.`);
  return { kind, title: o.title, html: body, excerpt: o.excerpt, faq: o.faq, images, words: bodyWordCount(body), warnings };
}
