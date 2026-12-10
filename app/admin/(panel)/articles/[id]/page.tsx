import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArticleEditor } from "@/components/admin/article-editor";
import { can, canEditPost, requireUser } from "@/lib/server/admin-auth";
import { getPostById, listAllPosts } from "@/lib/server/blog-store";
import { aiConfigured, getAiSettings } from "@/lib/server/ai/client";
import { externalCheckConfigured } from "@/lib/server/originality";
import { stockProviders } from "@/lib/server/stock-images";
import { postId } from "@/lib/blog";
import type { SiblingMeta } from "@/lib/content-quality";

type EditArticlePageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ ai?: string; import?: string }> };

export default function EditArticlePage({ params, searchParams }: EditArticlePageProps) {
  return (
    <Suspense fallback={
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-10 sm:px-8" role="status" aria-label="Loading article editor">
        <p className="text-sm text-muted">Loading article editor…</p>
        <div aria-hidden className="h-12 w-2/3 animate-pulse rounded-xl bg-line" />
        <div aria-hidden className="h-80 animate-pulse rounded-2xl bg-line" />
      </main>
    }>
      <ArticleData params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ArticleData({ params, searchParams }: EditArticlePageProps) {
  const me = await requireUser("articles.create");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [post, all, aiSettings] = await Promise.all([id === "new" ? null : getPostById(id), listAllPosts(), getAiSettings()]);
  // Lightweight metadata of the other articles, for duplicate-meta and internal-link hints.
  const siblings: SiblingMeta[] = all.map((p) => ({
    id: postId(p),
    title: p.title,
    slug: p.slug,
    seoTitle: p.seo?.title,
    description: p.seo?.description || p.excerpt,
    keyword: p.seo?.focusKeyword,
    live: ["published", "scheduled"].includes(p.status ?? "published"),
  }));
  if (id !== "new" && !post) notFound();
  const ownDraft = !!post && post.authorId === me.id && (post.status ?? "published") === "draft";
  return (
    <ArticleEditor
      key={id}
      initial={post}
      me={{ id: me.id, name: me.name, role: me.role }}
      canEdit={canEditPost(me, post)}
      canPublish={can(me, "articles.publish")}
      canDelete={can(me, "articles.delete") || ownDraft}
      siblings={siblings}
      features={{ ai: aiConfigured() && aiSettings.enabled, stock: stockProviders().enabled.length > 0, externalPlagiarism: externalCheckConfigured() }}
      autoOpen={sp.ai ? "ai" : sp.import ? "import" : null}
    />
  );
}
