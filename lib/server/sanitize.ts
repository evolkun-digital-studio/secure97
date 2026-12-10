import "server-only";
import sanitizeHtml from "sanitize-html";
import { isInternalLink } from "@/lib/content";

const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+))?\s*\)$/i];
const LENGTH = [/^\d{1,4}(\.\d+)?(px|em|rem|%)$/];

/** Allow-list for rich-text editor output. Anything else (scripts, handlers, iframes, javascript: URLs) is dropped. */
export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "del", "code", "pre", "sub", "sup", "mark", "span",
      "a", "ul", "ol", "li", "blockquote", "hr", "img", "figure", "figcaption", "div",
      "table", "colgroup", "col", "thead", "tbody", "tr", "th", "td",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading", "data-decorative"],
      figure: ["data-figure"],
      div: ["data-callout", "data-media-text", "data-side", "data-mt-body"],
      th: ["colspan", "rowspan", "colwidth"],
      td: ["colspan", "rowspan", "colwidth"],
      ol: ["start"],
      code: ["class"],
      pre: ["class"],
      "*": ["style"],
    },
    allowedClasses: { code: [/^language-[\w-]+$/], pre: [/^language-[\w-]+$/] },
    allowedStyles: {
      "*": {
        color: COLOR,
        "background-color": COLOR,
        "text-align": [/^(left|right|center|justify)$/],
        "font-size": LENGTH,
        "margin-left": LENGTH,
        width: LENGTH,
        "min-width": LENGTH,
      },
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https", "http"] },
    allowProtocolRelative: false,
    transformTags: {
      // the article title is the page's only H1, so body H1s become H2s
      h1: "h2",
      a: (tag, attribs) => {
        const external = /^https?:\/\//.test(attribs.href ?? "") && !isInternalLink(attribs.href ?? "");
        const out: Record<string, string> = { ...attribs };
        if (attribs.target === "_blank" || external) out.rel = "noopener noreferrer";
        if (attribs.target && attribs.target !== "_blank") delete out.target;
        return { tagName: tag, attribs: out };
      },
    },
    exclusiveFilter: (frame) => frame.tag === "img" && !frame.attribs.src,
  }).slice(0, 500_000);
}
