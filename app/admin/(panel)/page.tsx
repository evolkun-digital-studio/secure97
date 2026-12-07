import Link from "next/link";
import { Card, fmtDateTime, PageHeader, StatusBadge } from "@/components/admin/ui";
import { formatDate, postId, type PostStatus } from "@/lib/blog";
import { can, requireUser } from "@/lib/server/admin-auth";
import { listAllPosts, listRedirects, recentRevisions } from "@/lib/server/blog-store";
import { listMedia } from "@/lib/server/media-store";

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requireUser();
  const { denied } = await searchParams;
  const [posts, revisions, media, redirects] = await Promise.all([listAllPosts(), recentRevisions(8), listMedia(), listRedirects()]);
  const count = (s: PostStatus) => posts.filter((p) => (p.status ?? "published") === s).length;
  const titleById = new Map(posts.map((p) => [postId(p), p.title]));
  const scheduled = posts
    .filter((p) => p.status === "scheduled" && p.publishAt)
    .sort((a, b) => a.publishAt!.localeCompare(b.publishAt!));
  const missingSeo = posts.filter((p) => p.status !== "archived" && (!p.seo?.description || !p.seo?.focusKeyword || !p.coverMeta?.alt));

  const stats = [
    { label: "Published", value: count("published"), href: "/admin/articles?status=published" },
    { label: "In review", value: count("review"), href: "/admin/articles?status=review" },
    { label: "Drafts", value: count("draft"), href: "/admin/articles?status=draft" },
    { label: "Scheduled", value: count("scheduled"), href: "/admin/articles?status=scheduled" },
    { label: "Archived", value: count("archived"), href: "/admin/articles?status=archived" },
    { label: "Media files", value: media.length, href: "/admin/media" },
    ...(can(me, "seo.manage") ? [{ label: "Redirects", value: redirects.length, href: "/admin/seo/redirects" }] : []),
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-5 py-10 sm:px-8">
      {denied && <p className="rounded-xl bg-[#fdecea] p-3 text-sm text-[#b42318]">You don’t have permission to open that page. Ask an admin if you need access.</p>}
      <PageHeader title={`Hi, ${me.name.split(" ")[0]}`} sub="Overview of your blog content.">
        <Link href="/admin/articles/new" className="admin-btn">
          + New article
        </Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-2xl border border-line bg-panel p-4 transition hover:border-lime/40">
            <p className="text-2xl font-medium text-text">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recently updated">
          <ul className="divide-y divide-line text-sm">
            {[...posts]
              .sort((a, b) => (b.updatedAt ?? b.date).localeCompare(a.updatedAt ?? a.date))
              .slice(0, 6)
              .map((p) => (
                <li key={postId(p)} className="flex items-center gap-3 py-2.5">
                  <Link href={`/admin/articles/${postId(p)}`} className="min-w-0 flex-1 truncate text-text hover:text-lime">
                    {p.title}
                  </Link>
                  <StatusBadge status={p.status} />
                </li>
              ))}
          </ul>
        </Card>

        <Card title="Upcoming scheduled">
          {scheduled.length ? (
            <ul className="divide-y divide-line text-sm">
              {scheduled.map((p) => (
                <li key={postId(p)} className="flex items-center gap-3 py-2.5">
                  <Link href={`/admin/articles/${postId(p)}`} className="min-w-0 flex-1 truncate text-text hover:text-lime">
                    {p.title}
                  </Link>
                  <span className="shrink-0 text-xs text-sky-700">{fmtDateTime(p.publishAt!)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nothing scheduled. Pick “Schedule” in the article editor to publish later.</p>
          )}
        </Card>

        <Card title="Needs SEO attention">
          {missingSeo.length ? (
            <ul className="divide-y divide-line text-sm">
              {missingSeo.slice(0, 6).map((p) => (
                <li key={postId(p)} className="flex items-center gap-3 py-2.5">
                  <Link href={`/admin/articles/${postId(p)}#seo`} className="min-w-0 flex-1 truncate text-text hover:text-lime">
                    {p.title}
                  </Link>
                  <span className="shrink-0 text-xs text-gold">
                    {[!p.seo?.description && "description", !p.seo?.focusKeyword && "keyword", !p.coverMeta?.alt && "alt text"]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Every article has a meta description, focus keyword and cover alt text.</p>
          )}
        </Card>

        <Card title="Recent activity">
          {revisions.length ? (
            <ul className="divide-y divide-line text-sm">
              {revisions.map((r) => (
                <li key={r.id} className="py-2.5">
                  <Link href={`/admin/articles/${r.postId}/history`} className="text-text hover:text-lime">
                    {titleById.get(r.postId) ?? r.post.title}
                  </Link>
                  <p className="text-xs text-subtle">
                    {r.note} · {fmtDateTime(r.savedAt)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Edits will show up here.</p>
          )}
        </Card>
      </div>

      <p className="text-xs text-subtle">Latest publish date: {posts[0] ? formatDate(posts[0].date) : "—"}</p>
    </main>
  );
}
