import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/content";

// Public content is open to crawlers. /admin and /api are disallowed to save crawl budget,
// but they're protected by authentication, not by this file.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
