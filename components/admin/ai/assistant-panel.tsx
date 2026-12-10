"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import {
  AlignLeft,
  Check,
  FileText,
  Heading,
  ImageIcon,
  Languages,
  Link2,
  ListTree,
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  RefreshCw,
  Search,
  Sparkles,
  SpellCheck,
  Type,
  Wand2,
  X,
} from "lucide-react";
import type { RewriteOp } from "@/lib/ai-options";
import type { ArticleContext, HeadingsOutput, SeoOutput } from "@/lib/ai-schemas";
import { aiRequest, fmtUsage } from "@/lib/admin-api";
import type { StyleWarning } from "@/lib/style-guide";
import { applyHeadingChanges, captureSelection, linkPhrase, listImages, replaceCaptured, setImageAttrs, type Captured } from "./editor-utils";

export type AssistantApply = {
  metaTitle: (v: string) => void;
  metaDescription: (v: string) => void;
  faqs: (v: { q: string; a: string }[]) => void;
  seo: (v: Partial<SeoOutput>) => void;
  reviewFlags: (v: { section: string; note: string }[]) => void;
  markAiAssisted: () => void;
};

type Result =
  | { kind: "rewrite"; op: RewriteOp; cap: Captured; html: string; note: string }
  | { kind: "options"; field: "metaTitle" | "metaDescription"; options: string[] }
  | { kind: "faqs"; faqs: { q: string; a: string }[]; flags: { section: string; note: string }[] }
  | { kind: "headings"; data: HeadingsOutput; current: string[] }
  | { kind: "seo"; data: SeoOutput }
  | { kind: "links"; links: { anchorText: string; slug: string; reason: string }[] }
  | { kind: "alt"; items: { src: string; alt: string; decorative: boolean }[] }
  | { kind: "keywords"; keywords: { section: string; query: string }[] };

type Last = () => Promise<void>;

const REWRITE_TOOLS: { op: RewriteOp; label: string; icon: ReactNode; block?: boolean }[] = [
  { op: "rewrite", label: "Rewrite selected text", icon: <Wand2 className="h-4 w-4" /> },
  { op: "conversational", label: "Make more conversational", icon: <MessageCircle className="h-4 w-4" /> },
  { op: "readability", label: "Improve readability", icon: <AlignLeft className="h-4 w-4" /> },
  { op: "grammar", label: "Fix grammar", icon: <SpellCheck className="h-4 w-4" /> },
  { op: "simplify", label: "Simplify content", icon: <Type className="h-4 w-4" /> },
  { op: "expand", label: "Expand content", icon: <Maximize2 className="h-4 w-4" /> },
  { op: "shorten", label: "Shorten content", icon: <Minimize2 className="h-4 w-4" /> },
  { op: "regenerate", label: "Regenerate paragraph", icon: <RefreshCw className="h-4 w-4" />, block: true },
];

export function AssistantPanel({
  editor,
  context,
  articleId,
  readOnly,
  apply,
  openWriter,
  openImages,
  externalRequest,
  onExternalHandled,
}: {
  editor: Editor | null;
  context: () => ArticleContext;
  articleId: string | null;
  readOnly: boolean;
  apply: AssistantApply;
  openWriter: (mode: "article" | "outline") => void;
  openImages: (q?: string) => void;
  /** lets other panels (originality) start a paragraph rewrite here */
  externalRequest?: { op: RewriteOp; snippet: string; nonce: number } | null;
  onExternalHandled?: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [meta, setMeta] = useState<{ usage: string; style: StyleWarning[] }>({ usage: "", style: [] });
  const [note, setNote] = useState("");
  const [last, setLast] = useState<Last | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [hasSelection, setHasSelection] = useState(false);

  useEffect(() => {
    if (!editor) return;
    const update = () => setHasSelection(!editor.state.selection.empty);
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("selectionUpdate", update);
    };
  }, [editor]);

  const go = async (label: string, fn: Last) => {
    if (busy) return;
    setBusy(label);
    setError("");
    setLast(() => fn);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const rewrite = (op: RewriteOp, block = false, cap?: Captured | null) => {
    if (!editor) return;
    const c = cap ?? captureSelection(editor, block);
    if (!c) return setError("Put the cursor in a paragraph, or select the text you want to change.");
    const run = async () => {
      const r = await aiRequest({ task: "rewrite", op, selection: c.html, before: c.before, after: c.after, note, context: context(), articleId });
      setResult({ kind: "rewrite", op, cap: c, html: r.data.html, note: r.data.note });
      setMeta({ usage: fmtUsage(r.usage), style: r.styleWarnings });
    };
    go(REWRITE_TOOLS.find((t) => t.op === op)?.label ?? "Rewriting", run);
  };

  // originality panel → "regenerate flagged paragraph". A one-shot reaction to a
  // request from outside this panel (keyed by nonce), so setState here is intended.
  useEffect(() => {
    if (!externalRequest || !editor) return;
    const c = captureSelection(editor, true);
    onExternalHandled?.();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (c) rewrite(externalRequest.op, true, c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalRequest?.nonce]);

  const ctxTask = (task: "faqs" | "meta_title" | "meta_description" | "headings" | "seo" | "image_keywords" | "internal_links", label: string) => {
    const ctx = context();
    if (!ctx.html.replace(/<[^>]+>/g, "").trim()) return setError("Write or generate some content first.");
    go(label, async () => {
      if (task === "faqs") {
        const r = await aiRequest({ task, context: ctx, articleId });
        setResult({ kind: "faqs", faqs: r.data.faqs, flags: r.data.reviewFlags });
        setMeta({ usage: fmtUsage(r.usage), style: r.styleWarnings });
      } else if (task === "meta_title" || task === "meta_description") {
        const r = await aiRequest({ task, context: ctx, articleId });
        setResult({ kind: "options", field: task === "meta_title" ? "metaTitle" : "metaDescription", options: r.data.options });
        setMeta({ usage: fmtUsage(r.usage), style: r.styleWarnings });
      } else if (task === "headings") {
        const r = await aiRequest({ task, context: ctx, articleId });
        const current: string[] = [];
        editor?.state.doc.descendants((n) => {
          if (n.type.name === "heading") current.push(`H${n.attrs.level} · ${n.textContent}`);
        });
        setResult({ kind: "headings", data: r.data, current });
        setMeta({ usage: fmtUsage(r.usage), style: [] });
      } else if (task === "seo") {
        const r = await aiRequest({ task, context: ctx, articleId });
        setResult({ kind: "seo", data: r.data });
        setMeta({ usage: fmtUsage(r.usage), style: r.styleWarnings });
      } else if (task === "internal_links") {
        const r = await aiRequest({ task, context: ctx, articleId });
        setResult({ kind: "links", links: r.data.links });
        setMeta({ usage: fmtUsage(r.usage), style: [] });
      } else {
        const r = await aiRequest({ task: "image_keywords", context: ctx, articleId });
        setResult({ kind: "keywords", keywords: r.data.keywords });
        setMeta({ usage: fmtUsage(r.usage), style: [] });
      }
    });
  };

  const altText = () => {
    if (!editor) return;
    const imgs = listImages(editor).filter((i) => !i.decorative);
    if (!imgs.length) return setError("There are no images in the article yet.");
    go("Generating ALT text", async () => {
      const r = await aiRequest({ task: "alt_text", context: context(), images: imgs.map((i) => ({ src: i.src, near: i.near.slice(0, 1500) })), articleId });
      setResult({ kind: "alt", items: r.data.items });
      setMeta({ usage: fmtUsage(r.usage), style: [] });
    });
  };

  const accept = () => {
    if (!result || !editor) return;
    switch (result.kind) {
      case "rewrite": {
        const html = previewRef.current?.innerHTML ?? result.html;
        if (!replaceCaptured(editor, result.cap, html)) return setError("That text changed while the AI was working. Select it again and retry.");
        apply.markAiAssisted();
        break;
      }
      case "faqs":
        apply.faqs(result.faqs);
        if (result.flags.length) apply.reviewFlags(result.flags);
        apply.markAiAssisted();
        break;
      case "headings":
        applyHeadingChanges(editor, result.data.changes);
        break;
      case "alt": {
        const imgs = listImages(editor);
        for (const it of result.items) {
          const img = imgs.find((i) => i.src === it.src);
          if (img) setImageAttrs(editor, img.pos, { alt: it.decorative ? "" : it.alt, ...(img.type === "figure" && { decorative: it.decorative }) });
        }
        break;
      }
      default:
        return;
    }
    setResult(null);
  };

  const tool = (label: string, icon: ReactNode, onClick: () => void, disabled = false, hint?: string) => (
    <button
      key={label}
      type="button"
      disabled={!!busy || readOnly || disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={hint}
      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[15px] text-[#15181d] transition hover:bg-[#f1f2f4] disabled:opacity-45"
    >
      <span className="text-[#50565f]">{busy === label ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}</span>
      {label}
    </button>
  );

  return (
    <div className="px-5 pb-6">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={readOnly} onClick={() => openWriter("article")} className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#0b6bde] text-sm font-semibold text-white hover:bg-[#0a5cc0] disabled:opacity-50">
          <Sparkles className="h-4 w-4" /> Full article
        </button>
        <button type="button" disabled={readOnly} onClick={() => openWriter("outline")} className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#f1f2f4] text-sm font-medium hover:bg-[#e6e8eb] disabled:opacity-50">
          <ListTree className="h-4 w-4" /> Outline
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-3 flex gap-2 rounded-xl bg-[#fdecea] p-3 text-sm text-[#b42318]">
          {error}
          <button type="button" onClick={() => setError("")} className="ml-auto" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </p>
      )}

      {result && (
        <div className="mt-4 rounded-2xl border border-[#cfe0f7] bg-[#f7faff] p-3">
          <ResultView result={result} previewRef={previewRef} apply={apply} editor={editor} openImages={openImages} onDone={() => setResult(null)} />
          {meta.style.length > 0 && <p className="mt-2 text-xs text-[#b26b00]">Watch for: {meta.style.map((s) => `“${s.phrase}”`).join(", ")}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {["rewrite", "faqs", "headings", "alt"].includes(result.kind) && (
              <button type="button" onClick={accept} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0b6bde] px-3.5 text-sm font-semibold text-white hover:bg-[#0a5cc0]">
                <Check className="h-4 w-4" /> Accept
              </button>
            )}
            <button type="button" onClick={() => setResult(null)} className="inline-flex h-9 items-center rounded-full bg-white px-3.5 text-sm font-medium ring-1 ring-[#e4e6ea] hover:bg-[#f1f2f4]">
              {["rewrite", "faqs", "headings", "alt"].includes(result.kind) ? "Reject" : "Close"}
            </button>
            <button type="button" disabled={!!busy} onClick={() => last && go("Regenerating", last)} className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm text-[#0b6bde] hover:underline disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Regenerate
            </button>
            {meta.usage && <span className="ml-auto text-[11px] text-[#8a9099]">{meta.usage}</span>}
          </div>
        </div>
      )}

      <p className="mb-1 mt-5 text-xs font-medium uppercase tracking-wider text-[#8a9099]">{hasSelection ? "Selected text" : "Current paragraph (or select text)"}</p>
      {REWRITE_TOOLS.map((t) => tool(t.label, t.icon, () => rewrite(t.op, t.block)))}
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Optional: extra instruction for rewrites…" className="admin-input mt-2 h-10 text-sm" />

      <p className="mb-1 mt-5 text-xs font-medium uppercase tracking-wider text-[#8a9099]">Whole article</p>
      {tool("Generate FAQs", <FileText className="h-4 w-4" />, () => ctxTask("faqs", "Generate FAQs"))}
      {tool("Generate meta title", <Type className="h-4 w-4" />, () => ctxTask("meta_title", "Generate meta title"))}
      {tool("Generate meta description", <AlignLeft className="h-4 w-4" />, () => ctxTask("meta_description", "Generate meta description"))}
      {tool("Generate image ALT text", <ImageIcon className="h-4 w-4" />, altText)}
      {tool("Improve heading structure", <Heading className="h-4 w-4" />, () => ctxTask("headings", "Improve heading structure"))}
      {tool("Improve SEO", <Search className="h-4 w-4" />, () => ctxTask("seo", "Improve SEO"))}
      {tool("Suggest internal links", <Link2 className="h-4 w-4" />, () => ctxTask("internal_links", "Suggest internal links"))}
      {tool("Suggest stock image keywords", <Languages className="h-4 w-4" />, () => ctxTask("image_keywords", "Suggest stock image keywords"))}
      <p className="mt-4 text-xs leading-relaxed text-[#8a9099]">Tools change only the selected part, after you accept. AI-assisted articles need an editor&apos;s fact check before publishing.</p>
    </div>
  );
}

function ResultView({
  result,
  previewRef,
  apply,
  editor,
  openImages,
  onDone,
}: {
  result: Result;
  previewRef: React.RefObject<HTMLDivElement | null>;
  apply: AssistantApply;
  editor: Editor | null;
  openImages: (q?: string) => void;
  onDone: () => void;
}) {
  const [linked, setLinked] = useState<Set<number>>(new Set());
  switch (result.kind) {
    case "rewrite":
      return (
        <>
          <p className="mb-1.5 text-xs text-[#50565f]">Preview (editable):</p>
          <div
            ref={previewRef}
            contentEditable
            suppressContentEditableWarning
            className="rt rt-editor max-h-72 overflow-y-auto rounded-xl bg-white p-3 text-[15px] leading-relaxed ring-1 ring-[#e4e6ea]"
            dangerouslySetInnerHTML={{ __html: result.html }}
          />
          {result.note && <p className="mt-1.5 text-xs text-[#50565f]">{result.note}</p>}
        </>
      );
    case "options":
      return (
        <div className="space-y-2">
          <p className="text-xs text-[#50565f]">Pick one to use it:</p>
          {result.options.map((o, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                if (result.field === "metaTitle") apply.metaTitle(o);
                else apply.metaDescription(o);
                onDone();
              }}
              className="block w-full rounded-xl bg-white p-2.5 text-left text-sm ring-1 ring-[#e4e6ea] hover:ring-[#0b6bde]"
            >
              {o} <span className="text-xs text-[#8a9099]">· {o.length} chars</span>
            </button>
          ))}
        </div>
      );
    case "faqs":
      return (
        <ul className="space-y-2 text-sm">
          {result.faqs.map((f, i) => (
            <li key={i} className="rounded-xl bg-white p-2.5 ring-1 ring-[#e4e6ea]">
              <p className="font-medium">{f.q}</p>
              <p className="mt-1 text-[#3c4149]">{f.a}</p>
            </li>
          ))}
          <li className="text-xs text-[#50565f]">Accept adds these to the FAQ list (Extras tab).</li>
        </ul>
      );
    case "headings":
      return result.data.changes.length ? (
        <ul className="space-y-2 text-sm">
          {result.data.changes.map((c, i) => (
            <li key={i} className="rounded-xl bg-white p-2.5 ring-1 ring-[#e4e6ea]">
              <p className="text-[#8a9099] line-through">{result.current[c.index]}</p>
              <p className="font-medium">
                H{c.level} · {c.text}
              </p>
              <p className="text-xs text-[#50565f]">{c.reason}</p>
            </li>
          ))}
          {result.data.notes && <li className="text-xs text-[#50565f]">{result.data.notes}</li>}
        </ul>
      ) : (
        <p className="text-sm">The heading structure looks good. {result.data.notes}</p>
      );
    case "seo":
      return (
        <div className="space-y-2 text-sm">
          {(["metaTitle", "metaDescription", "slug"] as const).map((k) => (
            <div key={k} className="rounded-xl bg-white p-2.5 ring-1 ring-[#e4e6ea]">
              <p className="text-xs text-[#8a9099]">{k === "metaTitle" ? "Meta title" : k === "metaDescription" ? "Meta description" : "Slug"}</p>
              <p>{result.data[k]}</p>
              <button type="button" onClick={() => apply.seo({ [k]: result.data[k] })} className="mt-1 text-xs font-medium text-[#0b6bde] hover:underline">
                Use this
              </button>
            </div>
          ))}
          {result.data.secondaryKeywords.length > 0 && (
            <div className="rounded-xl bg-white p-2.5 ring-1 ring-[#e4e6ea]">
              <p className="text-xs text-[#8a9099]">Secondary keywords</p>
              <p>{result.data.secondaryKeywords.join(", ")}</p>
              <button type="button" onClick={() => apply.seo({ secondaryKeywords: result.data.secondaryKeywords })} className="mt-1 text-xs font-medium text-[#0b6bde] hover:underline">
                Use these
              </button>
            </div>
          )}
          <ul className="list-disc space-y-1 pl-4 text-[#3c4149]">
            {result.data.suggestions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      );
    case "links":
      return result.links.length ? (
        <ul className="space-y-2 text-sm">
          {result.links.map((l, i) => (
            <li key={i} className="rounded-xl bg-white p-2.5 ring-1 ring-[#e4e6ea]">
              <p>
                “{l.anchorText}” → <span className="text-[#0b6bde]">/blog/{l.slug}</span>
              </p>
              <p className="text-xs text-[#50565f]">{l.reason}</p>
              <button
                type="button"
                disabled={linked.has(i)}
                onClick={() => {
                  if (editor && linkPhrase(editor, l.anchorText, `/blog/${l.slug}`)) setLinked(new Set([...linked, i]));
                  else alert("That phrase wasn't found as plain text in the article.");
                }}
                className="mt-1 text-xs font-medium text-[#0b6bde] hover:underline disabled:text-emerald-700 disabled:no-underline"
              >
                {linked.has(i) ? "Linked ✓" : "Add link"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">No good internal link opportunities found.</p>
      );
    case "alt":
      return (
        <ul className="space-y-2 text-sm">
          {result.items.map((it, i) => (
            <li key={i} className="flex gap-2 rounded-xl bg-white p-2 ring-1 ring-[#e4e6ea]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.src} alt="" className="h-12 w-16 shrink-0 rounded-lg object-cover" />
              <span>{it.decorative ? <i className="text-[#8a9099]">Decorative (empty alt)</i> : it.alt}</span>
            </li>
          ))}
        </ul>
      );
    case "keywords":
      return (
        <div className="flex flex-wrap gap-2">
          {result.keywords.map((k, i) => (
            <button key={i} type="button" title={k.section} onClick={() => openImages(k.query)} className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-[#e4e6ea] hover:ring-[#0b6bde]">
              {k.query}
            </button>
          ))}
          <p className="w-full text-xs text-[#50565f]">Click a keyword to search stock photos.</p>
        </div>
      );
  }
}
