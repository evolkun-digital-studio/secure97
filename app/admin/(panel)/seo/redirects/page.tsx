import { deleteRedirect } from "@/app/admin/article-actions";
import { RedirectForm } from "@/components/admin/redirect-form";
import { Card, fmtDateTime, PageHeader } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/admin-auth";
import { listAllPosts, listRedirects } from "@/lib/server/blog-store";

export default async function RedirectsPage() {
  await requireUser("seo.manage");
  const [redirects, posts] = await Promise.all([listRedirects(), listAllPosts()]);
  const live = new Set(posts.filter((p) => (p.status ?? "published") === "published").map((p) => p.slug));

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-5 py-10 sm:px-8">
      <PageHeader title="Redirects" sub="301 redirects for old article URLs. Changing a published article's slug adds one automatically." />
      <Card title="New redirect">
        <RedirectForm />
      </Card>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-xs uppercase tracking-wider text-subtle">
            <tr>
              <th className="px-4 py-3">From</th>
              <th className="px-4 py-3">To</th>
              <th className="px-4 py-3">Added</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {redirects.map((r) => (
              <tr key={r.from} className="border-t border-line">
                <td className="px-4 py-3 text-text">/blog/{r.from}</td>
                <td className="px-4 py-3">
                  <a href={`/blog/${r.to}`} target="_blank" rel="noreferrer" className="text-muted hover:text-text">
                    /blog/{r.to}
                  </a>
                  {!live.has(r.to) && <span className="ml-2 text-xs text-gold">target isn’t published</span>}
                </td>
                <td className="px-4 py-3 text-xs text-subtle">
                  {fmtDateTime(r.createdAt)}
                  {r.auto && " · auto"}
                </td>
                <td className="px-4 py-3 text-right">
                  <form action={deleteRedirect.bind(null, r.from)}>
                    <button className="text-xs text-orange hover:underline">Remove</button>
                  </form>
                </td>
              </tr>
            ))}
            {!redirects.length && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-muted">
                  No redirects yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
