"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, Loader2, Sparkles, X } from "lucide-react";
import type { ImportResult } from "@/lib/server/doc-import";
import { fmtUsage, postForm, type AiResult } from "@/lib/admin-api";
import { DraftPreview, type ApplyOptions, type Draft } from "./article-draft";
import { toDraft } from "./ai-writer";

const ACCEPT = ".pdf,.docx,.txt,.md,.markdown,.html,.htm,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/html";
const MAX = 10 * 1024 * 1024;

export type ImportApply = { draft: Draft; options: ApplyOptions; optimised: boolean };

/** Import a PDF/DOCX/TXT/MD/HTML file: as-is, or rewritten and optimised by AI. Always reviewed before it reaches the editor. */
export function ImportDialog({
  articleId,
  keyword,
  hasContent,
  aiEnabled,
  onClose,
  onApply,
}: {
  articleId: string | null;
  keyword: string;
  hasContent: boolean;
  aiEnabled: boolean;
  onClose: () => void;
  onApply: (a: ImportApply) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"original" | "optimise">("original");
  const [kw, setKw] = useState(keyword);
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doc, setDoc] = useState<ImportResult | null>(null);
  const [ai, setAi] = useState<AiResult<"article"> | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const pick = (f: File | undefined) => {
    setError("");
    if (!f) return;
    if (/\.doc$/i.test(f.name)) return setError("Old .doc files can't be read reliably. Save it as .docx in Word or Google Docs, then import.");
    if (!/\.(pdf|docx|txt|md|markdown|html?)$/i.test(f.name)) return setError("Choose a PDF, DOCX, TXT, Markdown or HTML file.");
    if (f.size > MAX) return setError("Files can be up to 10 MB.");
    setFile(f);
  };

  const run = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    abort.current = new AbortController();
    const fd = new FormData();
    fd.append("file", file);
    fd.append("mode", mode);
    fd.append("keyword", kw);
    fd.append("instructions", instructions);
    if (articleId) fd.append("articleId", articleId);
    try {
      const r = await postForm<{ import: ImportResult; ai?: AiResult<"article"> }>("/api/admin/import", fd, abort.current.signal);
      setDoc(r.import);
      setAi(r.ai ?? null);
      setDraft(
        r.ai
          ? toDraft(r.ai.data)
          : {
              title: r.import.title,
              metaTitle: "",
              metaDescription: "",
              slug: "",
              excerpt: r.import.excerpt,
              html: r.import.html,
              words: r.import.words,
              faqs: r.import.faq,
              tags: [],
              reviewFlags: [],
              citations: [],
              internalLinks: [],
              imageKeywords: [],
              imageAltSuggestions: [],
              outline: [],
            },
      );
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] grid place-items-center bg-black/40 p-4" onMouseDown={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Import document" onMouseDown={(e) => e.stopPropagation()} className={`flex max-h-[92dvh] w-full flex-col rounded-2xl bg-white p-5 shadow-2xl ${draft ? "max-w-4xl" : "max-w-lg"}`}>
        <div className="mb-4 flex items-center gap-2">
          <FileUp className="h-5 w-5 text-[#50565f]" />
          <h2 className="text-lg font-semibold">Import document</h2>
          <button type="button" disabled={busy} onClick={onClose} aria-label="Close" className="ml-auto rounded-lg p-1 text-[#8a9099] hover:bg-[#f1f2f4]">
            <X className="h-5 w-5" />
          </button>
        </div>
        {error && (
          <p role="alert" className="mb-3 rounded-xl bg-[#fdecea] p-3 text-sm text-[#b42318]">
            {error}
          </p>
        )}

        {draft && doc ? (
          <>
            <p className="mb-3 text-sm text-[#50565f]">
              Imported <b>{file?.name}</b> ({doc.kind.toUpperCase()}){ai ? ", then rewritten by AI" : ""}. Review it below; nothing is saved until you save the article.
            </p>
            {doc.warnings.length > 0 && (
              <ul className="mb-3 list-disc space-y-0.5 rounded-xl bg-amber-50 p-3 pl-7 text-sm text-amber-900">
                {doc.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
            <DraftPreview
              draft={draft}
              onChange={setDraft}
              styleWarnings={ai?.styleWarnings ?? []}
              warnings={ai?.warnings ?? []}
              usage={ai ? fmtUsage(ai.usage) : ""}
              busy={busy}
              hasContent={hasContent}
              onRegenerate={ai ? run : undefined}
              onApply={(options) => onApply({ draft, options, optimised: !!ai })}
            />
          </>
        ) : (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                pick(e.dataTransfer.files[0]);
              }}
              onClick={() => inputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed px-5 py-8 text-center transition ${drag ? "border-[#0b6bde] bg-[#f0f6ff]" : "border-[#d5d8dd] hover:border-[#0b6bde]"}`}
            >
              <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => pick(e.target.files?.[0])} />
              <p className="font-medium">{file ? file.name : "Drop a file here or click to choose"}</p>
              <p className="mt-1 text-sm text-[#8a9099]">{file ? `${Math.round(file.size / 1024)} KB` : "PDF, DOCX, TXT, Markdown or HTML · up to 10 MB"}</p>
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-[15px] font-medium">How to import</legend>
              <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${mode === "original" ? "border-[#0b6bde] bg-[#f7faff]" : "border-[#e4e6ea]"}`}>
                <input type="radio" name="mode" checked={mode === "original"} onChange={() => setMode("original")} className="mt-1" />
                <span>
                  <span className="block font-medium">Import original</span>
                  <span className="text-sm text-[#50565f]">Keep the document&apos;s text, headings, lists, links, tables and images as they are.</span>
                </span>
              </label>
              <label className={`flex gap-3 rounded-xl border p-3 ${!aiEnabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${mode === "optimise" ? "border-[#0b6bde] bg-[#f7faff]" : "border-[#e4e6ea]"}`}>
                <input type="radio" name="mode" disabled={!aiEnabled} checked={mode === "optimise"} onChange={() => setMode("optimise")} className="mt-1" />
                <span>
                  <span className="flex items-center gap-1.5 font-medium">
                    <Sparkles className="h-4 w-4 text-[#0b6bde]" /> Import &amp; optimise with AI
                  </span>
                  <span className="text-sm text-[#50565f]">{aiEnabled ? "Improve structure, readability, tone and SEO, keeping the document's facts. Adds meta, FAQs and tags." : "AI isn't configured on this server."}</span>
                </span>
              </label>
            </fieldset>
            {mode === "optimise" && (
              <>
                <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Primary keyword (optional)" className="admin-input h-11" maxLength={100} />
                <textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={2} placeholder="Extra instructions (optional)" maxLength={2000} className="admin-input resize-y" />
              </>
            )}
            <div className="flex items-center gap-3">
              <button type="button" disabled={!file || busy} onClick={run} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#0b6bde] px-4 text-[15px] font-semibold text-white hover:bg-[#0a5cc0] disabled:opacity-50">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? (mode === "optimise" ? "Reading and rewriting…" : "Reading…") : "Import"}
              </button>
              {busy && (
                <button type="button" onClick={() => abort.current?.abort()} className="text-sm text-[#50565f] hover:underline">
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
