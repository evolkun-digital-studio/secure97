"use client";

import { useState } from "react";
import { AlertTriangle, ImageIcon, Link2, RefreshCw } from "lucide-react";
import type { StyleWarning } from "@/lib/style-guide";
import { WORD_RANGE } from "@/lib/blog";

// Editable preview of an AI-generated (or AI-optimised imported) article, before it touches the editor.

export type Draft = {
  title: string;
  metaTitle: string;
  metaDescription: string;
  slug: string;
  excerpt: string;
  html: string;
  words: number;
  faqs: { q: string; a: string }[];
  tags: string[];
  reviewFlags: { section: string; note: string }[];
  citations: { title: string; url: string }[];
  internalLinks: { anchorText: string; slug: string; reason: string }[];
  imageKeywords: { section: string; query: string }[];
  imageAltSuggestions: { section: string; alt: string }[];
  outline: { level: 2 | 3; heading: string }[];
};

export type ApplyOptions = { mode: "replace" | "append"; fillFields: boolean };

const tabs = ["Article", "SEO & meta", "FAQs", "Images & links", "Review"] as const;

export function DraftPreview({
  draft,
  onChange,
  styleWarnings,
  warnings,
  usage,
  busy,
  onRegenerate,
  onApply,
  onSearchImages,
  hasContent,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  styleWarnings: StyleWarning[];
  warnings: string[];
  usage: string;
  busy: boolean;
  onRegenerate?: () => void;
  onApply: (o: ApplyOptions) => void;
  onSearchImages?: (q: string) => void;
  hasContent: boolean;
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Article");
  const [mode, setMode] = useState<ApplyOptions["mode"]>(hasContent ? "replace" : "replace");
  const [fill, setFill] = useState(true);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => onChange({ ...draft, [k]: v });
  const inRange = draft.words >= WORD_RANGE.min && draft.words <= WORD_RANGE.max;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#eceef1] pb-3">
        <div role="tablist" className="flex flex-wrap gap-1">
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-full px-3 py-1.5 text-sm ${tab === t ? "bg-[#15181d] text-white" : "text-[#50565f] hover:bg-[#f1f2f4]"}`}
            >
              {t}
              {t === "Review" && draft.reviewFlags.length > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-[#15181d]">{draft.reviewFlags.length}</span>}
            </button>
          ))}
        </div>
        <span className={`ml-auto text-sm ${inRange ? "text-emerald-700" : "text-[#b26b00]"}`}>{draft.words} words</span>
        {usage && <span className="text-xs text-[#8a9099]">{usage}</span>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto py-4">
        {tab === "Article" && (
          <>
            <input aria-label="Title" value={draft.title} onChange={(e) => set("title", e.target.value)} className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none" />
            <textarea aria-label="Summary" value={draft.excerpt} onChange={(e) => set("excerpt", e.target.value)} rows={2} className="mt-2 w-full resize-none bg-transparent text-lg text-[#3c4149] outline-none" />
            <p className="mb-2 mt-1 text-xs text-[#8a9099]">You can edit the text below before inserting it. Everything stays editable in the editor afterwards.</p>
            <div
              className="rt rt-editor rounded-2xl border border-[#eceef1] p-5 text-[16px]"
              contentEditable
              suppressContentEditableWarning
              // generated HTML has already been sanitized on the server
              dangerouslySetInnerHTML={{ __html: draft.html }}
              onBlur={(e) => set("html", e.currentTarget.innerHTML)}
            />
          </>
        )}

        {tab === "SEO & meta" && (
          <div className="space-y-4">
            <Labeled label="Meta title" count={draft.metaTitle.length} hint="About 50–60 characters">
              <input value={draft.metaTitle} onChange={(e) => set("metaTitle", e.target.value)} className="admin-input h-11" />
            </Labeled>
            <Labeled label="Meta description" count={draft.metaDescription.length} hint="About 140–160 characters">
              <textarea value={draft.metaDescription} onChange={(e) => set("metaDescription", e.target.value)} rows={3} className="admin-input resize-y" />
            </Labeled>
            <Labeled label="URL slug">
              <input value={draft.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} className="admin-input h-11" />
            </Labeled>
            <Labeled label="Tags">
              <input value={draft.tags.join(", ")} onChange={(e) => set("tags", e.target.value.split(",").map((t) => t.trim()).filter(Boolean))} className="admin-input h-11" />
            </Labeled>
            <div>
              <p className="text-[15px] font-medium">Outline</p>
              <ul className="mt-2 space-y-1 text-sm text-[#3c4149]">
                {draft.outline.map((o, i) => (
                  <li key={i} className={o.level === 3 ? "pl-5 text-[#50565f]" : "font-medium"}>
                    H{o.level} · {o.heading}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === "FAQs" && (
          <div className="space-y-3">
            {draft.faqs.map((f, i) => (
              <div key={i} className="space-y-2 rounded-2xl border border-[#eceef1] p-3">
                <input value={f.q} onChange={(e) => set("faqs", draft.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)))} className="admin-input h-10 font-medium" />
                <textarea value={f.a} onChange={(e) => set("faqs", draft.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} rows={3} className="admin-input resize-y" />
                <button type="button" onClick={() => set("faqs", draft.faqs.filter((_, j) => j !== i))} className="text-sm text-[#d92d20] hover:underline">
                  Remove
                </button>
              </div>
            ))}
            {!draft.faqs.length && <p className="text-sm text-[#50565f]">No FAQs.</p>}
            <p className="text-xs text-[#8a9099]">FAQs go to the article&apos;s FAQ section and FAQPage structured data.</p>
          </div>
        )}

        {tab === "Images & links" && (
          <div className="space-y-5 text-sm">
            <div>
              <p className="flex items-center gap-2 text-[15px] font-medium">
                <ImageIcon className="h-4 w-4" /> Stock image searches
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {draft.imageKeywords.map((k, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={!onSearchImages}
                    onClick={() => onSearchImages?.(k.query)}
                    title={k.section}
                    className="rounded-full border border-[#d5d8dd] px-3 py-1.5 hover:border-[#0b6bde] hover:text-[#0b6bde] disabled:opacity-60"
                  >
                    {k.query}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[15px] font-medium">ALT text ideas</p>
              <ul className="mt-2 space-y-1.5 text-[#3c4149]">
                {draft.imageAltSuggestions.map((a, i) => (
                  <li key={i}>
                    <span className="text-[#8a9099]">{a.section}:</span> {a.alt}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="flex items-center gap-2 text-[15px] font-medium">
                <Link2 className="h-4 w-4" /> Suggested internal links
              </p>
              {draft.internalLinks.length ? (
                <ul className="mt-2 space-y-1.5 text-[#3c4149]">
                  {draft.internalLinks.map((l, i) => (
                    <li key={i}>
                      “{l.anchorText}” → /blog/{l.slug} <span className="text-[#8a9099]">· {l.reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[#50565f]">None suggested.</p>
              )}
              <p className="mt-1 text-xs text-[#8a9099]">After inserting, add them from AI tab → Suggest internal links.</p>
            </div>
          </div>
        )}

        {tab === "Review" && (
          <div className="space-y-4 text-sm">
            <p className="rounded-xl bg-[#f1f2f4] p-3 text-[#3c4149]">
              AI text can be wrong or out of date. Check every claim, especially regulation, licensing and numbers, against current official sources (GCGRA) before publishing. An editor must mark the facts as verified before this article can go live.
            </p>
            {draft.reviewFlags.length > 0 && (
              <div>
                <p className="font-medium">Flagged for manual review</p>
                <ul className="mt-2 space-y-2">
                  {draft.reviewFlags.map((f, i) => (
                    <li key={i} className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        <b>{f.section}:</b> {f.note}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {draft.citations.length > 0 && (
              <div>
                <p className="font-medium">Sources cited</p>
                <ul className="mt-1 list-disc pl-5">
                  {draft.citations.map((c) => (
                    <li key={c.url}>
                      <a href={c.url} target="_blank" rel="noreferrer" className="text-[#0b6bde] underline">
                        {c.title || c.url}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(styleWarnings.length > 0 || warnings.length > 0) && (
              <div>
                <p className="font-medium">Style and generation notes</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-[#50565f]">
                  {warnings.map((w, i) => (
                    <li key={`w${i}`}>{w}</li>
                  ))}
                  {styleWarnings.map((w) => (
                    <li key={w.phrase}>
                      Uses “{w.phrase}”{w.count > 1 ? ` ${w.count} times` : ""}. Consider rewording.
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-[#eceef1] pt-3">
        {hasContent && (
          <select value={mode} onChange={(e) => setMode(e.target.value as ApplyOptions["mode"])} className="admin-input h-10 w-auto" aria-label="Insert mode">
            <option value="replace">Replace current article</option>
            <option value="append">Add to the end</option>
          </select>
        )}
        <label className="flex items-center gap-2 text-sm text-[#3c4149]">
          <input type="checkbox" checked={fill} onChange={(e) => setFill(e.target.checked)} /> Also fill title, summary, SEO, tags &amp; FAQs
        </label>
        <span className="ml-auto flex gap-2">
          {onRegenerate && (
            <button type="button" disabled={busy} onClick={onRegenerate} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#f1f2f4] px-4 text-[15px] font-medium hover:bg-[#e6e8eb] disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> Regenerate
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => onApply({ mode, fillFields: fill })} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#0b6bde] px-4 text-[15px] font-semibold text-white hover:bg-[#0a5cc0] disabled:opacity-50">
            Insert into editor
          </button>
        </span>
      </div>
    </div>
  );
}

function Labeled({ label, count, hint, children }: { label: string; count?: number; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-[15px] font-medium">
        {label}
        {count !== undefined && <span className="text-xs font-normal text-[#8a9099]">{count} chars{hint ? ` · ${hint}` : ""}</span>}
      </span>
      {children}
    </label>
  );
}
