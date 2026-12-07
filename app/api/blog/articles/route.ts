import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logActivity } from "@/lib/server/activity";
import { getCurrentUser } from "@/lib/server/admin-auth";
import { mediaUrlsOf, POSTS_TAG, purgePost, REDIRECTS_TAG, unusedMediaUrls } from "@/lib/server/blog-store";
import { deleteMediaByUrls } from "@/lib/server/media-store";

export type BulkDeleteResult = { deleted: string[]; failed: { id: string; error: string }[] };

/** DELETE /api/blog/articles  body: { ids: string[] }  — admins only. */
export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "Only admins can delete articles." }, { status: 403 });

  const body = (await req.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 200))] : [];
  if (!ids.length || ids.length > 500) return NextResponse.json({ error: "Send { ids: string[] } with 1–500 ids." }, { status: 400 });

  const result: BulkDeleteResult = { deleted: [], failed: [] };
  const slugs: string[] = [];
  const media: string[] = [];
  for (const id of ids) {
    try {
      const p = await purgePost(id);
      if (!p) {
        result.failed.push({ id, error: "Not found (already deleted?)" });
        continue;
      }
      result.deleted.push(id);
      slugs.push(p.slug);
      media.push(...mediaUrlsOf(p));
      await logActivity(user, { action: "article.delete", targetType: "article", targetId: id, targetTitle: p.title, detail: `permanent, /blog/${p.slug}` });
    } catch (e) {
      console.error("delete failed", id, e);
      result.failed.push({ id, error: e instanceof Error ? e.message : "Delete failed" });
    }
  }

  if (result.deleted.length) {
    try {
      await deleteMediaByUrls(await unusedMediaUrls([...new Set(media)]));
    } catch (e) {
      console.error("media cleanup failed", e); // articles are gone; orphaned files are harmless
    }
    revalidateTag(POSTS_TAG, { expire: 0 });
    revalidateTag(REDIRECTS_TAG, { expire: 0 });
    revalidatePath("/blog");
    revalidatePath("/sitemap.xml");
    for (const s of slugs) revalidatePath(`/blog/${s}`);
    revalidatePath("/admin/articles");
  }
  return NextResponse.json(result);
}
