import { z } from "zod";

// Structured-output schemas for the OpenAI integration, plus the request/response shapes the
// admin UI sends to /api/admin/ai. Strict structured outputs need every key present, so
// optional values are nullable rather than optional.
// Client code imports only types from this file.

// ---------------------------------------------------------------- inputs (from the admin UI)

import { REWRITE_OPS, SEARCH_INTENTS, TONES } from "@/lib/ai-options";
export { REWRITE_OPS, SEARCH_INTENTS, TONES, type RewriteOp } from "@/lib/ai-options";

export const BriefSchema = z.object({
  topic: z.string().trim().min(3, "Add a topic or working title.").max(300),
  primaryKeyword: z.string().trim().max(100).default(""),
  secondaryKeywords: z.array(z.string().trim().max(100)).max(15).default([]),
  audience: z.string().trim().max(300).default("Adults in the UAE who want clear, factual information"),
  country: z.string().trim().max(80).default("United Arab Emirates"),
  intent: z.enum(SEARCH_INTENTS).default("informational"),
  tone: z.enum(TONES).default("conversational"),
  wordCount: z.number().int().min(800).max(1000).default(900),
  referenceUrls: z.array(z.url({ protocol: /^https?$/ }).max(1000)).max(5).default([]),
  instructions: z.string().trim().max(2000).default(""),
  category: z.string().trim().max(200).default(""),
});
export type Brief = z.infer<typeof BriefSchema>;


/** Article context sent with most tasks: enough for the model to stay on topic. */
export const ArticleContextSchema = z.object({
  title: z.string().max(300).default(""),
  primaryKeyword: z.string().max(100).default(""),
  secondaryKeywords: z.array(z.string().max(100)).max(15).default([]),
  excerpt: z.string().max(1000).default(""),
  category: z.string().max(200).default(""),
  slug: z.string().max(120).default(""),
  html: z.string().max(120_000).default(""),
});
export type ArticleContext = z.infer<typeof ArticleContextSchema>;

export const AiRequestSchema = z.discriminatedUnion("task", [
  z.object({ task: z.literal("article"), brief: BriefSchema, articleId: z.string().max(100).nullish() }),
  z.object({ task: z.literal("outline"), brief: BriefSchema, articleId: z.string().max(100).nullish() }),
  z.object({
    task: z.literal("rewrite"),
    op: z.enum(REWRITE_OPS),
    selection: z.string().trim().min(1, "Select some text first.").max(12_000),
    before: z.string().max(2000).default(""),
    after: z.string().max(2000).default(""),
    note: z.string().max(500).default(""),
    context: ArticleContextSchema,
    articleId: z.string().max(100).nullish(),
  }),
  z.object({ task: z.enum(["faqs", "meta_title", "meta_description", "headings", "seo", "image_keywords", "internal_links"]), context: ArticleContextSchema, articleId: z.string().max(100).nullish() }),
  z.object({
    task: z.literal("alt_text"),
    context: ArticleContextSchema,
    images: z.array(z.object({ src: z.string().max(2000), near: z.string().max(1500).default("") })).min(1).max(20),
    articleId: z.string().max(100).nullish(),
  }),
  z.object({
    task: z.literal("image_metadata"),
    src: z.string().min(1).max(2000),
    near: z.string().max(3000).default(""),
    context: ArticleContextSchema,
    articleId: z.string().max(100).nullish(),
  }),
]);
export type AiRequest = z.input<typeof AiRequestSchema>;
export type AiParsedRequest = z.output<typeof AiRequestSchema>;
export type AiTask = AiRequest["task"];

// ---------------------------------------------------------------- model outputs

const Faq = z.object({ q: z.string(), a: z.string() });
const ReviewFlag = z.object({
  section: z.string().describe("Heading of the section, or 'Introduction'"),
  note: z.string().describe("What needs checking by a human editor and why"),
});

export const ArticleOutputSchema = z.object({
  title: z.string().describe("The H1. Clear, specific, under 70 characters. No clickbait."),
  metaTitle: z.string().describe("50 to 60 characters, includes the primary keyword naturally, no brand suffix"),
  metaDescription: z.string().describe("140 to 160 characters, plain and specific, no hype"),
  slug: z.string().describe("lowercase-words-with-dashes, 3 to 7 words, based on the primary keyword"),
  excerpt: z.string().describe("One or two sentences, under 220 characters, shown on the blog listing"),
  outline: z.array(z.object({ level: z.union([z.literal(2), z.literal(3)]), heading: z.string() })),
  introduction: z.string().describe("HTML: 1 to 3 <p> paragraphs. No heading. Answers the search intent early."),
  sections: z
    .array(
      z.object({
        level: z.union([z.literal(2), z.literal(3)]),
        heading: z.string(),
        html: z.string().describe("HTML using only <p>, <ul>, <ol>, <li>, <strong>, <em>, <a href>, <blockquote>, <table>, <thead>, <tbody>, <tr>, <th>, <td>"),
      }),
    )
    .describe("Body sections in order. H3 sections belong to the H2 before them."),
  conclusion: z.object({ heading: z.string().describe("A specific heading, never 'Conclusion' or 'In conclusion'"), html: z.string() }),
  faqs: z.array(Faq).describe("3 to 5 questions real readers ask, with 2 to 4 sentence answers"),
  tags: z.array(z.string()).describe("3 to 6 short lowercase tags"),
  internalLinks: z.array(z.object({ anchorText: z.string(), slug: z.string(), reason: z.string() })).describe("Only slugs from the provided list of existing articles"),
  imageKeywords: z.array(z.object({ section: z.string(), query: z.string().describe("2 to 4 word stock photo search query") })),
  imageAltSuggestions: z.array(z.object({ section: z.string(), alt: z.string().describe("Under 125 characters, describes what a photo would show") })),
  reviewFlags: z.array(ReviewFlag).describe("Sections with legal, regulatory, licensing, statistical or time-sensitive claims a human must verify"),
  citations: z.array(z.object({ title: z.string(), url: z.string() })).describe("Only URLs given in the reference material. Empty if none were used."),
});
export type ArticleOutput = z.infer<typeof ArticleOutputSchema>;

export const OutlineOutputSchema = z.object({
  title: z.string(),
  angle: z.string().describe("One sentence on the article's angle and what makes it useful"),
  outline: z.array(z.object({ level: z.union([z.literal(2), z.literal(3)]), heading: z.string(), notes: z.string().describe("What this section covers, in one sentence") })),
  faqs: z.array(z.string()).describe("Questions worth answering in an FAQ"),
  reviewFlags: z.array(ReviewFlag),
});
export type OutlineOutput = z.infer<typeof OutlineOutputSchema>;

export const RewriteOutputSchema = z.object({
  html: z.string().describe("The replacement HTML fragment. Same structure type as the input (paragraphs stay paragraphs, list items stay list items)."),
  note: z.string().describe("One short sentence on what changed, or a warning if a claim needs checking"),
});
export type RewriteOutput = z.infer<typeof RewriteOutputSchema>;

export const FaqOutputSchema = z.object({ faqs: z.array(Faq), reviewFlags: z.array(ReviewFlag) });
export const OptionsOutputSchema = z.object({ options: z.array(z.string()).describe("Three distinct options") });
export const HeadingsOutputSchema = z.object({
  changes: z.array(
    z.object({
      index: z.number().int().describe("Zero-based index of the heading in the list provided"),
      level: z.union([z.literal(2), z.literal(3)]),
      text: z.string(),
      reason: z.string(),
    }),
  ),
  notes: z.string(),
});
export type HeadingsOutput = z.infer<typeof HeadingsOutputSchema>;

export const SeoOutputSchema = z.object({
  metaTitle: z.string(),
  metaDescription: z.string(),
  slug: z.string(),
  secondaryKeywords: z.array(z.string()),
  suggestions: z.array(z.string()).describe("Specific, actionable edits. Reference the section they apply to."),
});
export type SeoOutput = z.infer<typeof SeoOutputSchema>;

export const ImageKeywordsOutputSchema = z.object({
  keywords: z.array(z.object({ section: z.string(), query: z.string() })),
});
export const InternalLinksOutputSchema = z.object({
  links: z.array(z.object({ anchorText: z.string().describe("Exact phrase that already appears in the article"), slug: z.string(), reason: z.string() })),
});
export const AltTextOutputSchema = z.object({
  items: z.array(z.object({ src: z.string(), alt: z.string(), decorative: z.boolean() })),
});
export const ImageMetadataOutputSchema = z.object({
  alt: z.string().describe("Under 125 characters. Describe what is visible. Empty string if the image is purely decorative."),
  decorative: z.boolean(),
  title: z.string(),
  caption: z.string().describe("One short sentence for readers, or empty"),
  description: z.string().describe("Two sentences describing the image for the media library"),
  filename: z.string().describe("3 to 6 lowercase words joined by dashes, no extension"),
});
export type ImageMetadataOutput = z.infer<typeof ImageMetadataOutputSchema>;

// ---------------------------------------------------------------- API responses

export type AiUsageInfo = { inputTokens: number; outputTokens: number; costUsd: number | null; model: string };
import type { StyleWarning } from "@/lib/style-guide";

export type AiResponse =
  | { task: "article"; data: ArticleOutput & { html: string; words: number }; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "outline"; data: OutlineOutput; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "rewrite"; data: RewriteOutput; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "faqs"; data: z.infer<typeof FaqOutputSchema>; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "meta_title" | "meta_description"; data: z.infer<typeof OptionsOutputSchema>; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "headings"; data: HeadingsOutput; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "seo"; data: SeoOutput; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "image_keywords"; data: z.infer<typeof ImageKeywordsOutputSchema>; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "internal_links"; data: z.infer<typeof InternalLinksOutputSchema>; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "alt_text"; data: z.infer<typeof AltTextOutputSchema>; styleWarnings: StyleWarning[]; usage: AiUsageInfo }
  | { task: "image_metadata"; data: ImageMetadataOutput; styleWarnings: StyleWarning[]; usage: AiUsageInfo };

export { BANNED_PHRASES, findStyleIssues, type StyleWarning } from "@/lib/style-guide";
