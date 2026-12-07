import { notFound } from "next/navigation";
import { ArticleEditor } from "@/components/admin/article-editor";
import { can, canEditPost, requireUser } from "@/lib/server/admin-auth";
import { getPostById } from "@/lib/server/blog-store";

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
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
