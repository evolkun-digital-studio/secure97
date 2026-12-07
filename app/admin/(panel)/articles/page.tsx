import Link from "next/link";
import { toRows } from "@/components/admin/article-rows";
import { ArticlesTable } from "@/components/admin/articles-table";
import { PageHeader } from "@/components/admin/ui";
import { CATEGORIES, STATUSES } from "@/lib/blog";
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

      <ArticlesTable
        key={JSON.stringify({ q, status, category, type, mine })}
        rows={toRows(posts)}
        canPublish={canPublish}
        canDelete={me.role === "admin"}
      />
    </main>
  );
}
