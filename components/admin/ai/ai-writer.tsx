"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ListTree, Loader2, Sparkles, X } from "lucide-react";
import { SEARCH_INTENTS, TONES } from "@/lib/ai-options";
import type { Brief, OutlineOutput } from "@/lib/ai-schemas";
import { aiRequest, fmtUsage, type AiResult } from "@/lib/admin-api";
import { WORD_RANGE } from "@/lib/blog";
import { DraftPreview, type ApplyOptions, type Draft } from "./article-draft";

export type WriterSeed = { topic: string; primaryKeyword: string; secondaryKeywords: string[]; category: string };

export const toDraft = (r: AiResult<"article">["data"]): Draft => ({
  title: r.title,
  metaTitle: r.metaTitle,
  metaDescription: r.metaDescription,
  slug: r.slug,
  excerpt: r.excerpt,
  html: r.html,
  words: r.words,
  faqs: r.faqs,
  tags: r.tags,
  reviewFlags: r.reviewFlags,
  citations: r.citations,
  internalLinks: r.internalLinks,
  imageKeywords: r.imageKeywords,
  imageAltSuggestions: r.imageAltSuggestions,
  outline: r.outline,
});

/** Full-screen "Generate with AI" workspace: brief → outline or full draft → review → insert. */
export function AiWriter({
  seed,
  articleId,
  startWith,
  hasContent,
  onClose,
  onApply,
  onSearchImages,
}: {
  seed: WriterSeed;
  articleId: string | null;
  startWith: "article" | "outline";
  hasContent: boolean;
  onClose: () => void;
  onApply: (draft: Draft, o: ApplyOptions, brief: Brief) => void;
  onSearchImages: (q: string) => void;
}) {
  const [brief, setBrief] = useState<Brief>({
    topic: seed.topic,
    primaryKeyword: seed.primaryKeyword,
    secondaryKeywords: seed.secondaryKeywords,
    audience: "Adults in the UAE who want clear, factual information",
    country: "United Arab Emirates",
    intent: "informational",
    tone: "conversational",
    wordCount: 900,
    referenceUrls: [],
    instructions: "",
    category: seed.category,
  });
  const [refsText, setRefsText] = useState("");
  const [busy, setBusy] = useState<null | "article" | "outline">(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AiResult<"article"> | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [outline, setOutline] = useState<OutlineOutput | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const set = <K extends keyof Brief>(k: K, v: Brief[K]) => setBrief((b) => ({ ...b, [k]: v }));
  const urls = refsText
    .split(/\s+/)
    .map((u) => u.trim())
    .filter(Boolean);
  const badUrl = urls.find((u) => !/^https?:\/\/[^\s]+\.[^\s]+/.test(u));

  const run = async (task: "article" | "outline", extra = "") => {
    if (busy) return;
    if (brief.topic.trim().length < 3) return setError("Add a topic or working title.");
    if (badUrl) return setError(`“${badUrl}” isn't a valid web address.`);
    if (urls.length > 5) return setError("Use up to 5 reference URLs.");
    setError("");
    setBusy(task);
    abort.current = new AbortController();
    const b = { ...brief, referenceUrls: urls, instructions: [brief.instructions, extra].filter(Boolean).join("\n\n").slice(0, 2000) };
    try {
      if (task === "outline") {
        const r = await aiRequest({ task: "outline", brief: b, articleId }, abort.current.signal);
        setOutline(r.data);
      } else {
        const r = await aiRequest({ task: "article", brief: b, articleId }, abort.current.signal);
        setResult(r);
        setDraft(toDraft(r.data));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const writeFromOutline = () =>
    outline &&
    run(
      "article",
      `Follow this approved outline and angle.\nAngle: ${outline.angle}\n${outline.outline.map((o) => `${o.level === 2 ? "H2" : "  H3"}: ${o.heading} (${o.notes})`).join("\n")}`,
    );

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-white" role="dialog" aria-modal="true" aria-label="AI content writer">
      <header className="flex h-[58px] shrink-0 items-center gap-3 border-b border-[#eceef1] bg-[#f7f8f9] px-4">
        {draft ? (
          <button type="button" onClick={() => (setDraft(null), setResult(null))} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-[#eceef1]" aria-label="Back to brief">
            <ArrowLeft className="h-5 w-5" />
          </button>
        ) : (
          <span className="grid h-10 w-10 place-items-center text-[#0b6bde]">
            <Sparkles className="h-5 w-5" />
          </span>
        )}
        <div>
          <p className="text-[17px] font-medium leading-tight">AI content writer</p>
          <p className="text-sm text-[#50565f]">{draft ? "Review and edit, then insert. Nothing is saved or published automatically." : "Describe the article. The AI drafts it; you review and publish."}</p>
        </div>
        <button type="button" disabled={!!busy} onClick={onClose} className="ml-auto grid h-10 w-10 place-items-center rounded-xl hover:bg-[#eceef1] disabled:opacity-40" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </header>

      {error && (
        <p role="alert" className="bg-[#fdecea] px-5 py-2 text-sm text-[#b42318]">
          {error}
        </p>
      )}

      {draft && result ? (
        <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-5 py-4">
          <DraftPreview
            draft={draft}
            onChange={setDraft}
            styleWarnings={result.styleWarnings}
            warnings={result.warnings ?? []}
            usage={fmtUsage(result.usage)}
            busy={!!busy}
            hasContent={hasContent}
            onRegenerate={() => run("article")}
            onApply={(o) => onApply(draft, o, { ...brief, referenceUrls: urls })}
            onSearchImages={onSearchImages}
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid max-w-5xl gap-8 px-5 py-8 lg:grid-cols-[1fr_340px]">
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                run(startWith);
              }}
            >
              <F label="Article topic or title" required>
                <input autoFocus value={brief.topic} onChange={(e) => set("topic", e.target.value)} placeholder="e.g. How the house edge works in roulette" className="admin-input h-11" maxLength={300} />
              </F>
              <div className="grid gap-5 sm:grid-cols-2">
                <F label="Primary keyword">
                  <input value={brief.primaryKeyword} onChange={(e) => set("primaryKeyword", e.target.value)} placeholder="e.g. roulette house edge" className="admin-input h-11" maxLength={100} />
                </F>
                <F label="Secondary keywords" hint="Comma separated">
                  <input value={brief.secondaryKeywords.join(", ")} onChange={(e) => set("secondaryKeywords", e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 15))} className="admin-input h-11" />
                </F>
                <F label="Target audience">
                  <input value={brief.audience} onChange={(e) => set("audience", e.target.value)} className="admin-input h-11" maxLength={300} />
                </F>
                <F label="Target country">
                  <input value={brief.country} onChange={(e) => set("country", e.target.value)} className="admin-input h-11" maxLength={80} />
                </F>
                <F label="Search intent">
                  <select value={brief.intent} onChange={(e) => set("intent", e.target.value as Brief["intent"])} className="admin-input h-11 capitalize">
                    {SEARCH_INTENTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </F>
                <F label="Content tone">
                  <select value={brief.tone} onChange={(e) => set("tone", e.target.value as Brief["tone"])} className="admin-input h-11 capitalize">
                    {TONES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </F>
              </div>
              <F label={`Word count: ${brief.wordCount}`} hint={`${WORD_RANGE.min}–${WORD_RANGE.max} words`}>
                <input type="range" min={WORD_RANGE.min} max={WORD_RANGE.max} step={50} value={brief.wordCount} onChange={(e) => set("wordCount", Number(e.target.value))} className="w-full accent-[#0b6bde]" />
              </F>
              <F label="Reference URLs" hint="Up to 5, one per line. The server reads them so the AI can cite them; it won't cite anything else.">
                <textarea value={refsText} onChange={(e) => setRefsText(e.target.value)} rows={3} placeholder="https://www.gcgra.gov.ae/…" className="admin-input resize-y font-mono text-sm" />
              </F>
              <F label="Additional instructions">
                <textarea value={brief.instructions} onChange={(e) => set("instructions", e.target.value)} rows={4} maxLength={2000} placeholder="Angle, points to cover, things to avoid…" className="admin-input resize-y" />
              </F>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!!busy} onClick={() => run("article")} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0b6bde] px-5 text-[15px] font-semibold text-white hover:bg-[#0a5cc0] disabled:opacity-50">
                  {busy === "article" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {busy === "article" ? "Writing… (up to a minute)" : "Generate full article"}
                </button>
                <button type="button" disabled={!!busy} onClick={() => run("outline")} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#f1f2f4] px-5 text-[15px] font-medium hover:bg-[#e6e8eb] disabled:opacity-50">
                  {busy === "outline" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListTree className="h-4 w-4" />} Generate outline
                </button>
                {busy && (
                  <button type="button" onClick={() => abort.current?.abort()} className="text-sm text-[#50565f] hover:underline">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <aside className="space-y-4">
              {outline ? (
                <div className="rounded-2xl border border-[#eceef1] p-4">
                  <p className="text-sm text-[#8a9099]">Proposed outline</p>
                  <p className="mt-1 font-semibold">{outline.title}</p>
                  <p className="mt-1 text-sm text-[#50565f]">{outline.angle}</p>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {outline.outline.map((o, i) => (
                      <li key={i} className={o.level === 3 ? "pl-4 text-[#50565f]" : "font-medium"}>
                        {o.heading}
                        <span className="block text-xs font-normal text-[#8a9099]">{o.notes}</span>
                      </li>
                    ))}
                  </ul>
                  {outline.reviewFlags.length > 0 && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{outline.reviewFlags.length} section(s) will need fact-checking.</p>}
                  <button type="button" disabled={!!busy} onClick={writeFromOutline} className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[#0b6bde] px-4 text-sm font-semibold text-white disabled:opacity-50">
                    <Sparkles className="h-4 w-4" /> Write article from this outline
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#f7f8f9] p-4 text-sm leading-relaxed text-[#50565f]">
                  <p className="font-medium text-[#15181d]">What you get</p>
                  <p className="mt-1">A {WORD_RANGE.min}–{WORD_RANGE.max} word draft with H2/H3 structure, FAQs, meta title and description, slug, excerpt, tags, internal link and stock image ideas, and ALT text suggestions.</p>
                  <p className="mt-3 font-medium text-[#15181d]">Guardrails</p>
                  <p className="mt-1">Written for a UAE audience with a 21+ notice. The AI is told not to invent statistics, quotes, licences or links, and flags regulatory claims for you to verify. Every AI draft needs an editor&apos;s fact check before it can be published.</p>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}

function F({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-medium text-[#15181d]">
        {label}
        {required && <span className="text-[#d92d20]"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#8a9099]">{hint}</span>}
    </label>
  );
}
