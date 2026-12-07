import Link from "next/link";
import { setArticleStatus } from "@/app/admin/article-actions";
import { fmtDateTime, PageHeader, StatusBadge } from "@/components/admin/ui";
import { CATEGORIES, formatDate, postId, STATUSES } from "@/lib/blog";
import { can, requireUser } from "@/lib/server/admin-auth";
import { listAllPosts } from "@/lib/server/blog-store";

type Search = { q?: string; status?: string; category?: string; type?: string; mine?: string };

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const me = await requireUser();
  const canPublish = can(me, "articles.publish");
  const { q = "", status = "all", category = "all", type = "all", mine = "" } = await searchParams;
  const all = await listAllPosts();
  const needle = q.toLowerCase();
  const posts = all.filter(
    (p) =>
      (status === "all" || (p.status ?? "published") === status) &&
      (category === "all" || p.category === category) &&
      (type === "all" || (p.type ?? "blog") === type) &&
      (!mine || p.authorId === me.id) &&
      (!needle || `${p.title} ${p.slug} ${p.author ?? ""} ${(p.tags ?? []).join(" ")}`.toLowerCase().includes(needle)),
  );

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <PageHeader title={mine ? "My articles" : status === "review" ? "Review queue" : "All articles"} sub={`${posts.length} of ${all.length} articles`}>
        <Link href="/admin/articles/new" className="admin-btn">
          + New article
        </Link>
      </PageHeader>

      <form className="mt-8 flex flex-wrap gap-3">
        <input name="q" defaultValue={q} placeholder="Search title, slug, author, tag…" className="admin-input max-w-xs" />
        <select name="status" defaultValue={status} className="admin-input w-auto">
          <option value="all">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s} className="capitalize">
              {s}
            </option>
          ))}
        </select>
        <select name="category" defaultValue={category} className="admin-input w-auto">
          <option value="all">All categories</option>
          {[...new Set([...CATEGORIES, ...all.map((p) => p.category)])].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select name="type" defaultValue={type} className="admin-input w-auto">
          <option value="all">Blog + news</option>
          <option value="blog">Blog</option>
          <option value="news">News</option>
        </select>
        {mine && <input type="hidden" name="mine" value="1" />}
        <button className="admin-btn-ghost">Filter</button>
      </form>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-xs uppercase tracking-wider text-subtle">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((p) => {
              const id = postId(p);
              const s = p.status ?? "published";
              return (
                <tr key={id} className="border-t border-line align-top">
                  <td className="px-4 py-3">
                    <Link href={`/admin/articles/${id}`} className="font-medium text-text hover:text-lime">
                      {p.title}
                    </Link>
                    <div className="text-xs text-subtle">
                      /blog/{p.slug} · {p.author ?? "Secure 97 Team"}
                      {p.type === "news" && " · News"}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">{p.category}</td>
                  <td className="px-4 py-3 text-muted">
                    {formatDate(p.date)}
                    {s === "scheduled" && p.publishAt && <div className="text-xs text-sky-700">→ {fmtDateTime(p.publishAt)}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-3 whitespace-nowrap text-xs">
                      <Link href={`/admin/articles/${id}`} className="text-muted hover:text-text">
                        Edit
                      </Link>
                      <Link href={`/admin/articles/${id}/history`} className="text-muted hover:text-text">
                        History
                      </Link>
                      {s === "published" && (
                        <a href={`/blog/${p.slug}`} target="_blank" rel="noreferrer" className="text-muted hover:text-text">
                          View ↗
                        </a>
                      )}
                      {canPublish && s !== "published" && s !== "scheduled" && (
                        <form action={setArticleStatus.bind(null, id, "published")}>
                          <button className="text-lime hover:underline">Publish</button>
                        </form>
                      )}
                      {canPublish && s === "published" && (
                        <form action={setArticleStatus.bind(null, id, "draft")}>
                          <button className="text-gold hover:underline">Unpublish</button>
                        </form>
                      )}
                      {canPublish && s !== "archived" && (
                        <form action={setArticleStatus.bind(null, id, "archived")}>
                          <button className="text-subtle hover:text-text">Archive</button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!posts.length && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  No articles match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
