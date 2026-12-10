"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { duplicateArticle, setArticleStatus } from "@/app/admin/article-actions";
import { fmtDateTime, StatusBadge } from "@/components/admin/ui";
import type { ArticleRow as Row } from "@/components/admin/article-rows";
import { formatDate, isLive, type Post } from "@/lib/blog";

type Failure = { id: string; error: string };

const plural = (n: number) => `${n} article${n === 1 ? "" : "s"}`;

export function ArticlesTable({ rows: initial, canPublish, canDelete }: { rows: Row[]; canPublish: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const rows = initial.filter((r) => !removed.has(r.id));
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [toast, setToast] = useState("");
  const lastClicked = useRef<number | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLInputElement>(null);

  const all = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const some = !all && rows.some((r) => selected.has(r.id));
  useEffect(() => {
    if (headRef.current) headRef.current.indeterminate = some;
  }, [some]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  function toggle(i: number, e: MouseEvent<HTMLInputElement>) {
    e.stopPropagation();
    const id = rows[i].id;
    const on = !selected.has(id);
    const next = new Set(selected);
    if (e.shiftKey && lastClicked.current !== null) {
      const [a, b] = [Math.min(lastClicked.current, i), Math.max(lastClicked.current, i)];
      for (const r of rows.slice(a, b + 1)) {
        if (on) next.add(r.id);
        else next.delete(r.id);
      }
    } else if (on) next.add(id);
    else next.delete(id);
    lastClicked.current = i;
    setSelected(next);
  }

  const toggleAll = () => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)));
  const clear = () => {
    setSelected(new Set());
    setFailures([]);
  };

  function closeModal() {
    if (busy) return;
    setConfirmIds(null);
    requestAnimationFrame(() => barRef.current?.querySelector<HTMLButtonElement>("button")?.focus());
  }

  async function runDelete() {
    if (!confirmIds) return;
    setBusy(true);
    try {
      const res = await fetch("/api/blog/articles", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: confirmIds }),
      });
      const data = (await res.json().catch(() => ({}))) as { deleted?: string[]; failed?: Failure[]; error?: string };
      if (!res.ok) {
        setFailures(confirmIds.map((id) => ({ id, error: data.error ?? `Request failed (${res.status})` })));
        return;
      }
      const gone = new Set(data.deleted ?? []);
      const failed = data.failed ?? [];
      setRemoved((r) => new Set([...r, ...gone]));
      setSelected(new Set([...selected].filter((id) => !gone.has(id) && (failed.some((f) => f.id === id) || !confirmIds.includes(id)))));
      setFailures(failed);
      if (gone.size) setToast(`${plural(gone.size)} deleted`);
      setConfirmIds(null);
      router.refresh();
    } catch {
      setFailures(confirmIds.map((id) => ({ id, error: "Network error" })));
    } finally {
      setBusy(false);
    }
  }

  const byId = new Map(rows.map((r) => [r.id, r]));
  const confirmRows = (confirmIds ?? []).map((id) => byId.get(id)).filter((r): r is Row => !!r);
  const liveCount = confirmRows.filter((r) => isLive(r as Post)).length;
  const cols = canDelete ? 6 : 5;

  return (
    <>
      {canDelete && selected.size > 0 && (
        <div
          ref={barRef}
          role="region"
          aria-label="Bulk actions"
          className="sticky top-3 z-20 mt-6 flex items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-2.5 text-sm"
        >
          <span className="font-medium text-text">{selected.size} selected</span>
          <span className="text-subtle">·</span>
          <button type="button" onClick={() => setConfirmIds([...selected])} className="rounded-full bg-[#d92d20] px-3 py-1 font-medium text-white hover:bg-[#b42318]">
            Delete
          </button>
          <button type="button" onClick={clear} className="rounded-full px-3 py-1 text-muted hover:text-text">
            Clear selection
          </button>
        </div>
      )}

      {failures.length > 0 && (
        <div role="alert" className="mt-4 rounded-2xl border border-[#d92d20]/30 bg-[#d92d20]/10 px-4 py-3 text-sm text-[#d92d20]">
          <p className="font-medium">Couldn’t delete {plural(failures.length)}:</p>
          <ul className="mt-1 list-disc pl-5">
            {failures.map((f) => (
              <li key={f.id}>
                {byId.get(f.id)?.title ?? f.id} — {f.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 overflow-x-auto rounded-2xl border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-panel text-xs uppercase tracking-wider text-subtle">
            <tr>
              {canDelete && (
                <th className="w-10 px-4 py-3">
                  <input ref={headRef} type="checkbox" checked={all} onChange={toggleAll} disabled={!rows.length} aria-label="Select all articles" className="h-4 w-4 cursor-pointer accent-lime" />
                </th>
              )}
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => {
              const id = p.id;
              const s = p.status ?? "published";
              const on = selected.has(id);
              return (
                <tr key={id} className={`border-t border-line align-top ${on ? "bg-sky-500/10" : ""}`}>
                  {canDelete && (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={on}
                        onClick={(e) => toggle(i, e)}
                        onChange={() => {}}
                        aria-label={`Select article: ${p.title}`}
                        className="h-4 w-4 cursor-pointer accent-lime"
                      />
                    </td>
                  )}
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
                      <form action={duplicateArticle.bind(null, id)}>
                        <button className="text-muted hover:text-text">Duplicate</button>
                      </form>
                      {canDelete && (
                        <button type="button" onClick={() => setConfirmIds([id])} className="text-[#d92d20] hover:underline">
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={cols} className="px-4 py-10 text-center text-muted">
                  No articles match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {confirmIds && (
        <DeleteModal count={confirmRows.length} titles={confirmRows.map((r) => r.title)} liveCount={liveCount} busy={busy} onCancel={closeModal} onConfirm={runDelete} />
      )}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-line bg-panel px-4 py-2 text-sm text-text">
          {toast}
        </div>
      )}
    </>
  );
}

function DeleteModal(props: { count: number; titles: string[]; liveCount: number; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { count, titles, liveCount, busy, onCancel, onConfirm } = props;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancel = useRef(onCancel);
  useEffect(() => {
    cancel.current = onCancel;
  });
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-labelledby="del-title" className="w-full max-w-md rounded-2xl border border-line bg-panel p-6 text-sm" onClick={(e) => e.stopPropagation()}>
        <h2 id="del-title" className="text-lg font-semibold text-text">
          Delete {plural(count)}?
        </h2>
        <p className="mt-2 text-muted">This permanently removes the selected articles, their history and their URLs. This can’t be undone.</p>
        {liveCount > 0 && (
          <p className="mt-3 font-medium text-[#d92d20]">
            {liveCount === count && count === 1 ? "This article is live." : `${liveCount} of these ${liveCount === 1 ? "is" : "are"} live.`} {liveCount === 1 ? "Its" : "Their"} /blog/ link{liveCount === 1 ? "" : "s"} will stop working.
          </p>
        )}
        <ul className="mt-3 max-h-48 list-disc overflow-y-auto rounded-xl border border-line py-2 pl-8 pr-3 text-text">
          {titles.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={busy} className="admin-btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} aria-busy={busy} className="rounded-full bg-[#d92d20] px-4 py-2 font-medium text-white hover:bg-[#b42318] disabled:opacity-60">
            {busy ? "Deleting…" : `Delete ${plural(count)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
