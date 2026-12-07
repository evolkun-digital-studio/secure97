import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArticleEditor } from "@/components/admin/article-editor";
import { can, canEditPost, requireUser } from "@/lib/server/admin-auth";
import { getPostById } from "@/lib/server/blog-store";

type EditArticlePageProps = { params: Promise<{ id: string }> };

export default function EditArticlePage({ params }: EditArticlePageProps) {
  return (
    <Suspense fallback={
      <main className="mx-auto max-w-5xl space-y-6 px-5 py-10 sm:px-8" role="status" aria-label="Loading article editor">
        <p className="text-sm text-muted">Loading article editor…</p>
        <div aria-hidden className="h-12 w-2/3 animate-pulse rounded-xl bg-line" />
        <div aria-hidden className="h-80 animate-pulse rounded-2xl bg-line" />
      </main>
    }>
      <ArticleData params={params} />
    </Suspense>
  );
}

async function ArticleData({ params }: EditArticlePageProps) {
  const me = await requireUser("articles.create");
  const { id } = await params;
  const post = id === "new" ? null : await getPostById(id);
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
    />
  );
}
