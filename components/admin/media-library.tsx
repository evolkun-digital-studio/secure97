"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Copy, Sparkles, Trash2, Upload } from "lucide-react";
import { useImageMetadata } from "@/components/admin/ai/image-seo";
import { removeMedia, saveMediaMeta, uploadMedia } from "@/app/admin/media-actions";
import type { MediaAsset } from "@/lib/server/media-store";

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

const BLANK_CONTEXT = { title: "", primaryKeyword: "", secondaryKeywords: [], excerpt: "", category: "", slug: "", html: "" };
const blankContext = () => BLANK_CONTEXT;

export function MediaLibrary({ initial, usage, canDelete, aiEnabled = false }: { initial: MediaAsset[]; usage: Record<string, string[]>; canDelete: boolean; aiEnabled?: boolean }) {
  const ai = useImageMetadata(blankContext, null);
  const [items, setItems] = useState(initial);
  const [sel, setSel] = useState<MediaAsset | null>(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [drag, setDrag] = useState(false);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const shown = useMemo(() => {
    const n = q.toLowerCase();
    return n ? items.filter((a) => `${a.originalName} ${a.alt} ${a.title} ${a.caption} ${a.photographer ?? ""} ${a.provider ?? ""}`.toLowerCase().includes(n)) : items;
  }, [items, q]);

  const upload = (files: FileList | File[]) =>
    start(async () => {
      const fd = new FormData();
      for (const f of Array.from(files)) fd.append("file", f);
      const r = await uploadMedia(fd);
      setItems((cur) => [...r.assets, ...cur]);
      setMsg(r.errors.length ? r.errors.join(" ") : `Uploaded ${r.assets.length} file(s).`);
      if (r.assets.length === 1) setSel(r.assets[0]);
    });

  const saveSel = () =>
    sel &&
    start(async () => {
      await saveMediaMeta(sel.id, sel);
      setItems((cur) => cur.map((a) => (a.id === sel.id ? sel : a)));
      setMsg("Saved.");
    });

  const del = (a: MediaAsset) => {
    const used = usage[a.url];
    if (!window.confirm(used?.length ? `This image is used in: ${used.join(", ")}. Delete anyway? Those pages will show a broken image.` : `Delete ${a.originalName}?`)) return;
    start(async () => {
      await removeMedia(a.id, a.originalName);
      setItems((cur) => cur.filter((x) => x.id !== a.id));
      setSel(null);
      setMsg("Deleted.");
    });
  };

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files.length) upload(e.dataTransfer.files);
        }}
        className={`min-w-0 rounded-2xl border-2 border-dashed p-4 transition ${drag ? "border-lime bg-lime/5" : "border-transparent"}`}
      >
        <div className="flex flex-wrap gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, alt text, caption…" className="admin-input max-w-xs" />
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => e.target.files?.length && upload(e.target.files)} />
          <button type="button" disabled={pending} onClick={() => fileRef.current?.click()} className="admin-btn gap-2">
            <Upload className="h-4 w-4" /> {pending ? "Working…" : "Upload images"}
          </button>
          <span className="self-center text-xs text-subtle">or drop files here · JPEG, PNG, WebP, GIF · max 8 MB</span>
        </div>
        {msg && <p className="mt-3 text-sm text-muted">{msg}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setSel(a)}
              className={`overflow-hidden rounded-xl border text-left transition ${sel?.id === a.id ? "border-lime" : "border-line hover:border-lime/40"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt={a.alt ?? ""} loading="lazy" className="aspect-[4/3] w-full object-cover" />
              <div className="px-2 py-1.5">
                <p className="truncate text-xs text-text">{a.title || a.originalName}</p>
                <p className="text-[11px] text-subtle">
                  {a.width && a.height ? `${a.width}×${a.height} · ` : ""}
                  {kb(a.size)}
                  {!a.alt && !a.decorative && <span className="text-gold"> · no alt</span>}
                  {a.provider && a.provider !== "upload" && <span> · {a.provider}</span>}
                  {usage[a.url] && <span className="text-lime"> · in use</span>}
                </p>
              </div>
            </button>
          ))}
          {!shown.length && <p className="col-span-full py-10 text-center text-sm text-muted">{items.length ? "No matches." : "No images yet."}</p>}
        </div>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        {sel ? (
          <div className="space-y-3 rounded-2xl border border-line bg-panel p-5 text-sm text-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sel.url} alt={sel.alt ?? ""} className="w-full rounded-xl border border-line" />
            <p className="break-all text-xs text-subtle">
              {sel.originalName} · {kb(sel.size)}
              {sel.width && ` · ${sel.width}×${sel.height}`}
              {sel.originalSize && sel.originalSize > sel.size && ` · optimised from ${kb(sel.originalSize)} (−${Math.round((1 - sel.size / sel.originalSize) * 100)}%)`}
            </p>
            {sel.photographer && (
              <p className="text-xs">
                Photo by{" "}
                {sel.photographerUrl ? (
                  <a href={sel.photographerUrl} target="_blank" rel="noreferrer" className="text-text underline">
                    {sel.photographer}
                  </a>
                ) : (
                  sel.photographer
                )}{" "}
                on{" "}
                {sel.sourceUrl ? (
                  <a href={sel.sourceUrl} target="_blank" rel="noreferrer" className="text-text underline">
                    {sel.provider === "pexels" ? "Pexels" : "Unsplash"}
                  </a>
                ) : sel.provider}
                . Keep this credit when you use the image.
              </p>
            )}
            {aiEnabled && (
              <button
                type="button"
                disabled={!!ai.busy}
                onClick={async () => {
                  const m = await ai.generate(sel.url, sel.caption ?? "");
                  if (m) setSel((s) => s && { ...s, alt: m.decorative ? "" : m.alt, decorative: m.decorative, title: m.title, caption: s.caption || m.caption || "", description: m.description });
                }}
                className="admin-btn-ghost flex items-center gap-2"
              >
                <Sparkles className="h-4 w-4" /> {ai.busy ? "Looking at the image…" : "Generate metadata with AI"}
              </button>
            )}
            {ai.error && <p className="text-xs text-[#b42318]">{ai.error}</p>}
            <div className="flex gap-2">
              <input readOnly value={sel.url} className="admin-input text-xs" onFocus={(e) => e.target.select()} />
              <button type="button" aria-label="Copy URL" onClick={() => navigator.clipboard.writeText(sel.url).then(() => setMsg("URL copied."))} className="admin-btn-ghost shrink-0">
                <Copy className="h-4 w-4" />
              </button>
            </div>
            {(["alt", "title", "caption"] as const).map((k) => (
              <label key={k} className="block capitalize">
                {k === "alt" ? "Alt text" : k}
                <input value={sel[k] ?? ""} disabled={k === "alt" && sel.decorative} onChange={(e) => setSel({ ...sel, [k]: e.target.value })} className="admin-input mt-1.5" />
              </label>
            ))}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!sel.decorative} onChange={(e) => setSel({ ...sel, decorative: e.target.checked, alt: e.target.checked ? "" : sel.alt })} className="h-4 w-4" />
              Decorative image (empty alt text)
            </label>
            <label className="block">
              Description
              <textarea value={sel.description ?? ""} onChange={(e) => setSel({ ...sel, description: e.target.value })} rows={3} className="admin-input mt-1.5 resize-y" />
            </label>
            {usage[sel.url] && <p className="text-xs">Used in: {usage[sel.url].join(", ")}</p>}
            <div className="flex items-center gap-2">
              <button type="button" disabled={pending} onClick={saveSel} className="admin-btn">
                Save details
              </button>
              {canDelete && <button type="button" disabled={pending} onClick={() => del(sel)} className="ml-auto flex items-center gap-1 text-orange hover:underline">
                <Trash2 className="h-4 w-4" /> Delete
              </button>}
            </div>
            <p className="text-xs text-subtle">Alt text and caption here are suggested defaults when you pick this image in the editor.</p>
          </div>
        ) : (
          <p className="rounded-2xl border border-line bg-panel p-5 text-sm text-muted">Select an image to edit its details.</p>
        )}
      </aside>
    </div>
  );
}
