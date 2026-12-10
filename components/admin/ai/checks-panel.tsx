"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/react";
import { AlertTriangle, CheckCircle2, Circle, Info, Loader2, ShieldCheck, XCircle } from "lucide-react";
import type { FactCheckState, PostEditorial } from "@/lib/blog";
import { qualitySummary, type QItem } from "@/lib/content-quality";
import type { OriginalityReport } from "@/lib/server/originality";
import { postJson } from "@/lib/admin-api";
import { selectText } from "./editor-utils";

const ICON = {
  good: <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />,
  warn: <Circle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />,
  bad: <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#d92d20]" />,
  info: <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8a9099]" />,
};

export function Checklist({ items, onAction }: { items: QItem[]; onAction: (a: NonNullable<QItem["action"]>) => void }) {
  const s = qualitySummary(items);
  const order = { bad: 0, warn: 1, info: 2, good: 3 };
  return (
    <div>
      <p className="mb-3 text-sm text-[#50565f]">
        {s.bad ? <b className="text-[#d92d20]">{s.bad} to fix</b> : <b className="text-emerald-700">Nothing blocking</b>} · {s.warn} to consider · {s.good} done
      </p>
      <ul className="space-y-3">
        {[...items]
          .sort((a, b) => order[a.level] - order[b.level])
          .map((c) => (
            <li key={c.key} className="flex gap-2.5 text-sm leading-snug">
              {ICON[c.level]}
              <span className="min-w-0">
                <span className="font-medium text-[#15181d]">{c.label}</span>
                <span className="block text-[#50565f]">{c.detail}</span>
                {c.action && c.level !== "good" && (
                  <button type="button" onClick={() => onAction(c.action!)} className="mt-0.5 text-xs font-medium text-[#0b6bde] hover:underline">
                    {c.action === "seo" ? "Open SEO settings" : c.action === "ai" ? "Open AI tools" : c.action === "cover" ? "Edit featured image" : c.action === "publish" ? "Open publishing settings" : "Go to checks"}
                  </button>
                )}
              </span>
            </li>
          ))}
      </ul>
    </div>
  );
}

export function FactCheck({
  editorial,
  canVerify,
  readOnly,
  onChange,
}: {
  editorial: PostEditorial;
  canVerify: boolean;
  readOnly: boolean;
  onChange: (patch: Partial<PostEditorial>) => void;
}) {
  const state: FactCheckState = editorial.factCheck ?? "unchecked";
  const flags = editorial.reviewFlags ?? [];
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className={`h-5 w-5 ${state === "verified" ? "text-emerald-600" : "text-[#8a9099]"}`} />
        <select
          value={state}
          disabled={readOnly}
          onChange={(e) => onChange({ factCheck: e.target.value as FactCheckState })}
          className="admin-input h-10"
          aria-label="Fact check status"
        >
          <option value="unchecked">Not reviewed</option>
          <option value="needs_review">Needs review</option>
          <option value="verified" disabled={!canVerify}>
            Verified{canVerify ? "" : " (editors only)"}
          </option>
        </select>
      </div>
      <p className="text-xs leading-relaxed text-[#50565f]">
        {editorial.aiAssisted ? "This article contains AI-assisted text, so it can't be published until an editor verifies it. " : ""}
        Check regulatory, licensing, legal and numerical claims against current official sources (GCGRA). Never state that Secure 97 holds a licence unless it&apos;s confirmed.
        {editorial.factCheckedBy && state === "verified" && ` Verified by ${editorial.factCheckedBy}${editorial.factCheckedAt ? ` on ${new Date(editorial.factCheckedAt).toLocaleDateString()}` : ""}.`}
      </p>
      {flags.length > 0 && (
        <ul className="space-y-2">
          {flags.map((f, i) => (
            <li key={i} className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">
                <b>{f.section}:</b> {f.note}
              </span>
              {!readOnly && (
                <button type="button" title="Mark as handled" onClick={() => onChange({ reviewFlags: flags.filter((_, j) => j !== i) })} className="shrink-0 text-xs underline">
                  Done
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function OriginalityPanel({
  editor,
  getInput,
  externalAvailable,
  report,
  onReport,
  onRegenerate,
  readOnly,
}: {
  editor: Editor | null;
  getInput: () => { id: string | null; title: string; html: string; metaTitle?: string; metaDescription?: string };
  externalAvailable: boolean;
  report: OriginalityReport | null;
  onReport: (r: OriginalityReport) => void;
  onRegenerate: (snippet: string) => void;
  readOnly: boolean;
}) {
  const [busy, setBusy] = useState<"internal" | "external" | null>(null);
  const [error, setError] = useState("");

  const run = async (external: boolean) => {
    setBusy(external ? "external" : "internal");
    setError("");
    try {
      onReport(await postJson<OriginalityReport>("/api/admin/originality", { ...getInput(), external }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const status = report?.internal.status;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!!busy} onClick={() => run(false)} className="inline-flex h-9 items-center gap-2 rounded-full bg-[#f1f2f4] px-3.5 font-medium hover:bg-[#e6e8eb] disabled:opacity-50">
          {busy === "internal" && <Loader2 className="h-4 w-4 animate-spin" />} {report ? "Re-check" : "Check originality"}
        </button>
        {externalAvailable && (
          <button type="button" disabled={!!busy} onClick={() => run(true)} className="inline-flex h-9 items-center gap-2 rounded-full bg-[#f1f2f4] px-3.5 font-medium hover:bg-[#e6e8eb] disabled:opacity-50">
            {busy === "external" && <Loader2 className="h-4 w-4 animate-spin" />} Also check the web
          </button>
        )}
      </div>
      {error && <p className="text-[#b42318]">{error}</p>}
      {!report && !busy && <p className="text-xs text-[#8a9099]">Compares this draft with every live Secure 97 article to find copied or near-copied passages and duplicate titles or descriptions.{externalAvailable ? " The web check uses your plagiarism API and may cost credits." : ""}</p>}
      {report && (
        <>
          <dl className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#f7f8f9] p-2.5">
              <dt className="text-xs text-[#50565f]">Internal duplicate status</dt>
              <dd className={`font-semibold ${status === "review" ? "text-[#d92d20]" : status === "minor" ? "text-amber-600" : "text-emerald-700"}`}>
                {status === "review" ? "Needs rewriting" : status === "minor" ? "Minor overlap" : "Clear"}
              </dd>
              <dd className="text-xs text-[#8a9099]">
                {pct(report.internal.overlap)} of 5-word phrases shared · {report.comparedWith} articles compared
              </dd>
            </div>
            <div className="rounded-xl bg-[#f7f8f9] p-2.5">
              <dt className="text-xs text-[#50565f]">External similarity</dt>
              {report.external?.score != null ? (
                <dd className={`font-semibold ${report.external.score >= 15 ? "text-[#d92d20]" : "text-emerald-700"}`}>
                  {report.external.score}% <span className="text-xs font-normal text-[#8a9099]">({report.external.provider})</span>
                </dd>
              ) : (
                <dd className="text-xs text-[#50565f]">{report.external?.message ?? (externalAvailable ? "Not run yet." : "No external API configured.")}</dd>
              )}
            </div>
          </dl>
          {report.internal.flagged.length > 0 && (
            <div>
              <p className="font-medium">Potentially duplicated passages</p>
              <ul className="mt-2 space-y-2">
                {report.internal.flagged.map((f, i) => (
                  <li key={i} className="rounded-xl border border-[#fecdca] bg-[#fff6f5] p-2.5">
                    <p className="line-clamp-3 text-[#3c4149]">
                      <Highlight text={f.text} phrases={f.phrases} />
                    </p>
                    <p className="mt-1 text-xs text-[#50565f]">
                      {pct(f.overlap)} matches <a href={`/blog/${f.matchSlug}`} target="_blank" rel="noreferrer" className="underline">{f.matchTitle}</a>
                    </p>
                    <div className="mt-1.5 flex gap-3 text-xs font-medium">
                      <button type="button" className="text-[#0b6bde] hover:underline" onClick={() => editor && !selectText(editor, f.text) && setError("That passage has changed or moved.")}>
                        Show in editor
                      </button>
                      {!readOnly && (
                        <button
                          type="button"
                          className="text-[#0b6bde] hover:underline"
                          onClick={() => {
                            if (editor && selectText(editor, f.text)) onRegenerate(f.text);
                            else setError("That passage has changed or moved.");
                          }}
                        >
                          Regenerate with AI
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.external?.matches && report.external.matches.length > 0 && (
            <div>
              <p className="font-medium">Similar pages on the web</p>
              <ul className="mt-1 space-y-1">
                {report.external.matches.map((m) => (
                  <li key={m.url} className="truncate">
                    <a href={m.url} target="_blank" rel="noreferrer" className="text-[#0b6bde] underline">
                      {m.url}
                    </a>
                    {m.score != null && <span className="text-xs text-[#8a9099]"> · {m.score}%</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {report.metadata.length > 0 && (
            <ul className="space-y-1 text-[#b42318]">
              {report.metadata.map((m, i) => (
                <li key={i}>
                  {m.field} is very close to “{m.matchTitle}”.
                </li>
              ))}
            </ul>
          )}
          <div>
            <p className="font-medium">Suggestions</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-[#50565f]">
              {report.suggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-[#8a9099]">
            Checked {new Date(report.checkedAt).toLocaleTimeString()}. The internal check measures shared wording with your own articles; it can&apos;t prove a text is original, and no score here is a guarantee.
          </p>
        </>
      )}
    </div>
  );
}

/** Marks the shared 5-word phrases inside a flagged passage. */
function Highlight({ text, phrases }: { text: string; phrases: string[] }) {
  const words = text.split(/(\s+)/);
  const norm = (w: string) => w.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");
  const tokens = words.filter((w) => w.trim()).map(norm);
  const marked = new Set<number>();
  for (const p of phrases) {
    const ps = p.split(" ");
    for (let i = 0; i + ps.length <= tokens.length; i++) if (ps.every((x, j) => tokens[i + j] === x)) for (let j = 0; j < ps.length; j++) marked.add(i + j);
  }
  let k = -1;
  return (
    <>
      {words.map((w, i) => {
        if (!w.trim()) return w;
        k++;
        return marked.has(k) ? (
          <mark key={i} className="rounded bg-[#ffe2a8] px-0.5">
            {w}
          </mark>
        ) : (
          w
        );
      })}
    </>
  );
}
