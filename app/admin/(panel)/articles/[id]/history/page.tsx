import Link from "next/link";
import { notFound } from "next/navigation";
import { restoreRevision } from "@/app/admin/article-actions";
import { Card, fmtDateTime, PageHeader, StatusBadge } from "@/components/admin/ui";
import { decodeEntities, postHtml, type Post } from "@/lib/blog";
import { canEditPost, requireUser } from "@/lib/server/admin-auth";

/** Article HTML as readable text, one block per line, for side-by-side comparison. */
const contentText = (p: Post) =>
  decodeEntities(
    postHtml(p)
      .replace(/<\/(p|h\d|li|blockquote|tr|pre)>|<br\s*\/?>/g, "\n")
      .replace(/<img\b[^>]*src="([^"]*)"[^>]*>/g, "[image: $1]\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
import { getPostById, listRevisions } from "@/lib/server/blog-store";

/** Flatten a post into labelled text fields so two versions can be compared. */
function fields(p: Post): [string, string][] {
  return [
    ["Title", p.title],
    ["Slug", p.slug],
    ["Status", p.status ?? "published"],
    ["Excerpt", p.excerpt],
    ["Category", p.category],
    ["Tags", (p.tags ?? []).join(", ")],
    ["Author", p.author ?? ""],
    ["Publish date", p.date],
    ["Cover", p.cover],
    ["Cover alt", p.coverMeta?.alt ?? ""],
    ["SEO title", p.seo?.title ?? ""],
    ["Meta description", p.seo?.description ?? ""],
    ["Focus keyword", p.seo?.focusKeyword ?? ""],
    ["Canonical", p.seo?.canonical ?? ""],
    ["Indexing", p.seo?.noindex ? "noindex" : "index"],
    ["Summary", p.enrichment?.summary ?? ""],
    ["Takeaways", (p.enrichment?.takeaways ?? []).join("\n")],
    ["FAQ", (p.enrichment?.faq ?? []).map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n\n")],
    ["Content", contentText(p)],
  ];
}

export default async function HistoryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ rev?: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  const { rev } = await searchParams;
  const [current, revisions] = await Promise.all([getPostById(id), listRevisions(id)]);
  if (!current && !revisions.length) notFound();
  const selected = revisions.find((r) => r.id === rev) ?? revisions[0];
  const title = current?.title ?? revisions[0]?.post.title;

  const diff = selected
    ? fields(selected.post).map(([label, old], i) => {
        const now = current ? fields(current)[i][1] : "";
        return { label, old, now, changed: old !== now };
      })
    : [];
  const changed = diff.filter((f) => f.changed);

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-5 py-10 sm:px-8">
      <PageHeader title="Revision history" sub={title}>
        {current && (
          <Link href={`/admin/articles/${id}`} className="admin-btn-ghost">
            ← Back to editor
          </Link>
        )}
      </PageHeader>
      {!current && <p className="rounded-xl border border-orange/40 bg-orange/10 p-3 text-sm text-orange">This article was deleted. Restore a revision to bring it back.</p>}

      {!revisions.length ? (
        <Card>
          <p className="text-sm text-muted">No revisions yet. A snapshot is saved every time the article is saved.</p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <Card title={`${revisions.length} saved versions`} className="lg:self-start">
            <ul className="-mx-2 space-y-1 text-sm">
              {revisions.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`?rev=${r.id}`}
                    className={`block rounded-lg px-2 py-2 ${r.id === selected?.id ? "bg-lime/10 text-lime" : "text-muted hover:bg-white/5 hover:text-text"}`}
                  >
                    {fmtDateTime(r.savedAt)}
                    <span className="block text-xs text-subtle">{r.note}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          {selected && (
            <div className="min-w-0 space-y-4">
              <Card>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-sm">
                    <p className="text-text">Version from {fmtDateTime(selected.savedAt)}</p>
                    <p className="text-xs text-subtle">
                      {changed.length ? `${changed.length} field(s) differ from the current version` : "Identical to the current version"}
                    </p>
                  </div>
                  <StatusBadge status={selected.post.status} />
                  {canEditPost(me, current ?? selected.post) && (
                    <form action={restoreRevision.bind(null, selected.id) as unknown as () => Promise<void>} className="ml-auto">
                      <button className="admin-btn">Restore this version</button>
                    </form>
                  )}
                </div>
                <p className="mt-3 text-xs text-subtle">Restoring saves the current version to history first, so it can be undone.</p>
              </Card>

              {changed.map((f) => (
                <Card key={f.label} title={f.label}>
                  <div className="grid gap-3 text-sm md:grid-cols-2">
                    <div>
                      <p className="mb-1 text-xs text-subtle">This revision</p>
                      <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-orange/5 p-3 font-sans text-text/85">{f.old || "—"}</pre>
                    </div>
                    <div>
                      <p className="mb-1 text-xs text-subtle">Current</p>
                      <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-lime/5 p-3 font-sans text-text/85">{f.now || "—"}</pre>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
