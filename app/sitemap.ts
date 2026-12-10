import type { MetadataRoute } from "next";
import { postId, type Post } from "@/lib/blog";
import { getPublishedPosts } from "@/lib/server/blog-store";
import { SITE_URL as BASE } from "@/lib/content";

// Rebuilt from the "posts" cache tag, so it updates whenever an article is published, updated,
// unpublished or deleted (and every few minutes for scheduled posts going live).
// Excludes drafts, review/archived posts, noindex pages and articles whose canonical points elsewhere.
// Admin, API and login routes are never listed.

const abs = (u: string) => (u.startsWith("http") ? u : `${BASE}${u}`);
const isSelfCanonical = (p: Post) => !p.seo?.canonical || p.seo.canonical === `/blog/${p.slug}` || p.seo.canonical === `${BASE}/blog/${p.slug}`;
const modified = (p: Post) => p.updatedAt ?? p.publishAt ?? p.date;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = (await getPublishedPosts()).filter((p) => !p.seo?.noindex && isSelfCanonical(p));
  const seen = new Set<string>();
  const unique = posts.filter((p) => !seen.has(p.slug) && seen.add(p.slug) && !!postId(p));
  const latest = unique.map(modified).sort().at(-1);
  return [
    { url: `${BASE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/blog`, ...(latest && { lastModified: latest }), changeFrequency: "daily", priority: 0.8 },
    ...unique.map((p) => ({
      url: `${BASE}/blog/${p.slug}`,
      lastModified: modified(p),
      changeFrequency: (p.type === "news" ? "weekly" : "monthly") as "weekly" | "monthly",
      priority: 0.6,
      images: [abs(p.seo?.ogImage || p.cover)],
    })),
  ];
}
