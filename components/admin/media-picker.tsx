"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Upload, X } from "lucide-react";
import { searchMedia, uploadMedia } from "@/app/admin/media-actions";
import type { MediaAsset } from "@/lib/server/media-store";

/** Modal for choosing (or uploading) an image from the media library. */
export function MediaPicker({ onSelect, onClose }: { onSelect: (a: MediaAsset) => void; onClose: () => void }) {
  const [items, setItems] = useState<MediaAsset[] | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => searchMedia(q).then(setItems), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const upload = (files: FileList) =>
    start(async () => {
      const fd = new FormData();
      for (const f of Array.from(files)) fd.append("file", f);
      const r = await uploadMedia(fd);
      setErr(r.errors.join(" "));
      if (r.assets.length === 1) onSelect(r.assets[0]);
      else setItems((cur) => [...r.assets, ...(cur ?? [])]);
    });

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose an image"
        className="flex max-h-[85dvh] w-full max-w-4xl flex-col rounded-2xl border border-line bg-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line p-4">
          <h2 className="font-medium text-text">Media library</h2>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="admin-input ml-auto max-w-xs" />
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => e.target.files?.length && upload(e.target.files)} />
          <button type="button" disabled={pending} onClick={() => fileRef.current?.click()} className="admin-btn gap-2">
            <Upload className="h-4 w-4" /> {pending ? "Uploading…" : "Upload"}
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="text-muted hover:text-text">
            <X className="h-5 w-5" />
          </button>
        </div>
        {err && <p className="px-4 pt-3 text-sm text-orange">{err}</p>}
        <div className="grid grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-4">
          {items === null && <p className="col-span-full text-sm text-muted">Loading…</p>}
          {items?.length === 0 && <p className="col-span-full text-sm text-muted">No images yet. Upload one to get started.</p>}
          {items?.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelect(a)}
              className="group overflow-hidden rounded-xl border border-line text-left transition hover:border-lime"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt={a.alt ?? ""} className="aspect-[4/3] w-full object-cover" loading="lazy" />
              <p className="truncate px-2 py-1.5 text-xs text-muted group-hover:text-text">{a.title || a.originalName}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
