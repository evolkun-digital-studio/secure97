"use client";

import Link from "next/link";
import { SITE_HOST } from "@/lib/content";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import {
  Archive,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  ListChecks,
  History,
  ImagePlus,
  Link2,
  MessageSquareWarning,
  MoreHorizontal,
  PanelRight,
  Plus,
  Redo2,
  RotateCcw,
  Rocket,
  Search,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Undo2,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { deleteArticle, duplicateArticle, saveArticle, type ArticleInput, type Intent, type SaveResult } from "@/app/admin/article-actions";
import type { ArticleContext, Brief } from "@/lib/ai-schemas";
import { aiRequest } from "@/lib/admin-api";
import { bodyWordCount, CATEGORIES, DEFAULT_AUTHOR, DISCLAIMER_TEXT, postHtml, postId, WORD_RANGE, WORDS_PER_MINUTE, wordRangeStatus, type Post, type PostReview, type PostStatus } from "@/lib/blog";
import { qualityChecklist, type SiblingMeta } from "@/lib/content-quality";
import { analyze, type Check as SeoCheck } from "@/lib/seo-analysis";
import type { MediaAsset } from "@/lib/server/media-store";
import type { OriginalityReport } from "@/lib/server/originality";
import type { ApplyOptions, Draft as AiDraft } from "./ai/article-draft";
import { AiWriter } from "./ai/ai-writer";
import { AssistantPanel } from "./ai/assistant-panel";
import { Checklist, FactCheck, OriginalityPanel } from "./ai/checks-panel";
import { ImageSeo, useImageMetadata } from "./ai/image-seo";
import { ImportDialog } from "./ai/import-dialog";
import { Dialog, Dropdown, MenuItem, MenuSep } from "./editor/menu";
import { figureContent, RichEditor } from "./editor/rich-editor";
import { MediaPicker } from "./media-picker";
import { STATUS_LABEL, StatusBadge } from "./ui";

type Draft = Omit<ArticleInput, "id" | "content">;
export type EditorUser = { id: string; name: string; role: "admin" | "editor" | "author" };

function toDraft(p: Post | null, me: EditorUser): Draft {
  return {
    title: p?.title ?? "",
    slug: p?.slug ?? "",
    excerpt: p?.excerpt ?? "",
    type: p?.type ?? "blog",
    category: p?.category ?? CATEGORIES[0],
    tags: p?.tags ?? [],
    author: p?.author ?? (me.name || DEFAULT_AUTHOR),
    date: p?.date ?? new Date().toISOString().slice(0, 10),
    publishAt: p?.publishAt,
    cover: p?.cover ?? "",
    coverMeta: p?.coverMeta ?? {},
    seo: { breadcrumbs: true, twitterCard: "summary_large_image", ...p?.seo },
    enrichment: { takeaways: [], faq: [], ...p?.enrichment },
    editorial: { disclaimer: true, factCheck: "unchecked", reviewFlags: [], references: [], ...p?.editorial },
  };
}

export type EditorFeatures = { ai: boolean; stock: boolean; externalPlagiarism: boolean };
type PickTarget = { target: "cover" | "og" | "insert"; tab?: "library" | "stock"; q?: string };

const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const at9 = (d: Date) => {
  d.setHours(9, 0, 0, 0);
  return toLocalInput(d.toISOString());
};
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
const AUTOSAVE_MS = 15_000;
const ago = (iso?: string) => {
  if (!iso) return "";
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
const COVER_LINK_RE = /^(https:\/\/\S+|\/[\w\-./]+)$/;

// ---------- small form pieces ----------

function AutoTextarea({
  value,
  onChange,
  className,
  placeholder,
  disabled,
  ariaLabel,
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  className: string;
  placeholder: string;
  disabled?: boolean;
  ariaLabel: string;
  onEnter?: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onEnter?.();
        }
      }}
      className={`block w-full resize-none overflow-hidden bg-transparent outline-none ${className}`}
    />
  );
}

function Field({ label, count, max, children, hint }: { label: string; count?: number; max?: number; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-medium text-[#15181d]">{label}</span>
        {max !== undefined && (
          <span className={`text-xs ${(count ?? 0) > max ? "text-[#b26b00]" : "text-[#8a9099]"}`}>
            {count}/{max}
          </span>
        )}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#8a9099]">{hint}</span>}
    </label>
  );
}

function Chips({ value, onChange, max, placeholder, disabled }: { value: string[]; onChange: (v: string[]) => void; max: number; placeholder: string; disabled?: boolean }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(",").map((t) => t.trim()).filter(Boolean);
    const next = [...new Set([...value, ...parts])].slice(0, max);
    if (next.length !== value.length) onChange(next);
    setText("");
  };
  return (
    <div
      className={`flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-[#e4e6ea] bg-white px-2 py-1.5 focus-within:outline focus-within:outline-2 focus-within:outline-[#0b6bde] ${disabled ? "opacity-60" : ""}`}
    >
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-[#f1f2f4] px-2 py-1 text-sm text-[#15181d]">
          {t}
          {!disabled && (
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="text-[#8a9099] hover:text-[#d92d20]">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
      ))}
      <input
        value={text}
        disabled={disabled || value.length >= max}
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(text);
          } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => text && add(text)}
        placeholder={value.length >= max ? "" : placeholder}
        className="min-w-24 flex-1 bg-transparent px-1 py-1 text-[15px] outline-none placeholder:text-[#a0a5ad]"
      />
    </div>
  );
}

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-4 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <span>
        <span className="block text-[15px] text-[#15181d]">{label}</span>
        {hint && <span className="block text-xs text-[#8a9099]">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-10 rounded-full bg-[#d5d8dd] transition peer-checked:bg-[#0b6bde] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0b6bde]" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

function Section({ icon, title, children, defaultOpen = true, badge }: { icon: ReactNode; title: string; children: ReactNode; defaultOpen?: boolean; badge?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-t border-[#eceef1] px-5 py-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2.5 text-left">
        <span className="text-[#50565f]">{icon}</span>
        <span className="text-[17px] font-semibold text-[#15181d]">{title}</span>
        {badge}
        <ChevronDown className={`ml-auto h-4 w-4 text-[#8a9099] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-4 space-y-4">{children}</div>}
    </section>
  );
}

function Checks({ items }: { items: SeoCheck[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((c, i) => (
        <li key={i} className="flex gap-2.5 text-sm leading-snug text-[#3c4149]">
          {c.level === "good" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : c.level === "warn" ? (
            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#d92d20]" />
          )}
          <span>{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

const scoreTone = (n: number) => (n >= 75 ? "text-emerald-600" : n >= 50 ? "text-amber-600" : "text-[#d92d20]");
const btnPrimary =
  "inline-flex h-10 items-center gap-2 rounded-full bg-[#0b6bde] px-4 text-[15px] font-semibold text-white transition hover:bg-[#0a5cc0] disabled:opacity-50";
const btnGhost =
  "inline-flex h-10 items-center gap-2 rounded-full bg-[#f1f2f4] px-4 text-[15px] font-medium text-[#15181d] transition hover:bg-[#e6e8eb] disabled:opacity-50";
const iconBtn = "grid h-10 w-10 place-items-center rounded-xl text-[#3c4149] hover:bg-[#eceef1] disabled:opacity-35";

const OK_MESSAGES: Record<Intent, string> = {
  save: "Saved.",
  publish: "Published — it's live on the blog.",
  approve: "Approved and published.",
  schedule: "Scheduled.",
  unpublish: "Unpublished — moved back to drafts.",
  archive: "Archived — hidden from the blog.",
  submit: "Submitted for review. Editors have been notified.",
  withdraw: "Withdrawn from review.",
  request_changes: "Changes requested. The author has been notified.",
};

// ---------- main ----------

export function ArticleEditor({
  initial,
  me,
  canEdit,
  canPublish,
  canDelete,
  siblings = [],
  features = { ai: false, stock: false, externalPlagiarism: false },
  autoOpen,
}: {
  initial: Post | null;
  me: EditorUser;
  canEdit: boolean;
  canPublish: boolean;
  canDelete: boolean;
  siblings?: SiblingMeta[];
  features?: EditorFeatures;
  autoOpen?: "ai" | "import" | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [id, setId] = useState<string | null>(initial ? postId(initial) : null);
  const [d, setD] = useState<Draft>(() => toDraft(initial, me));
  const initialHtml = useMemo(() => (initial ? postHtml(initial) : ""), [initial]);
  const htmlRef = useRef(initialHtml);
  const [html, setHtml] = useState(initialHtml); // debounced copy for analysis
  const [status, setStatus] = useState<PostStatus>(initial ? (initial.status ?? "published") : "draft");
  const [review, setReview] = useState<PostReview | undefined>(initial?.review);
  const [savedAt, setSavedAt] = useState(initial?.updatedAt);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; field?: string; ok?: string }>({});
  const [triedSave, setTriedSave] = useState(false);
  const [schedule, setSchedule] = useState(toLocalInput(initial?.publishAt));
  const [panel, setPanel] = useState(true);
  const [tab, setTab] = useState<"document" | "seo" | "ai" | "checks" | "enrich">("document");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [picking, setPicking] = useState<PickTarget | null>(null);
  const [writer, setWriter] = useState<"article" | "outline" | null>(autoOpen === "ai" && canEdit && features.ai ? "article" : null);
  const [importing, setImporting] = useState(autoOpen === "import" && canEdit);
  const [originality, setOriginality] = useState<OriginalityReport | null>(null);
  const [regen, setRegen] = useState<{ op: "originality"; snippet: string; nonce: number } | null>(null);
  const [autosaving, setAutosaving] = useState(false);
  const changeSeq = useRef(0);
  const [coverLink, setCoverLink] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null); // snapshot of the HTML while open
  const [changesNote, setChangesNote] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<{ d: Draft; html: string; at: string } | null>(null);
  const [, tick] = useState(0);
  const draftKey = `securr97-admin-draft:${initial ? postId(initial) : "new"}`;
  const readOnly = !canEdit;
  const isOwner = !initial || initial.authorId === me.id;

  // refresh "Saved x min ago"
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  // ---- local draft recovery ----
  useEffect(() => {
    if (readOnly) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as { d: Draft; html: string; at: string };
      // localStorage only exists after hydration, so this has to run in an effect
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!initial?.updatedAt || saved.at > initial.updatedAt) setRecovery(saved);
      else localStorage.removeItem(draftKey);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify({ d, html: htmlRef.current, at: new Date().toISOString() }));
      } catch {}
    }, 800);
    return () => clearTimeout(t);
  }, [d, html, dirty, draftKey]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ---- field helpers ----
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((s) => ({ ...s, [k]: v }));
    changeSeq.current++;
    setDirty(true);
  };
  const setSeo = (patch: Partial<NonNullable<Draft["seo"]>>) => set("seo", { ...d.seo, ...patch });
  const setEn = (patch: Partial<NonNullable<Draft["enrichment"]>>) => set("enrichment", { ...d.enrichment, ...patch });
  const setCover = (patch: Partial<NonNullable<Draft["coverMeta"]>>) => set("coverMeta", { ...d.coverMeta, ...patch });
  // functional update: safe when several AI results land at once
  const setEd = (patch: Partial<NonNullable<Draft["editorial"]>>) => {
    setD((s) => ({ ...s, editorial: { ...s.editorial, ...patch } }));
    changeSeq.current++;
    setDirty(true);
  };

  const htmlTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onHtml = useCallback((h: string) => {
    htmlRef.current = h;
    changeSeq.current++;
    setDirty(true);
    clearTimeout(htmlTimer.current);
    htmlTimer.current = setTimeout(() => setHtml(h), 300);
  }, []);

  const analysis = useMemo(() => analyze({ ...d, html }), [d, html]);
  const words = bodyWordCount(html);
  const minutes = words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0;
  const range = wordRangeStatus(words);
  const quality = useMemo(
    () =>
      qualityChecklist({
        id,
        title: d.title,
        slug: d.slug || slugify(d.title),
        excerpt: d.excerpt,
        html,
        cover: d.cover,
        coverMeta: d.coverMeta,
        seo: d.seo,
        editorial: d.editorial,
        faqCount: d.enrichment?.faq?.length ?? 0,
        siblings,
        originality: originality && { status: originality.internal.status, flagged: originality.internal.flagged.length, checkedAt: originality.checkedAt },
      }),
    [id, d, html, siblings, originality],
  );
  const toFix = quality.filter((q) => q.level === "bad").length;
  const aiContext = useCallback(
    (): ArticleContext => ({
      title: d.title,
      primaryKeyword: d.seo?.focusKeyword ?? "",
      secondaryKeywords: d.seo?.secondaryKeywords ?? [],
      excerpt: d.excerpt,
      category: d.category,
      slug: d.slug || slugify(d.title),
      html: (editor?.getHTML() ?? htmlRef.current).slice(0, 120_000),
    }),
    [d, editor],
  );
  const coverAi = useImageMetadata(aiContext, id);
  const autoSlug = slugify(d.title);
  const slug = d.slug || autoSlug;

  // ---- save ----
  const save = (intent: Intent = "save", note = "", allowWordCount = false): void =>
    startTransition(async () => {
      setTriedSave(true);
      setMsg({});
      // Read the live document so a save never depends on debounced analysis
      // or an editor update callback having reached the parent yet.
      const content = editor?.getHTML() ?? htmlRef.current;
      htmlRef.current = content;
      clearTimeout(htmlTimer.current);
      setHtml(content);
      const publishAt = intent === "schedule" && schedule ? new Date(schedule).toISOString() : d.publishAt;
      const seqAtStart = changeSeq.current;
      const res: SaveResult = await saveArticle({ ...d, publishAt, content, id }, intent, note, { allowWordCount });
      if (res.error) {
        if (res.field === "words" && canPublish && intent !== "submit") {
          if (window.confirm(`${res.error}\n\nPublish anyway? This is logged in the activity log.`)) {
            save(intent, note, true);
            return;
          }
        }
        if (res.field === "factcheck") {
          setPanel(true);
          setTab("checks");
        }
        if (res.field === "duplicate") {
          setPanel(true);
          setTab("seo");
        }
        setMsg({ error: res.error, field: res.field });
        if (res.field === "content") editor?.commands.focus("end");
        if (res.field === "schedule") {
          setPanel(true);
          setTab("document");
        }
        return;
      }
      try {
        localStorage.removeItem(draftKey);
        localStorage.removeItem("securr97-admin-draft:new");
      } catch {}
      if (changeSeq.current === seqAtStart) setDirty(false);
      setStatus(res.status!);
      setReview(res.review);
      setSavedAt(res.updatedAt);
      setD((s) => ({ ...s, slug: res.slug!, publishAt: res.status === "scheduled" ? publishAt : undefined }));
      setMsg({ ok: OK_MESSAGES[intent] });
      if (!id) {
        setId(res.id!);
        router.replace(`/admin/articles/${res.id}`);
      } else router.refresh();
    });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        if (!readOnly) save("save");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Autosave: drafts only (a published article must never change without an explicit Update).
  // Uses the normal save path, so validation, revisions and permissions all apply.
  const autosaveRef = useRef<() => void>(() => {});
  const autosaveNow = () => {
    if (readOnly || status !== "draft" || !dirty || pending || autosaving || !d.title.trim()) return;
    const seq = changeSeq.current;
    const content = editor?.getHTML() ?? htmlRef.current;
    setAutosaving(true);
    saveArticle({ ...d, content, id }, "save", "", { autosave: true })
      .then((res) => {
        if (res.error) return; // shown on the next manual save; don't interrupt writing
        if (changeSeq.current === seq) setDirty(false);
        setSavedAt(res.updatedAt);
        setD((s) => (s.slug ? s : { ...s, slug: res.slug! }));
        if (!id && res.id) {
          setId(res.id);
          window.history.replaceState(null, "", `/admin/articles/${res.id}`);
        }
        try {
          localStorage.removeItem(draftKey);
        } catch {}
      })
      .catch(() => {})
      .finally(() => setAutosaving(false));
  };
  useLayoutEffect(() => {
    autosaveRef.current = autosaveNow;
  });
  useEffect(() => {
    if (!dirty || status !== "draft" || readOnly) return;
    const t = setTimeout(() => autosaveRef.current(), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [d, html, dirty, status, readOnly]);

  /** Puts an AI or imported draft into the editor. Nothing is saved or published here. */
  const applyDraft = (dr: AiDraft, o: ApplyOptions, extra: { aiAssisted: boolean; brief?: Brief }) => {
    if (!editor) return;
    if (o.mode === "append" && htmlRef.current.replace(/<[^>]+>/g, "").trim()) {
      editor.chain().focus("end").insertContent(dr.html).run();
    } else {
      editor.commands.setContent(dr.html, { emitUpdate: true });
    }
    const content = editor.getHTML();
    htmlRef.current = content;
    setHtml(content);
    setD((s) => {
      const next: Draft = { ...s };
      if (o.fillFields) {
        next.title = dr.title || s.title;
        next.excerpt = dr.excerpt || s.excerpt;
        if (dr.slug && (!s.slug || status === "draft")) next.slug = dr.slug;
        if (dr.tags.length) next.tags = [...new Set([...(s.tags ?? []), ...dr.tags])].slice(0, 20);
        next.seo = {
          ...s.seo,
          ...(dr.metaTitle && { title: dr.metaTitle }),
          ...(dr.metaDescription && { description: dr.metaDescription }),
          ...(extra.brief?.primaryKeyword && { focusKeyword: extra.brief.primaryKeyword }),
          ...(extra.brief?.secondaryKeywords.length && { secondaryKeywords: extra.brief.secondaryKeywords }),
        };
        if (dr.faqs.length) next.enrichment = { ...s.enrichment, faq: [...(o.mode === "append" ? (s.enrichment?.faq ?? []) : []), ...dr.faqs].slice(0, 30) };
        if (!s.category && extra.brief?.category) next.category = extra.brief.category;
      }
      const refs = [...(s.editorial?.references ?? []), ...dr.citations.map((c) => ({ title: c.title, url: c.url }))];
      next.editorial = {
        ...s.editorial,
        ...(extra.aiAssisted && { aiAssisted: true, factCheck: "needs_review" as const }),
        reviewFlags: [...(s.editorial?.reviewFlags ?? []), ...dr.reviewFlags].slice(0, 30),
        references: [...new Map(refs.map((r) => [r.url, r])).values()].slice(0, 30),
      };
      return next;
    });
    changeSeq.current++;
    setDirty(true);
    setWriter(null);
    setImporting(false);
    setMsg({ ok: extra.aiAssisted ? "Inserted. Review every fact, then mark the fact check as verified in the Checks tab before publishing." : "Imported. Review the content and fill in any missing fields." });
    setPanel(true);
    setTab("checks");
  };

  const onPicked = (a: MediaAsset) => {
    if (!picking) return;
    if (picking.target === "og") setSeo({ ogImage: a.url });
    else if (picking.target === "insert") editor?.chain().focus().insertContent(figureContent(a)).run();
    else coverPicked(a.url, a);
    setPicking(null);
  };

  const suggestImageKeywords = features.ai
    ? async () => (await aiRequest({ task: "image_keywords", context: aiContext(), articleId: id })).data.keywords.map((k) => k.query)
    : undefined;

  const titleError = (triedSave && !d.title.trim()) || msg.field === "title";
  const tz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "";
  const metaTitle = `${d.seo?.title || d.title || "Title"} | Secure 97 Blog`;
  const metaDesc = d.seo?.description || d.excerpt;
  const faq = d.enrichment?.faq ?? [];
  const takeaways = d.enrichment?.takeaways ?? [];
  const publicUrl = `/blog/${slug}`;

  // ---------- primary actions (depend on role + status) ----------
  let primary: ReactNode = null;
  let secondary: ReactNode = null;
  if (!readOnly && canPublish) {
    if (status === "published")
      primary = (
        <button disabled={pending} onClick={() => save("publish")} className={btnPrimary}>
          <Check className="h-4 w-4" /> {pending ? "Saving…" : "Update"}
        </button>
      );
    else if (status === "review") {
      secondary = (
        <button disabled={pending} onClick={() => save("save")} className={btnGhost}>
          Save
        </button>
      );
      primary = (
        <button disabled={pending} onClick={() => save("approve")} className={btnPrimary}>
          <Check className="h-4 w-4" /> Approve &amp; publish
        </button>
      );
    } else {
      secondary = (
        <button disabled={pending} onClick={() => save("save")} className={btnGhost}>
          {pending ? "Saving…" : status === "scheduled" ? "Save" : "Save draft"}
        </button>
      );
      primary = (
        <button disabled={pending} onClick={() => save("publish")} className={btnPrimary}>
          <Rocket className="h-4 w-4" /> {status === "scheduled" ? "Publish now" : "Publish"}
        </button>
      );
    }
  } else if (!readOnly && status === "draft") {
    secondary = (
      <button disabled={pending} onClick={() => save("save")} className={btnGhost}>
        {pending ? "Saving…" : "Save draft"}
      </button>
    );
    primary = (
      <button disabled={pending} onClick={() => save("submit")} className={btnPrimary}>
        <Send className="h-4 w-4" /> Submit for review
      </button>
    );
  } else if (!canPublish && status === "review" && isOwner) {
    secondary = (
      <button disabled={pending} onClick={() => save("withdraw")} className={btnGhost}>
        Withdraw
      </button>
    );
    primary = (
      <button disabled className={btnPrimary}>
        Awaiting review
      </button>
    );
  }

  const coverPicked = (url: string, meta?: Partial<MediaAsset>) => {
    setD((s) => ({
      ...s,
      cover: url,
      coverMeta: {
        alt: meta?.alt || s.coverMeta?.alt,
        title: meta?.title || s.coverMeta?.title,
        caption: meta?.caption || s.coverMeta?.caption,
        description: meta?.description || s.coverMeta?.description,
        decorative: meta?.decorative,
        filename: meta?.filename,
        source: meta?.provider ?? (meta ? "upload" : url),
        sourceUrl: meta?.sourceUrl,
        photographer: meta?.photographer,
        photographerUrl: meta?.photographerUrl,
        width: meta?.width,
        height: meta?.height,
      },
    }));
    changeSeq.current++;
    setDirty(true);
    if (msg.field === "cover") setMsg({});
  };

  const schedulePresets: [string, () => string][] = [
    ["Tomorrow, 9:00", () => at9(new Date(Date.now() + 86400000))],
    [
      "Next Monday, 9:00",
      () => {
        const n = new Date();
        n.setDate(n.getDate() + ((8 - n.getDay()) % 7 || 7));
        return at9(n);
      },
    ],
    ["In a week", () => at9(new Date(Date.now() + 7 * 86400000))],
  ];

  return (
    <div className="flex h-dvh flex-col bg-white text-[#15181d]">
      {/* ================= top bar ================= */}
      <header className="flex h-[58px] shrink-0 items-center gap-2 border-b border-[#eceef1] bg-[#f7f8f9] px-3 sm:px-4">
        <Link href="/admin/articles" aria-label="Back to articles" className={iconBtn}>
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <p className="truncate text-[17px] font-medium leading-tight">{d.title || "Untitled article"}</p>
          <p className="flex items-center gap-1.5 text-sm text-[#50565f]">
            <span className={`h-2 w-2 rounded-full ${dirty ? "bg-amber-500" : "bg-emerald-500"}`} />
            {autosaving ? "Saving draft…" : dirty ? (status === "draft" && !readOnly && d.title.trim() ? "Unsaved changes · autosave on" : "Unsaved changes") : id ? `Saved ${ago(savedAt)}` : "New article"}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <span className="mr-1 hidden md:inline-flex">
            <StatusBadge status={status} />
          </span>
          {!readOnly && features.ai && (
            <button
              type="button"
              onClick={() => setWriter("article")}
              title="Generate with AI"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#cfe0f7] bg-white px-3 text-[15px] font-medium text-[#0b6bde] transition hover:bg-[#f0f6ff]"
            >
              <Sparkles className="h-4 w-4" /> <span className="max-md:hidden">Generate with AI</span>
            </button>
          )}
          {!readOnly && (
            <button type="button" title="Import document" aria-label="Import document" onClick={() => setImporting(true)} className={iconBtn}>
              <FileUp className="h-5 w-5" />
            </button>
          )}
          <button type="button" title="Undo" aria-label="Undo" disabled={readOnly || !editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()} className={`${iconBtn} max-sm:hidden`}>
            <Undo2 className="h-5 w-5" />
          </button>
          <button type="button" title="Redo" aria-label="Redo" disabled={readOnly || !editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()} className={`${iconBtn} max-sm:hidden`}>
            <Redo2 className="h-5 w-5" />
          </button>
          <button type="button" title="Preview" aria-label="Preview" onClick={() => setPreview(htmlRef.current)} className={iconBtn}>
            <Eye className="h-5 w-5" />
          </button>
          <button
            type="button"
            title={panel ? "Hide side panel" : "Show side panel"}
            aria-label="Toggle side panel"
            aria-pressed={panel}
            onClick={() => setPanel((p) => !p)}
            className={`grid h-10 w-10 place-items-center rounded-xl ${panel ? "bg-[#e1ecfb] text-[#0b6bde]" : "text-[#3c4149] hover:bg-[#eceef1]"}`}
          >
            <PanelRight className="h-5 w-5" />
          </button>
          <Dropdown title="More actions" align="right" width="w-64" trigger={<MoreHorizontal className="h-5 w-5" />}>
            {(close) => (
              <>
                {id && <MenuItem icon={<History className="h-4 w-4" />} label="Revision history" onClick={() => (router.push(`/admin/articles/${id}/history`), close())} />}
                {status === "published" && <MenuItem icon={<ExternalLink className="h-4 w-4" />} label="View live article" onClick={() => (window.open(publicUrl, "_blank"), close())} />}
                {id && (
                  <MenuItem
                    icon={<Copy className="h-4 w-4" />}
                    label="Duplicate as new draft"
                    onClick={() => {
                      close();
                      if (dirty && !window.confirm("Duplicate the last saved version? Unsaved changes here won't be copied.")) return;
                      startTransition(() => duplicateArticle(id));
                    }}
                  />
                )}
                <MenuItem
                  icon={<Link2 className="h-4 w-4" />}
                  label="Copy article link"
                  onClick={() => {
                    navigator.clipboard.writeText(`${location.origin}${publicUrl}`);
                    setMsg({ ok: "Link copied." });
                    close();
                  }}
                />
                {canPublish && !readOnly && id && (
                  <>
                    <MenuSep />
                    {(status === "published" || status === "scheduled") && <MenuItem icon={<RotateCcw className="h-4 w-4" />} label="Unpublish (back to draft)" onClick={() => (save("unpublish"), close())} />}
                    {status === "review" && <MenuItem icon={<MessageSquareWarning className="h-4 w-4" />} label="Request changes…" onClick={() => (setChangesNote(""), close())} />}
                    {status !== "archived" && <MenuItem icon={<Archive className="h-4 w-4" />} label="Archive" onClick={() => (save("archive"), close())} />}
                    {status === "archived" && <MenuItem icon={<RotateCcw className="h-4 w-4" />} label="Restore to draft" onClick={() => (save("unpublish"), close())} />}
                  </>
                )}
                {canDelete && id && (
                  <>
                    <MenuSep />
                    <MenuItem
                      danger
                      icon={<Trash2 className="h-4 w-4" />}
                      label="Delete article"
                      onClick={() => {
                        close();
                        if (window.confirm(`Delete “${d.title || "Untitled article"}”? A copy stays in revision history.`)) startTransition(() => deleteArticle(id));
                      }}
                    />
                  </>
                )}
              </>
            )}
          </Dropdown>
          {secondary}
          {primary}
        </div>
      </header>

      {(msg.error || msg.ok) && (
        <div role={msg.error ? "alert" : "status"} className={`flex items-center gap-3 px-5 py-2 text-sm ${msg.error ? "bg-[#fdecea] text-[#b42318]" : "bg-emerald-50 text-emerald-800"}`}>
          {msg.error ?? msg.ok}
          <button type="button" aria-label="Dismiss" onClick={() => setMsg({})} className="ml-auto opacity-60 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        {/* ================= canvas ================= */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[860px] px-5 pb-10 pt-10 sm:px-10">
              {readOnly && (
                <p className="mb-6 rounded-2xl bg-[#f1f2f4] p-4 text-sm text-[#3c4149]">
                  {status === "review" && isOwner
                    ? "This article is waiting for review. Withdraw it to keep editing."
                    : "You can view this article, but only its author (while it's a draft) or an editor can change it."}
                </p>
              )}
              {review?.state === "changes_requested" && status === "draft" && (
                <div className="mb-6 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <MessageSquareWarning className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-medium">Changes requested{review.byName ? ` by ${review.byName}` : ""}</p>
                    {review.note && <p className="mt-1 whitespace-pre-wrap">{review.note}</p>}
                  </div>
                </div>
              )}
              {recovery && (
                <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <span>Unsaved changes from {new Date(recovery.at).toLocaleString()} were found in this browser.</span>
                  <span className="ml-auto flex gap-2">
                    <button
                      type="button"
                      className={btnPrimary}
                      onClick={() => {
                        setD(recovery.d);
                        htmlRef.current = recovery.html;
                        setHtml(recovery.html);
                        editor?.commands.setContent(recovery.html, { emitUpdate: false });
                        setDirty(true);
                        setRecovery(null);
                      }}
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => {
                        localStorage.removeItem(draftKey);
                        setRecovery(null);
                      }}
                    >
                      Discard
                    </button>
                  </span>
                </div>
              )}

              {/* ---- cover ---- */}
              {d.cover ? (
                <figure className="group relative overflow-hidden rounded-3xl border border-[#eceef1] bg-[#f6f6f6]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.cover} alt={d.coverMeta?.alt ?? ""} className="mx-auto block h-auto max-h-[600px] w-full object-contain" />
                  {d.coverMeta?.photographer && d.coverMeta.source && d.coverMeta.source !== "upload" && (
                    <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">
                      Photo: {d.coverMeta.photographer} / {d.coverMeta.source === "pexels" ? "Pexels" : "Unsplash"}
                    </span>
                  )}
                  {!readOnly && (
                    <div className="absolute right-3 top-3 flex gap-2 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
                      <button type="button" onClick={() => setPicking({ target: "cover" })} className="rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium shadow hover:bg-white">
                        Replace
                      </button>
                      <button type="button" onClick={() => setCoverLink(d.cover)} className="rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium shadow hover:bg-white">
                        Use a link
                      </button>
                      <button type="button" onClick={() => set("cover", "")} className="rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium text-[#d92d20] shadow hover:bg-white">
                        Remove
                      </button>
                    </div>
                  )}
                  {!d.coverMeta?.alt && !d.coverMeta?.decorative && !readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        setPanel(true);
                        setTab("document");
                      }}
                      className="absolute bottom-3 left-3 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900"
                    >
                      Add alt text for SEO →
                    </button>
                  )}
                </figure>
              ) : (
                <div className={`rounded-3xl border border-dashed px-6 py-12 text-center ${msg.field === "cover" ? "border-[#d92d20] bg-[#fdf3f2]" : "border-[#d5d8dd]"}`}>
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#f1f2f4] text-[#50565f]">
                    <ImagePlus className="h-6 w-6" />
                  </span>
                  <p className="mt-4 text-xl font-semibold">Add a cover image</p>
                  <p className="mx-auto mt-2 max-w-sm text-[15px] text-[#50565f]">It appears at the top of the article and when it’s shared.</p>
                  {!readOnly && (
                    <div className="mt-5 flex justify-center gap-2">
                      <button type="button" onClick={() => setPicking({ target: "cover" })} className={btnPrimary}>
                        <ImagePlus className="h-4 w-4" /> Choose image
                      </button>
                      {features.stock && (
                        <button type="button" onClick={() => setPicking({ target: "cover", tab: "stock", q: d.seo?.focusKeyword || d.title })} className={btnGhost}>
                          <Search className="h-4 w-4" /> Stock photos
                        </button>
                      )}
                      <button type="button" onClick={() => setCoverLink("")} className={btnGhost}>
                        <Link2 className="h-4 w-4" /> Use a link
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ---- title / link / summary ---- */}
              <div className="mt-12">
                <AutoTextarea
                  ariaLabel="Title"
                  value={d.title}
                  onChange={(v) => set("title", v)}
                  onEnter={() => editor?.commands.focus("start")}
                  disabled={readOnly}
                  placeholder="Title"
                  className="text-[44px] font-bold leading-[1.15] tracking-[-0.03em] placeholder:text-[#b5b9bf] sm:text-[52px]"
                />
                {titleError && <p className="mt-1 text-sm text-[#d92d20]">A title is required.</p>}
              </div>
              <div className="mt-4 flex items-center text-[15px] text-[#8a9099]">
                <span className="shrink-0">{SITE_HOST}/blog/</span>
                <input
                  aria-label="Article link"
                  value={d.slug}
                  disabled={readOnly}
                  onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""))}
                  placeholder={autoSlug || "your-article-link"}
                  className={`ml-1 min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#3c4149] ${msg.field === "slug" ? "text-[#d92d20]" : "text-[#3c4149]"}`}
                />
              </div>
              {msg.field === "slug" && <p className="mt-1 text-sm text-[#d92d20]">{msg.error}</p>}
              <div className="mt-8">
                <AutoTextarea
                  ariaLabel="Summary"
                  value={d.excerpt}
                  onChange={(v) => set("excerpt", v)}
                  onEnter={() => editor?.commands.focus("start")}
                  disabled={readOnly}
                  placeholder="Add a short summary..."
                  className="text-[22px] leading-snug text-[#3c4149] placeholder:text-[#a0a5ad]"
                />
              </div>

              <div className="mt-12">
                {msg.field === "content" && (
                  <p role="alert" className="mb-4 rounded-xl border border-[#fecdca] bg-[#fff1f0] p-3 text-sm text-[#b42318]">
                    {msg.error}
                  </p>
                )}
                <RichEditor initialHtml={initialHtml} onChange={onHtml} onReady={setEditor} editable={!readOnly} />
              </div>
            </div>
          </div>

          {/* ---- status bar ---- */}
          <footer className="flex h-11 shrink-0 items-center gap-2 border-t border-[#eceef1] bg-[#f7f8f9] px-5 text-sm text-[#50565f]">
            <span className={range === "ok" ? "text-emerald-700" : words ? "text-[#b26b00]" : ""} title={`Target ${WORD_RANGE.min}–${WORD_RANGE.max} words`}>
              {words.toLocaleString("en")} / {WORD_RANGE.min}–{WORD_RANGE.max} words
            </span>
            <span>·</span>
            <span>{minutes} min read</span>
            <span>·</span>
            <button
              type="button"
              onClick={() => {
                setPanel(true);
                setTab("checks");
              }}
              className="hover:text-[#15181d]"
            >
              Checks {toFix ? <b className="text-[#d92d20]">{toFix} to fix</b> : <b className="text-emerald-600">ready</b>}
            </button>
            <span>·</span>
            <span>·</span>
            <button
              type="button"
              onClick={() => {
                setPanel(true);
                setTab("seo");
              }}
              className="hover:text-[#15181d]"
            >
              SEO <b className={scoreTone(analysis.seoScore)}>{analysis.seoScore}</b>
            </button>
            <span className="ml-auto hidden text-xs text-[#8a9099] sm:inline">Type / for blocks · Ctrl+S saves</span>
          </footer>
        </div>

        {/* ================= side panel ================= */}
        {panel && (
          <aside className="flex w-full max-w-[420px] shrink-0 flex-col border-l border-[#eceef1] bg-white max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-40 max-lg:shadow-2xl">
            <div className="p-3">
              <div role="tablist" className="grid grid-cols-5 gap-1 rounded-2xl bg-[#f1f2f4] p-1">
                {(
                  [
                    ["document", "Publish", Rocket],
                    ["seo", "SEO", Search],
                    ["ai", "AI", Wand2],
                    ["checks", "Checks", ListChecks],
                    ["enrich", "Extras", Plus],
                  ] as const
                ).map(([k, label, Icon]) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={tab === k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={`relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs transition ${tab === k ? "bg-white font-medium text-[#15181d] shadow-sm" : "text-[#50565f] hover:text-[#15181d]"}`}
                  >
                    <Icon className="h-4 w-4" /> {label}
                    {k === "checks" && toFix > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#d92d20]" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pb-10">
              {/* ===== Document ===== */}
              {tab === "document" && (
                <>
                  {status === "review" && canPublish && (
                    <div className="mx-5 mb-4 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">
                      <p className="font-medium">Waiting for your review</p>
                      <p className="mt-1">
                        Submitted{review?.byName ? ` by ${review.byName}` : ""} {review?.at && ago(review.at)}.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button disabled={pending} onClick={() => save("approve")} className={`${btnPrimary} h-9 text-sm`}>
                          <Check className="h-4 w-4" /> Approve &amp; publish
                        </button>
                        <button disabled={pending} onClick={() => setChangesNote("")} className={`${btnGhost} h-9 bg-white text-sm`}>
                          Request changes
                        </button>
                      </div>
                    </div>
                  )}
                  {status === "review" && !canPublish && (
                    <p className="mx-5 mb-4 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">
                      Submitted for review. An editor will approve it or ask for changes — you’ll get a notification.
                    </p>
                  )}

                  <section className="px-5 pb-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[17px] font-semibold">Publishing</h3>
                      <StatusBadge status={status} />
                    </div>
                    <p className="mt-3 text-[15px] leading-relaxed text-[#50565f]">
                      {status === "published"
                        ? "Live on the blog. Changes go live when you click Update."
                        : status === "scheduled" && d.publishAt
                          ? `Goes live automatically on ${new Date(d.publishAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.`
                          : status === "archived"
                            ? "Archived and hidden from the blog."
                            : status === "review"
                              ? "Waiting for an editor’s approval."
                              : canPublish
                                ? "Not published yet. Publish now, or choose a time below."
                                : "Not published yet. When it’s ready, submit it for review."}
                    </p>

                    {canPublish && !readOnly && status !== "published" && (
                      <div className={`mt-4 rounded-2xl bg-[#f1f2f4] p-4 ${msg.field === "schedule" ? "ring-2 ring-[#d92d20]" : ""}`}>
                        <p className="flex items-center gap-2 text-[15px] font-medium">
                          <CalendarClock className="h-5 w-5 text-[#50565f]" /> Schedule
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {schedulePresets.map(([label, fn]) => (
                            <button
                              key={label}
                              type="button"
                              onClick={() => setSchedule(fn())}
                              className="rounded-full border border-[#d5d8dd] bg-white px-3 py-1.5 text-sm hover:border-[#0b6bde] hover:text-[#0b6bde]"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} className="admin-input mt-3 h-11" aria-label="Publish at" />
                        <p className="mt-2 text-xs text-[#8a9099]">Your local time ({tz}).</p>
                        <div className="mt-3 flex items-center gap-3">
                          <button disabled={pending || !schedule} onClick={() => save("schedule")} className={`${btnPrimary} h-9 text-sm`}>
                            {status === "scheduled" ? "Reschedule" : "Schedule"}
                          </button>
                          {status === "scheduled" && (
                            <button disabled={pending} onClick={() => save("unpublish")} className="text-sm text-[#b26b00] hover:underline">
                              Cancel schedule
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </section>

                  <Section icon={<ListChecks className="h-5 w-5" />} title="Editorial" defaultOpen={!!d.editorial?.aiAssisted}>
                    <Toggle
                      checked={d.editorial?.disclaimer !== false}
                      onChange={(v) => setEd({ disclaimer: v })}
                      label="Show 21+ / responsible gaming notice"
                      hint="Shown at the end of the article. Keep it on for gaming-related content."
                      disabled={readOnly}
                    />
                    <p className="rounded-xl bg-[#f7f8f9] p-3 text-xs leading-relaxed text-[#50565f]">{DISCLAIMER_TEXT}</p>
                    <Field label="Sources" hint="Official or reputable sources used for facts. Listed under the article and in structured data.">
                      <div className="space-y-2">
                        {(d.editorial?.references ?? []).map((r, i) => (
                          <div key={i} className="flex gap-2">
                            <input
                              value={r.url}
                              disabled={readOnly}
                              onChange={(e) => setEd({ references: (d.editorial?.references ?? []).map((x, j) => (j === i ? { ...x, url: e.target.value.trim() } : x)) })}
                              placeholder="https://…"
                              className="admin-input h-10 text-sm"
                            />
                            {!readOnly && (
                              <button type="button" aria-label="Remove source" onClick={() => setEd({ references: (d.editorial?.references ?? []).filter((_, j) => j !== i) })} className="px-1 text-[#8a9099] hover:text-[#d92d20]">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                        {!readOnly && (d.editorial?.references?.length ?? 0) < 30 && (
                          <button type="button" onClick={() => setEd({ references: [...(d.editorial?.references ?? []), { url: "" }] })} className={`${btnGhost} h-9 text-sm`}>
                            <Plus className="h-4 w-4" /> Add source
                          </button>
                        )}
                      </div>
                    </Field>
                  </Section>

                  <Section icon={<Tag className="h-5 w-5" />} title="Organize">
                    <Field label="Content Type">
                      <select value={d.type} disabled={readOnly} onChange={(e) => set("type", e.target.value as Draft["type"])} className="admin-input h-11">
                        <option value="blog">Blog article</option>
                        <option value="news">News</option>
                      </select>
                    </Field>
                    <Field label="Category" count={d.category.length} max={200}>
                      <input list="category-options" value={d.category} disabled={readOnly} onChange={(e) => set("category", e.target.value)} placeholder="e.g. Live Casino" className="admin-input h-11" />
                      <datalist id="category-options">
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </Field>
                    <Field label="Tags" count={d.tags?.length ?? 0} max={20}>
                      <Chips value={d.tags ?? []} onChange={(v) => set("tags", v)} max={20} placeholder="Add a tag" disabled={readOnly} />
                    </Field>
                    <Field label="Author">
                      <input value={d.author ?? ""} disabled={readOnly} onChange={(e) => set("author", e.target.value)} className="admin-input h-11" />
                    </Field>
                    <Field label="Publish date" hint="The date shown on the article.">
                      <input type="date" value={d.date} disabled={readOnly} onChange={(e) => set("date", e.target.value)} className="admin-input h-11" />
                    </Field>
                  </Section>

                  <Section
                    icon={<ImagePlus className="h-5 w-5" />}
                    title="Featured image"
                    defaultOpen={!!d.cover}
                    badge={d.cover && !d.coverMeta?.alt && !d.coverMeta?.decorative ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">needs alt text</span> : null}
                  >
                    {!d.cover ? (
                      <p className="text-sm text-[#50565f]">Add a featured image at the top of the article first.</p>
                    ) : (
                      <>
                        {features.ai && !readOnly && (
                          <button
                            type="button"
                            disabled={!!coverAi.busy}
                            onClick={async () => {
                              const m = await coverAi.generate(d.cover, `${d.title}. ${d.excerpt}`);
                              if (m) setCover({ alt: m.decorative ? "" : m.alt, decorative: m.decorative || undefined, title: m.title, caption: d.coverMeta?.caption || m.caption || undefined, description: m.description, filename: m.filename });
                            }}
                            className={`${btnGhost} h-9 text-sm`}
                          >
                            <Sparkles className="h-4 w-4" /> {coverAi.busy ? "Looking at the image…" : "Generate image metadata with AI"}
                          </button>
                        )}
                        {coverAi.error && <p className="text-sm text-[#b42318]">{coverAi.error}</p>}
                        <Field label="Alt text" count={d.coverMeta?.alt?.length ?? 0} max={125} hint="Describe the image for screen readers and search engines.">
                          <input value={d.coverMeta?.decorative ? "" : (d.coverMeta?.alt ?? "")} disabled={readOnly || d.coverMeta?.decorative} onChange={(e) => setCover({ alt: e.target.value })} className="admin-input h-11" />
                        </Field>
                        <Toggle checked={!!d.coverMeta?.decorative} onChange={(v) => setCover({ decorative: v || undefined })} label="Purely decorative" hint="Uses an empty alt attribute. Rare for a featured image." disabled={readOnly} />
                        <Field label="Title">
                          <input value={d.coverMeta?.title ?? ""} disabled={readOnly} onChange={(e) => setCover({ title: e.target.value })} className="admin-input h-11" />
                        </Field>
                        <Field label="Caption" hint="Shown under the image.">
                          <input value={d.coverMeta?.caption ?? ""} disabled={readOnly} onChange={(e) => setCover({ caption: e.target.value })} className="admin-input h-11" />
                        </Field>
                        <Field label="Description">
                          <textarea value={d.coverMeta?.description ?? ""} disabled={readOnly} onChange={(e) => setCover({ description: e.target.value })} rows={3} className="admin-input resize-y" />
                        </Field>
                        <Field label="SEO-friendly filename" hint="Applied when the image is uploaded; shown here for reference.">
                          <input value={d.coverMeta?.filename ?? d.cover.split("/").pop()?.split("?")[0] ?? ""} disabled={readOnly} onChange={(e) => setCover({ filename: slugify(e.target.value) })} className="admin-input h-11" />
                        </Field>
                        <Field label="Image source">
                          <input value={d.coverMeta?.source ?? ""} disabled={readOnly} onChange={(e) => setCover({ source: e.target.value })} placeholder="upload, pexels, unsplash or a URL" className="admin-input h-11" />
                        </Field>
                        <Field label="Photographer attribution">
                          <input value={d.coverMeta?.photographer ?? ""} disabled={readOnly} onChange={(e) => setCover({ photographer: e.target.value })} placeholder="Photographer name" className="admin-input h-11" />
                        </Field>
                      </>
                    )}
                  </Section>

                  {id && (
                    <div className="border-t border-[#eceef1] px-5 py-4">
                      <Link href={`/admin/articles/${id}/history`} className="flex items-center gap-2 text-[15px] text-[#3c4149] hover:text-[#0b6bde]">
                        <History className="h-5 w-5" /> Revision history
                      </Link>
                    </div>
                  )}
                </>
              )}

              {/* ===== SEO ===== */}
              {tab === "seo" && (
                <>
                  <div className="mx-5 mb-4 grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-[#f7f8f9] p-3">
                      <p className={`text-2xl font-semibold ${scoreTone(analysis.seoScore)}`}>{analysis.seoScore}</p>
                      <p className="text-xs text-[#50565f]">SEO score</p>
                    </div>
                    <div className="rounded-2xl bg-[#f7f8f9] p-3">
                      <p className={`text-2xl font-semibold ${scoreTone(analysis.readScore)}`}>{analysis.readScore}</p>
                      <p className="text-xs text-[#50565f]">Readability</p>
                    </div>
                  </div>
                  <Section icon={<Search className="h-5 w-5" />} title="Search appearance">
                    <div className="rounded-2xl border border-[#eceef1] p-4">
                      <p className="truncate text-xs text-[#3c4149]">{SITE_HOST} › blog › {slug || "…"}</p>
                      <p className="mt-1 line-clamp-2 text-lg leading-snug text-[#1a0dab]">{metaTitle}</p>
                      <p className="mt-1 line-clamp-2 text-sm text-[#4d5156]">{metaDesc || "Add a meta description to control this text."}</p>
                    </div>
                    <Field label="SEO title" count={metaTitle.length} max={60}>
                      <input value={d.seo?.title ?? ""} disabled={readOnly} onChange={(e) => setSeo({ title: e.target.value })} placeholder={d.title || "Defaults to the title"} className="admin-input h-11" />
                    </Field>
                    <Field label="Meta description" count={metaDesc.length} max={160}>
                      <textarea
                        value={d.seo?.description ?? ""}
                        disabled={readOnly}
                        onChange={(e) => setSeo({ description: e.target.value })}
                        placeholder={d.excerpt || "Defaults to the summary"}
                        rows={3}
                        className="admin-input resize-y"
                      />
                    </Field>
                    {(() => {
                      const others = siblings.filter((s) => s.id !== id);
                      const n = (s?: string) => (s ?? "").toLowerCase().trim();
                      const mt = n(d.seo?.title || d.title);
                      const dupT = mt && others.find((s) => n(s.seoTitle || s.title) === mt);
                      const dupD = metaDesc && others.find((s) => n(s.description) === n(metaDesc));
                      return dupT || dupD ? (
                        <p role="alert" className="rounded-xl bg-[#fdecea] p-3 text-sm text-[#b42318]">
                          Duplicate metadata: {dupT ? `the SEO title matches “${dupT.title}”. ` : ""}
                          {dupD ? `The meta description matches “${dupD.title}”.` : ""}
                        </p>
                      ) : null;
                    })()}
                    <Field label="Primary keyword">
                      <input value={d.seo?.focusKeyword ?? ""} disabled={readOnly} onChange={(e) => setSeo({ focusKeyword: e.target.value })} placeholder="e.g. live roulette" className="admin-input h-11" />
                    </Field>
                    <Field label="Secondary keywords" count={d.seo?.secondaryKeywords?.length ?? 0} max={15}>
                      <Chips value={d.seo?.secondaryKeywords ?? []} onChange={(v) => setSeo({ secondaryKeywords: v })} max={15} placeholder="Add a keyword" disabled={readOnly} />
                    </Field>
                  </Section>
                  <Section
                    icon={<Eye className="h-5 w-5" />}
                    title="Indexing"
                    defaultOpen={false}
                    badge={d.seo?.noindex ? <span className="rounded-full bg-[#fdecea] px-2 py-0.5 text-xs text-[#b42318]">hidden from search</span> : null}
                  >
                    <Toggle checked={!d.seo?.noindex} onChange={(v) => setSeo({ noindex: !v })} label="Allow search engines to index" hint="Turn off to keep this article out of Google." disabled={readOnly} />
                    <Toggle checked={d.seo?.breadcrumbs !== false} onChange={(v) => setSeo({ breadcrumbs: v })} label="Show breadcrumbs" hint="Home › Blog › Article, plus breadcrumb data for Google." disabled={readOnly} />
                    <Field label="Canonical URL" hint="Leave blank unless this article is a copy of another page.">
                      <input value={d.seo?.canonical ?? ""} disabled={readOnly} onChange={(e) => setSeo({ canonical: e.target.value })} placeholder={publicUrl} className="admin-input h-11" />
                    </Field>
                  </Section>
                  <Section icon={<Send className="h-5 w-5" />} title="Social sharing" defaultOpen={false}>
                    <div className="overflow-hidden rounded-2xl border border-[#eceef1]">
                      {d.seo?.ogImage || d.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={d.seo?.ogImage || d.cover} alt="" className="aspect-[1.91/1] w-full object-cover" />
                      ) : (
                        <div className="grid aspect-[1.91/1] place-items-center bg-[#f1f2f4] text-sm text-[#8a9099]">No image</div>
                      )}
                      <div className="bg-[#f7f8f9] p-3">
                        <p className="text-xs uppercase text-[#8a9099]">{SITE_HOST}</p>
                        <p className="truncate font-medium">{d.seo?.ogTitle || d.seo?.title || d.title || "Title"}</p>
                        <p className="line-clamp-2 text-sm text-[#50565f]">{d.seo?.ogDescription || metaDesc}</p>
                      </div>
                    </div>
                    <Field label="Social title">
                      <input value={d.seo?.ogTitle ?? ""} disabled={readOnly} onChange={(e) => setSeo({ ogTitle: e.target.value })} placeholder={d.seo?.title || d.title} className="admin-input h-11" />
                    </Field>
                    <Field label="Social description">
                      <textarea value={d.seo?.ogDescription ?? ""} disabled={readOnly} onChange={(e) => setSeo({ ogDescription: e.target.value })} placeholder={metaDesc} rows={2} className="admin-input resize-y" />
                    </Field>
                    <Field label="Social image" hint="Defaults to the cover image. Best size 1200×630.">
                      <div className="flex gap-2">
                        <input value={d.seo?.ogImage ?? ""} disabled={readOnly} onChange={(e) => setSeo({ ogImage: e.target.value })} placeholder={d.cover || "/uploads/…"} className="admin-input h-11" />
                        {!readOnly && (
                          <button type="button" onClick={() => setPicking({ target: "og" })} className={`${btnGhost} shrink-0`}>
                            Library
                          </button>
                        )}
                      </div>
                    </Field>
                    <Field label="Twitter / X card">
                      <select
                        value={d.seo?.twitterCard}
                        disabled={readOnly}
                        onChange={(e) => setSeo({ twitterCard: e.target.value as "summary" | "summary_large_image" })}
                        className="admin-input h-11"
                      >
                        <option value="summary_large_image">Large image</option>
                        <option value="summary">Small image</option>
                      </select>
                    </Field>
                  </Section>
                  <Section icon={<Link2 className="h-5 w-5" />} title="Internal linking suggestions" defaultOpen={false}>
                    <InternalLinkIdeas siblings={siblings} id={id} text={`${d.title} ${d.seo?.focusKeyword ?? ""} ${(d.seo?.secondaryKeywords ?? []).join(" ")} ${(d.tags ?? []).join(" ")}`} html={html} editor={editor} readOnly={readOnly} />
                  </Section>
                  <Section icon={<ImagePlus className="h-5 w-5" />} title="Images" defaultOpen={false}>
                    <ImageSeo editor={editor} context={aiContext} articleId={id} aiEnabled={features.ai} readOnly={readOnly} />
                    {!readOnly && (
                      <button type="button" onClick={() => setPicking({ target: "insert" })} className={`${btnGhost} h-9 text-sm`}>
                        <Plus className="h-4 w-4" /> Insert image at cursor
                      </button>
                    )}
                  </Section>
                  <Section icon={<CheckCircle2 className="h-5 w-5" />} title="SEO checks" badge={<span className={`text-sm font-semibold ${scoreTone(analysis.seoScore)}`}>{analysis.seoScore}</span>}>
                    <Checks items={analysis.seo} />
                  </Section>
                  <Section icon={<FileText className="h-5 w-5" />} title="Readability" badge={<span className={`text-sm font-semibold ${scoreTone(analysis.readScore)}`}>{analysis.readScore}</span>}>
                    <Checks items={analysis.readability} />
                  </Section>
                </>
              )}

              {/* ===== AI ===== */}
              {tab === "ai" &&
                (features.ai ? (
                  <AssistantPanel
                    editor={editor}
                    context={aiContext}
                    articleId={id}
                    readOnly={readOnly}
                    openWriter={(m) => setWriter(m)}
                    openImages={(q) => setPicking({ target: "insert", tab: "stock", q })}
                    externalRequest={regen}
                    onExternalHandled={() => setRegen(null)}
                    apply={{
                      metaTitle: (v) => setSeo({ title: v }),
                      metaDescription: (v) => setSeo({ description: v }),
                      faqs: (v) => setEn({ faq: [...(d.enrichment?.faq ?? []), ...v].slice(0, 30) }),
                      seo: (v) =>
                        setD((s) => ({
                          ...s,
                          ...(v.slug && { slug: v.slug }),
                          seo: { ...s.seo, ...(v.metaTitle && { title: v.metaTitle }), ...(v.metaDescription && { description: v.metaDescription }), ...(v.secondaryKeywords && { secondaryKeywords: v.secondaryKeywords }) },
                        })),
                      reviewFlags: (v) => setEd({ reviewFlags: [...(d.editorial?.reviewFlags ?? []), ...v].slice(0, 30) }),
                      markAiAssisted: () => !d.editorial?.aiAssisted && setEd({ aiAssisted: true, factCheck: "needs_review" }),
                    }}
                  />
                ) : (
                  <div className="mx-5 rounded-2xl bg-[#f7f8f9] p-4 text-sm text-[#50565f]">
                    <p className="font-medium text-[#15181d]">AI isn&apos;t set up</p>
                    <p className="mt-1">Add OPENAI_API_KEY (and optionally OPENAI_MODEL) to the server environment and restart, or ask an admin to enable AI in Settings → AI.</p>
                  </div>
                ))}

              {/* ===== Checks ===== */}
              {tab === "checks" && (
                <>
                  <Section icon={<ListChecks className="h-5 w-5" />} title="Content quality checklist">
                    <Checklist
                      items={quality}
                      onAction={(a) => {
                        if (a === "seo") setTab("seo");
                        else if (a === "ai") setTab("ai");
                        else if (a === "publish" || a === "cover") setTab("document");
                      }}
                    />
                  </Section>
                  <Section icon={<CheckCircle2 className="h-5 w-5" />} title="Factual accuracy review">
                    <FactCheck editorial={d.editorial ?? {}} canVerify={canPublish} readOnly={readOnly} onChange={setEd} />
                  </Section>
                  <Section icon={<Copy className="h-5 w-5" />} title="Originality check">
                    <OriginalityPanel
                      editor={editor}
                      readOnly={readOnly || !features.ai}
                      externalAvailable={features.externalPlagiarism}
                      report={originality}
                      onReport={setOriginality}
                      getInput={() => ({ id, title: d.title, html: editor?.getHTML() ?? htmlRef.current, metaTitle: d.seo?.title, metaDescription: metaDesc })}
                      onRegenerate={(snippet) => {
                        setRegen({ op: "originality", snippet, nonce: Date.now() });
                        setTab("ai");
                      }}
                    />
                  </Section>
                </>
              )}

              {/* ===== Enrich ===== */}
              {tab === "enrich" && (
                <>
                  <p className="px-5 pb-4 text-sm text-[#50565f]">Optional extras shown on the article. FAQs also become FAQ rich results in Google.</p>
                  <Section icon={<FileText className="h-5 w-5" />} title="Summary">
                    <Field label="Summary" count={d.enrichment?.summary?.length ?? 0} max={600} hint="Shown in a box at the top of the article.">
                      <textarea value={d.enrichment?.summary ?? ""} disabled={readOnly} onChange={(e) => setEn({ summary: e.target.value })} rows={4} className="admin-input resize-y" />
                    </Field>
                  </Section>
                  <Section icon={<CheckCircle2 className="h-5 w-5" />} title="Key takeaways" badge={<span className="text-xs text-[#8a9099]">{takeaways.filter(Boolean).length}</span>}>
                    {takeaways.map((t, i) => (
                      <div key={i} className="flex gap-2">
                        <input
                          value={t}
                          disabled={readOnly}
                          onChange={(e) => setEn({ takeaways: takeaways.map((x, j) => (j === i ? e.target.value : x)) })}
                          placeholder={`Takeaway ${i + 1}`}
                          className="admin-input h-11"
                        />
                        {!readOnly && (
                          <button type="button" aria-label="Remove takeaway" onClick={() => setEn({ takeaways: takeaways.filter((_, j) => j !== i) })} className="px-1 text-[#8a9099] hover:text-[#d92d20]">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    {!readOnly && takeaways.length < 15 && (
                      <button type="button" onClick={() => setEn({ takeaways: [...takeaways, ""] })} className={`${btnGhost} h-9 text-sm`}>
                        <Plus className="h-4 w-4" /> Add takeaway
                      </button>
                    )}
                  </Section>
                  <Section icon={<MessageSquareWarning className="h-5 w-5" />} title="FAQ" badge={<span className="text-xs text-[#8a9099]">{faq.length}</span>}>
                    {faq.map((f, i) => (
                      <div key={i} className="space-y-2 rounded-2xl border border-[#eceef1] p-3">
                        <div className="flex gap-2">
                          <input
                            value={f.q}
                            disabled={readOnly}
                            onChange={(e) => setEn({ faq: faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })}
                            placeholder="Question"
                            className="admin-input h-11 font-medium"
                          />
                          {!readOnly && (
                            <button type="button" aria-label="Remove question" onClick={() => setEn({ faq: faq.filter((_, j) => j !== i) })} className="px-1 text-[#8a9099] hover:text-[#d92d20]">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <textarea
                          value={f.a}
                          disabled={readOnly}
                          onChange={(e) => setEn({ faq: faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })}
                          placeholder="Answer"
                          rows={3}
                          className="admin-input resize-y"
                        />
                      </div>
                    ))}
                    {!readOnly && faq.length < 30 && (
                      <button type="button" onClick={() => setEn({ faq: [...faq, { q: "", a: "" }] })} className={`${btnGhost} h-9 text-sm`}>
                        <Plus className="h-4 w-4" /> Add question
                      </button>
                    )}
                  </Section>
                  <Section icon={<Sparkles className="h-5 w-5" />} title="Expert quote" defaultOpen={!!d.enrichment?.expertQuote?.text}>
                    <Field label="Quote">
                      <textarea
                        value={d.enrichment?.expertQuote?.text ?? ""}
                        disabled={readOnly}
                        onChange={(e) => setEn({ expertQuote: { author: "", ...d.enrichment?.expertQuote, text: e.target.value } })}
                        rows={3}
                        className="admin-input resize-y"
                      />
                    </Field>
                    <Field label="Name">
                      <input
                        value={d.enrichment?.expertQuote?.author ?? ""}
                        disabled={readOnly}
                        onChange={(e) => setEn({ expertQuote: { text: "", ...d.enrichment?.expertQuote, author: e.target.value } })}
                        className="admin-input h-11"
                      />
                    </Field>
                    <Field label="Role">
                      <input
                        value={d.enrichment?.expertQuote?.role ?? ""}
                        disabled={readOnly}
                        onChange={(e) => setEn({ expertQuote: { text: "", author: "", ...d.enrichment?.expertQuote, role: e.target.value } })}
                        placeholder="e.g. Head of Live Casino"
                        className="admin-input h-11"
                      />
                    </Field>
                  </Section>
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ================= overlays ================= */}
      {writer && (
        <AiWriter
          seed={{ topic: d.title, primaryKeyword: d.seo?.focusKeyword ?? "", secondaryKeywords: d.seo?.secondaryKeywords ?? [], category: d.category }}
          articleId={id}
          startWith={writer}
          hasContent={!!html.replace(/<[^>]+>/g, "").trim()}
          onClose={() => setWriter(null)}
          onApply={(dr, o, brief) => applyDraft(dr, o, { aiAssisted: true, brief })}
          onSearchImages={(q) => setPicking({ target: d.cover ? "insert" : "cover", tab: "stock", q })}
        />
      )}
      {importing && (
        <ImportDialog
          articleId={id}
          keyword={d.seo?.focusKeyword ?? ""}
          aiEnabled={features.ai}
          hasContent={!!html.replace(/<[^>]+>/g, "").trim()}
          onClose={() => setImporting(false)}
          onApply={({ draft, options, optimised }) => applyDraft(draft, options, { aiAssisted: optimised })}
        />
      )}
      {picking && <MediaPicker onClose={() => setPicking(null)} onSelect={onPicked} initialTab={picking.tab} initialQuery={picking.q} suggest={suggestImageKeywords} />}
      {coverLink !== null && (
        <Dialog title="Cover image from a link" onClose={() => setCoverLink(null)}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const u = coverLink.trim();
              if (!COVER_LINK_RE.test(u)) return;
              coverPicked(u);
              setCoverLink(null);
            }}
          >
            <input autoFocus value={coverLink} onChange={(e) => setCoverLink(e.target.value)} placeholder="https://… or /games/roulette.jpg" className="admin-input h-11" />
            <p className="text-xs text-[#8a9099]">Use an https:// address or a path to an image on this site.</p>
            <button className="admin-btn" disabled={!COVER_LINK_RE.test(coverLink.trim())}>
              Use this image
            </button>
          </form>
        </Dialog>
      )}
      {changesNote !== null && (
        <Dialog title="Request changes" onClose={() => setChangesNote(null)}>
          <p className="mb-2 text-sm text-[#50565f]">The author gets a notification with your note, and the article goes back to draft.</p>
          <textarea autoFocus value={changesNote} onChange={(e) => setChangesNote(e.target.value)} rows={5} placeholder="What needs to change?" className="admin-input resize-y" />
          <div className="mt-3 flex gap-2">
            <button
              className="admin-btn"
              disabled={pending}
              onClick={() => {
                save("request_changes", changesNote);
                setChangesNote(null);
              }}
            >
              Send back to author
            </button>
            <button className="admin-btn-ghost" onClick={() => setChangesNote(null)}>
              Cancel
            </button>
          </div>
        </Dialog>
      )}
      {preview !== null && (
        <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#080a07]" role="dialog" aria-modal="true" aria-label="Preview">
          <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-white/10 bg-[#080a07]/90 px-5 py-3 text-sm text-white/70 backdrop-blur">
            <Eye className="h-4 w-4" /> Preview · {STATUS_LABEL[status]}
            {dirty && <span className="text-amber-300">(includes unsaved changes)</span>}
            <button type="button" onClick={() => setPreview(null)} className="ml-auto rounded-full bg-white/10 px-4 py-1.5 text-white hover:bg-white/20">
              Close preview
            </button>
          </div>
          <article className="mx-auto max-w-3xl px-5 pb-24 pt-12 sm:px-8">
            <p className="flex flex-wrap gap-3 text-xs text-[#74836f]">
              <span className="rounded-full bg-[#90f73e]/10 px-2.5 py-1 text-[#90f73e]">{d.type === "news" ? `News · ${d.category}` : d.category}</span>
              <span>{d.date}</span>
              <span>· {minutes} min read</span>
              <span>· By {d.author}</span>
            </p>
            <h1 className="mt-5 text-[clamp(30px,4.5vw,48px)] font-medium leading-[1.1] tracking-[-0.03em] text-white">{d.title || "Untitled article"}</h1>
            {d.excerpt && <p className="mt-5 text-lg text-[#a3b39f]">{d.excerpt}</p>}
            {d.cover && (
              <div className="mt-10 overflow-hidden rounded-3xl border border-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.cover} alt={d.coverMeta?.alt ?? ""} className="mx-auto block h-auto max-h-[600px] w-full object-contain" />
              </div>
            )}
            {d.enrichment?.summary && <p className="mt-8 rounded-3xl border border-[#90f73e]/15 bg-[#101510] p-6 text-[#f2f7ef]/90">{d.enrichment.summary}</p>}
            {/* the editor's own output; the server sanitizes it again on save */}
            <div className="rt article-content mt-6" dangerouslySetInnerHTML={{ __html: preview }} />
          </article>
        </div>
      )}
    </div>
  );
}

const STOP = new Set("a an and are as at be by for from how in is it of on or the to what when where which who why with your you this that guide".split(" "));
const terms = (s: string) => new Set(s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));

/** Related live articles by shared keywords. Select text in the editor, then link it. */
function InternalLinkIdeas({ siblings, id, text, html, editor, readOnly }: { siblings: SiblingMeta[]; id: string | null; text: string; html: string; editor: Editor | null; readOnly: boolean }) {
  const mine = terms(text);
  const linked = new Set([...html.matchAll(/href="\/blog\/([^"#?]+)"/g)].map((m) => m[1]));
  const ideas = siblings
    .filter((s) => s.live && s.id !== id)
    .map((s) => {
      const t = terms(`${s.title} ${s.keyword ?? ""}`);
      let score = 0;
      for (const w of t) if (mine.has(w)) score++;
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
  if (!ideas.length) return <p className="text-sm text-[#50565f]">No closely related articles yet. Set a primary keyword and tags to get suggestions, or use AI → Suggest internal links.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {ideas.map(({ s }) => (
        <li key={s.id} className="flex items-start gap-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{s.title}</span>
            <span className="text-xs text-[#8a9099]">/blog/{s.slug}{linked.has(s.slug) ? " · already linked" : ""}</span>
          </span>
          {!readOnly && !linked.has(s.slug) && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (!editor || editor.state.selection.empty) return alert("Select the words in the article you want to turn into the link first.");
                editor.chain().focus().setLink({ href: `/blog/${s.slug}` }).run();
              }}
              className="shrink-0 text-xs font-medium text-[#0b6bde] hover:underline"
            >
              Link selection
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
