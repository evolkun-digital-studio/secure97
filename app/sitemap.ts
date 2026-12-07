import type { MetadataRoute } from "next";
import { getPublishedPosts } from "@/lib/server/blog-store";

import { SITE_URL as BASE } from "@/lib/content";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getPublishedPosts();
  return [
    { url: `${BASE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/blog`, changeFrequency: "weekly", priority: 0.8 },
    ...posts
      // leave out pages that ask not to be indexed or point their canonical elsewhere
      .filter((p) => !p.seo?.noindex && (!p.seo?.canonical || p.seo.canonical === `/blog/${p.slug}` || p.seo.canonical === `${BASE}/blog/${p.slug}`))
      .map((p) => ({
        url: `${BASE}/blog/${p.slug}`,
        lastModified: p.updatedAt ?? p.date,
        changeFrequency: (p.type === "news" ? "weekly" : "monthly") as "weekly" | "monthly",
        priority: 0.6,
        images: [p.seo?.ogImage || p.cover].map((u) => (u.startsWith("http") ? u : `${BASE}${u}`)),
      })),
  ];
}
