// Article model shared by the admin editor and the public blog.

export type Block =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "image"; src: string; alt: string; caption?: string }
  | { type: "table"; rows: string[][]; header?: boolean };

export type PostStatus = "draft" | "review" | "published" | "scheduled" | "archived";
export type PostReview = { state: "pending" | "approved" | "changes_requested"; note?: string; by?: string; byName?: string; at: string };
export type PostType = "blog" | "news";

export type PostSeo = {
  title?: string;
  description?: string;
  focusKeyword?: string;
  secondaryKeywords?: string[];
  canonical?: string;
  noindex?: boolean;
  breadcrumbs?: boolean; // default true
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  twitterCard?: "summary" | "summary_large_image";
};

export type PostEnrichment = {
  summary?: string;
  takeaways?: string[];
  faq?: { q: string; a: string }[];
  expertQuote?: { text: string; author: string; role?: string };
};

/** SEO metadata for the featured image (also used for Open Graph and structured data). */
export type CoverMeta = {
  alt?: string;
  title?: string;
  caption?: string;
  description?: string;
  decorative?: boolean; // purely decorative images get an empty alt attribute
  filename?: string;
  source?: string; // "upload", "pexels", "unsplash" or a URL
  sourceUrl?: string;
  photographer?: string;
  photographerUrl?: string;
  width?: number;
  height?: number;
};

/** Editorial controls for AI-assisted and regulated content. */
export type FactCheckState = "unchecked" | "needs_review" | "verified";
export type PostEditorial = {
  aiAssisted?: boolean; // any AI-generated text was inserted
  factCheck?: FactCheckState;
  factCheckedBy?: string;
  factCheckedAt?: string;
  reviewFlags?: { section: string; note: string }[]; // sections the AI flagged for manual review
  disclaimer?: boolean; // show the 21+ / responsible gaming notice (default true)
  references?: { title?: string; url: string }[];
  wordCountOverride?: boolean; // an editor published outside the word range on purpose
};

export type Post = {
  id?: string; // stable id (survives slug changes); seed posts fall back to slug
  slug: string;
  title: string;
  excerpt: string;
  type?: PostType;
  category: string;
  tags?: string[];
  author?: string;
  date: string; // ISO date shown as publish date
  publishAt?: string; // ISO datetime, for scheduled posts
  readMinutes: number;
  cover: string;
  coverMeta?: CoverMeta;
  body: Block[]; // legacy block content (seed posts); new articles use `content`
  content?: string; // sanitized HTML from the rich-text editor
  authorId?: string; // admin account that owns the article
  review?: PostReview;
  status?: PostStatus; // missing = published
  seo?: PostSeo;
  enrichment?: PostEnrichment;
  editorial?: PostEditorial;
  wordCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

export const CATEGORIES: string[] = ["Guides", "Live Casino", "Sports", "Bonuses"];
export const STATUSES: PostStatus[] = ["draft", "review", "scheduled", "published", "archived"];
export const DEFAULT_AUTHOR = "Secure 97 Team";

/** Editorial word range for articles (body text, excluding FAQ and summary). */
export const WORD_RANGE = { min: 800, max: 1000 } as const;
export const WORDS_PER_MINUTE = 220;
export const DISCLAIMER_TEXT =
  "For readers aged 21 and over. This article is general information, not legal or financial advice. Gaming involves risk, outcomes are never guaranteed, and rules can change, so check official GCGRA guidance before acting. Please play responsibly.";

export const postId = (p: Post) => p.id ?? p.slug;

/** Public visibility: published, or scheduled and its time has passed. */
export function isLive(p: Post, now = Date.now()) {
  const s = p.status ?? "published";
  return s === "published" || (s === "scheduled" && !!p.publishAt && Date.parse(p.publishAt) <= now);
}

export function blockText(b: Block): string {
  switch (b.type) {
    case "ul":
    case "ol":
      return b.items.join(" ");
    case "table":
      return b.rows.flat().join(" ");
    case "image":
      return b.caption ?? "";
    default:
      return b.text;
  }
}

export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
export const readingMinutes = (body: Block[]) => Math.max(1, Math.round(countWords(body.map(blockText).join(" ")) / 220));

// ---------- HTML helpers (shared by editor, analysis and server) ----------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };
export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const decodeEntities = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e]);

/** Plain text of an HTML fragment (block tags become spaces). */
export const htmlToText = (html: string) =>
  decodeEntities(html.replace(/<(br|\/p|\/h\d|\/li|\/td|\/th|\/blockquote|\/div|\/pre|\/figcaption)[^>]*>/gi, " ").replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

/** Legacy inline markup (**b**, *i*, [t](url)) -> HTML. Input must already be escaped. */
const inlineToHtml = (s: string) =>
  s
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]*)\)/g, '<a href="$2">$1</a>');

/** Converts legacy block content to editor HTML. */
export function blocksToHtml(body: Block[]): string {
  const t = (s: string) => inlineToHtml(escapeHtml(s));
  return body
    .map((b) => {
      switch (b.type) {
        case "h2":
        case "h3":
          return `<${b.type}>${escapeHtml(b.text)}</${b.type}>`;
        case "ul":
        case "ol":
          return `<${b.type}>${b.items.map((i) => `<li><p>${t(i)}</p></li>`).join("")}</${b.type}>`;
        case "quote":
          return `<blockquote><p>${t(b.text)}</p></blockquote>`;
        case "image":
          return `<img src="${escapeHtml(b.src)}" alt="${escapeHtml(b.alt)}"${b.caption ? ` title="${escapeHtml(b.caption)}"` : ""}>`;
        case "table": {
          const rows = b.rows.map(
            (r, i) => `<tr>${r.map((c) => (b.header && i === 0 ? `<th><p>${t(c)}</p></th>` : `<td><p>${t(c)}</p></td>`)).join("")}</tr>`,
          );
          return `<table><tbody>${rows.join("")}</tbody></table>`;
        }
        default:
          return `<p>${t(b.text)}</p>`;
      }
    })
    .join("");
}

/** The article's HTML, whichever format it was saved in. */
export const postHtml = (p: Pick<Post, "content" | "body">) => p.content ?? blocksToHtml(p.body ?? []);
export const postText = (p: Pick<Post, "content" | "body">) => (p.content ? htmlToText(p.content) : (p.body ?? []).map(blockText).join(" "));
export const readingMinutesText = (text: string) => Math.max(1, Math.round(countWords(text) / WORDS_PER_MINUTE));

/** Word count of the article body; captions don't count towards the editorial range. */
export const bodyWordCount = (html: string) => countWords(htmlToText(html.replace(/<figcaption\b[\s\S]*?<\/figcaption>/gi, " ")));
export const wordRangeStatus = (n: number): "short" | "ok" | "long" => (n < WORD_RANGE.min ? "short" : n > WORD_RANGE.max ? "long" : "ok");

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);

// Seed content: inserted into MongoDB the first time the posts collection is used.
export const seedPosts: Post[] = [
  {
    slug: "how-to-play-live-roulette",
    title: "How to play live roulette: a calm beginner's guide",
    excerpt:
      "Inside bets, outside bets and how a European wheel works — everything you need before your first spin at a live table.",
    category: "Live Casino",
    date: "2026-11-24",
    readMinutes: 6,
    cover: "/games/roulette.jpg",
    body: [
      { type: "p", text: "Live roulette is one of the simplest games to learn, which is exactly why it has stayed popular for centuries. A dealer spins a wheel, a ball lands in a numbered pocket, and every bet on that outcome pays out." },
      { type: "h2", text: "European vs. American wheels" },
      { type: "p", text: "A European wheel has 37 pockets: numbers 1–36 plus a single zero. American wheels add a double zero, which raises the house edge. Most live tables on Secure 97 use the European layout." },
      { type: "h2", text: "Inside and outside bets" },
      { type: "ul", items: ["Straight up — a single number, pays 35:1", "Split — two adjacent numbers, pays 17:1", "Red / Black, Odd / Even — pays 1:1", "Dozens and columns — pays 2:1"] },
      { type: "quote", text: "Start with outside bets. They win more often and help you get a feel for the table's pace." },
      { type: "h2", text: "Set a budget before you sit down" },
      { type: "p", text: "Decide how much you're happy to spend for fun and stop when you reach it. Roulette is a game of chance — no system changes the odds." },
    ],
  },
  {
    slug: "teen-patti-rules-and-hand-rankings",
    title: "Teen Patti rules and hand rankings, explained simply",
    excerpt: "From Trail to High Card — the six hands that decide every round, plus the difference between playing blind and seen.",
    category: "Guides",
    date: "2026-11-17",
    readMinutes: 5,
    cover: "/games/teen-patti.jpg",
    body: [
      { type: "p", text: "Teen Patti is a three-card game that's quick to learn and fun to play live. Each player gets three cards and the best hand at showdown takes the pot." },
      { type: "h2", text: "Hand rankings (highest first)" },
      { type: "ul", items: ["Trail — three of a kind", "Pure sequence — straight flush", "Sequence — three in a row", "Colour — three of the same suit", "Pair — two of a kind", "High card"] },
      { type: "h2", text: "Blind vs. seen" },
      { type: "p", text: "Blind players bet without looking at their cards and stake half as much as seen players. It's a classic way to apply pressure early in a round." },
    ],
  },
  {
    slug: "cricket-betting-markets-for-beginners",
    title: "Cricket betting markets every beginner should know",
    excerpt: "Match winner, top batter, total runs — a short tour of the most popular cricket markets and how the odds work.",
    category: "Sports",
    date: "2026-11-08",
    readMinutes: 7,
    cover: "/sports/cricket.jpg",
    body: [
      { type: "p", text: "Cricket has some of the richest betting markets in sport. Here are the ones most players start with." },
      { type: "h2", text: "Popular markets" },
      { type: "ul", items: ["Match winner", "Top team batter and bowler", "Total match runs (over / under)", "Runs in the first six overs", "Player of the match"] },
      { type: "h2", text: "Reading decimal odds" },
      { type: "p", text: "Decimal odds show your total return per unit staked. A 10 stake at 2.50 returns 25, including your original stake." },
      { type: "quote", text: "Live betting moves fast — set your stake before the over starts." },
    ],
  },
  {
    slug: "making-the-most-of-a-welcome-bonus",
    title: "Making the most of a welcome bonus",
    excerpt: "Wagering requirements, free spins and deposit matches — what the fine print really means before you claim.",
    category: "Bonuses",
    date: "2026-10-30",
    readMinutes: 4,
    cover: "/games/blackjack.jpg",
    body: [
      { type: "p", text: "A welcome package can stretch your first deposits further — as long as you understand the terms that come with it." },
      { type: "h2", text: "Three terms to check" },
      { type: "ul", items: ["Wagering requirement — how many times the bonus must be played through", "Game contribution — slots often count 100%, table games less", "Expiry — how long you have to use the bonus"] },
      { type: "p", text: "Join the Secure 97 Telegram channel to hear about new offers first, and always read the bonus terms on the site." },
    ],
  },
  {
    slug: "andar-bahar-strategy-basics",
    title: "Andar Bahar basics: how the game flows",
    excerpt: "One joker card, two sides and a single question — will the match land inside or outside?",
    category: "Live Casino",
    date: "2026-10-21",
    readMinutes: 3,
    cover: "/games/andar-bahar.jpg",
    body: [
      { type: "p", text: "Andar Bahar is one of the fastest live games you can play. The dealer reveals a joker card, then deals alternately to Andar (inside) and Bahar (outside) until a card matches the joker's value." },
      { type: "h2", text: "Placing your bet" },
      { type: "p", text: "You simply choose Andar or Bahar before dealing starts. Side bets on how many cards are dealt add extra variety." },
    ],
  },
  {
    slug: "football-in-play-betting-tips",
    title: "In-play football betting: five calm habits",
    excerpt: "Watch the match, not just the odds — simple habits that make live football betting more enjoyable.",
    category: "Sports",
    date: "2026-10-12",
    readMinutes: 5,
    cover: "/sports/football.jpg",
    body: [
      { type: "p", text: "In-play markets update every few seconds. These habits help you keep things relaxed." },
      { type: "ul", items: ["Pick one match and follow it closely", "Decide your stake before kick-off", "Look at momentum, not just the score", "Avoid chasing losses", "Take breaks at half-time"] },
    ],
  },
];

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
