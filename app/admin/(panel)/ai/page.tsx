import Link from "next/link";
import { Card, fmtDateTime, PageHeader } from "@/components/admin/ui";
import { can, requireUser } from "@/lib/server/admin-auth";
import { aiConfigured, aiModel, getAiSettings, recentUsage, usageByUser, usageSummary } from "@/lib/server/ai/client";
import { listAllPosts } from "@/lib/server/blog-store";
import { postId } from "@/lib/blog";

const n = (v: number) => v.toLocaleString("en");

export default async function AiWriterPage() {
  const me = await requireUser("articles.create");
  const isEditor = can(me, "activity.view");
  const [settings, summary, recent, byUser, posts] = await Promise.all([
    getAiSettings(),
    usageSummary(),
    isEditor ? recentUsage(25) : Promise.resolve([]),
    isEditor ? usageByUser() : Promise.resolve([]),
    listAllPosts(),
  ]);
  const ready = aiConfigured() && settings.enabled;
  const tokens = summary.inputTokens + summary.outputTokens;
  const needsReview = posts.filter((p) => p.editorial?.aiAssisted && p.editorial.factCheck !== "verified" && (p.status ?? "published") !== "archived");

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-5 py-10 sm:px-8">
      <PageHeader title="AI Content Writer" sub="Draft articles from a brief or an imported document. AI output is always a draft: it is never published without human review.">
        {ready && (
          <Link href="/admin/articles/new?ai=1" className="admin-btn">
            Generate an article
          </Link>
        )}
        <Link href="/admin/articles/new?import=1" className="admin-btn-ghost">
          Import a document
        </Link>
      </PageHeader>

      {!ready && (
        <Card>
          <p className="text-sm text-muted">
            {!aiConfigured() ? (
              <>AI is not configured. Add <code>OPENAI_API_KEY</code> to the server environment and restart. Document import in “original” mode still works.</>
            ) : (
              <>AI tools are turned off{me.role === "admin" ? <> in <Link href="/admin/settings/ai" className="text-[#0b6bde] hover:underline">AI settings</Link></> : " by an admin"}.</>
            )}
          </p>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Model", aiModel()],
          ["Requests this month", n(summary.requests) + (summary.failed ? ` (${summary.failed} failed)` : "")],
          ["Tokens this month", settings.monthlyTokenBudget ? `${n(tokens)} / ${n(settings.monthlyTokenBudget)}` : n(tokens)],
          ["Estimated cost", summary.costUsd === null ? "Not priced" : `$${summary.costUsd.toFixed(2)}`],
        ].map(([k, v]) => (
          <Card key={k}>
            <p className="text-xs uppercase tracking-wider text-subtle">{k}</p>
            <p className="mt-1 truncate text-lg font-semibold text-text">{v}</p>
          </Card>
        ))}
      </div>

      <Card title={`AI-assisted articles awaiting fact check (${needsReview.length})`}>
        {needsReview.length ? (
          <ul className="divide-y divide-line text-sm">
            {needsReview.slice(0, 20).map((p) => (
              <li key={postId(p)} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/admin/articles/${postId(p)}`} className="truncate text-text hover:underline">
                  {p.title}
                </Link>
                <span className="shrink-0 text-xs text-subtle">{p.editorial?.reviewFlags?.length ? `${p.editorial.reviewFlags.length} flagged claims` : "not verified"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing waiting. AI-assisted articles can only be published after an editor marks the facts as verified.</p>
        )}
      </Card>

      {isEditor && (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <Card title="Recent requests">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-subtle">
                  <tr>
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">User</th>
                    <th className="py-2 pr-3">Task</th>
                    <th className="py-2 pr-3 text-right">Tokens</th>
                    <th className="py-2 text-right">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((u) => (
                    <tr key={u.id} className="border-t border-line">
                      <td className="py-2 pr-3 text-xs text-subtle">{fmtDateTime(u.at)}</td>
                      <td className="py-2 pr-3">{u.userName}</td>
                      <td className="py-2 pr-3">{u.task.replace(/_/g, " ")}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{n(u.inputTokens + u.outputTokens)}</td>
                      <td className={`py-2 text-right text-xs ${u.ok ? "text-emerald-700" : "text-[#b42318]"}`} title={u.error}>
                        {u.ok ? `${(u.ms / 1000).toFixed(1)}s` : "failed"}
                      </td>
                    </tr>
                  ))}
                  {!recent.length && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-muted">
                        No AI requests yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title="By user this month" className="h-fit">
            <ul className="space-y-2 text-sm">
              {byUser.map((u) => (
                <li key={u._id} className="flex justify-between gap-2">
                  <span className="truncate">{u.name}</span>
                  <span className="text-subtle tabular-nums">
                    {u.requests} · {n(u.tokens)}
                  </span>
                </li>
              ))}
              {!byUser.length && <li className="text-muted">No usage yet.</li>}
            </ul>
          </Card>
        </div>
      )}
    </main>
  );
}
