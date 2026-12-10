import { MediaLibrary } from "@/components/admin/media-library";
import { PageHeader } from "@/components/admin/ui";
import { can, requireUser } from "@/lib/server/admin-auth";
import { listAllPosts } from "@/lib/server/blog-store";
import { listMedia } from "@/lib/server/media-store";
import { aiConfigured, getAiSettings } from "@/lib/server/ai/client";

export default async function MediaPage() {
  const me = await requireUser("media.upload");
  const [media, posts, aiSettings] = await Promise.all([listMedia(), listAllPosts(), getAiSettings()]);
  // url -> titles of articles that use it (cover, social image or content image)
  const usage: Record<string, string[]> = {};
  for (const p of posts) {
    const inContent = [...(p.content ?? "").matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
    const urls = new Set([p.cover, p.seo?.ogImage, ...inContent, ...p.body.map((b) => (b.type === "image" ? b.src : undefined))]);
    for (const u of urls) if (u) (usage[u] ??= []).push(p.title);
  }
  return (
    <main className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
      <PageHeader title="Media library" sub={`${media.length} images · uploads are converted to WebP and stripped of EXIF data`} />
      <MediaLibrary initial={media} usage={usage} canDelete={can(me, "media.manage")} aiEnabled={aiConfigured() && aiSettings.enabled} />
    </main>
  );
}
