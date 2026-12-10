"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, Loader2, Search, Sparkles, Upload, X } from "lucide-react";
import { searchMedia, uploadMedia } from "@/app/admin/media-actions";
import { getJson, postJson } from "@/lib/admin-api";
import type { MediaAsset } from "@/lib/server/media-store";
import type { StockPhoto, StockProvider } from "@/lib/server/stock-images";

type Tab = "library" | "stock";
const PROVIDER_NAME: Record<StockProvider, string> = { pexels: "Pexels", unsplash: "Unsplash" };

/** Modal for choosing an image: the media library (previously used and uploaded images), uploads, or licensed stock photos. */
export function MediaPicker({
  onSelect,
  onClose,
  initialTab = "library",
  initialQuery = "",
  suggest,
}: {
  onSelect: (a: MediaAsset) => void;
  onClose: () => void;
  initialTab?: Tab;
  initialQuery?: string;
  /** AI keyword suggestions for stock search, from the article */
  suggest?: () => Promise<string[]>;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [items, setItems] = useState<MediaAsset[] | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (tab !== "library") return;
    const t = setTimeout(() => searchMedia(q).then(setItems), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, tab]);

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
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose an image"
        className="flex h-[85dvh] w-full max-w-5xl flex-col rounded-2xl border border-line bg-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div role="tablist" className="flex gap-1 rounded-full bg-[#f1f2f4] p-1">
            {(["library", "stock"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`rounded-full px-3.5 py-1.5 text-sm ${tab === t ? "bg-white font-medium text-text shadow-sm" : "text-muted hover:text-text"}`}
              >
                {t === "library" ? "Media library" : "Stock photos"}
              </button>
            ))}
          </div>
          {tab === "library" && (
            <>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your images…" className="admin-input ml-auto max-w-xs" />
              <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => e.target.files?.length && upload(e.target.files)} />
              <button type="button" disabled={pending} onClick={() => fileRef.current?.click()} className="admin-btn gap-2">
                <Upload className="h-4 w-4" /> {pending ? "Uploading…" : "Upload"}
              </button>
            </>
          )}
          <button type="button" onClick={onClose} aria-label="Close" className={`text-muted hover:text-text ${tab === "stock" ? "ml-auto" : ""}`}>
            <X className="h-5 w-5" />
          </button>
        </div>
        {tab === "library" ? (
          <>
            {err && <p className="px-4 pt-3 text-sm text-orange">{err}</p>}
            <p className="px-4 pt-3 text-xs text-subtle">Uploads are converted to WebP when that makes them smaller. Max 8 MB.</p>
            <div className="grid grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-4 lg:grid-cols-5">
              {items === null && <p className="col-span-full text-sm text-muted">Loading…</p>}
              {items?.length === 0 && <p className="col-span-full text-sm text-muted">No images yet. Upload one, or find a stock photo.</p>}
              {items?.map((a) => (
                <button key={a.id} type="button" onClick={() => onSelect(a)} className="group overflow-hidden rounded-xl border border-line text-left transition hover:border-lime">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.url} alt={a.alt ?? ""} className="aspect-[4/3] w-full object-cover" loading="lazy" />
                  <p className="truncate px-2 py-1.5 text-xs text-muted group-hover:text-text">
                    {a.title || a.originalName}
                    {a.provider && a.provider !== "upload" && <span className="text-subtle"> · {PROVIDER_NAME[a.provider]}</span>}
                  </p>
                </button>
              ))}
            </div>
          </>
        ) : (
          <StockSearch initialQuery={initialQuery} onSelect={onSelect} suggest={suggest} />
        )}
      </div>
    </div>
  );
}

function StockSearch({ initialQuery, onSelect, suggest }: { initialQuery: string; onSelect: (a: MediaAsset) => void; suggest?: () => Promise<string[]> }) {
  const [providers, setProviders] = useState<{ enabled: StockProvider[]; default: StockProvider | null } | null>(null);
  const [provider, setProvider] = useState<StockProvider | null>(null);
  const [q, setQ] = useState(initialQuery);
  const [orientation, setOrientation] = useState("landscape");
  const [photos, setPhotos] = useState<StockPhoto[] | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<StockPhoto | null>(null);
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [ideas, setIdeas] = useState<string[] | null>(null);
  const [ideasBusy, setIdeasBusy] = useState(false);

  const search = async (query = q, p = 1, prov = provider) => {
    if (!query.trim() || !prov) return;
    setBusy(true);
    setErr("");
    try {
      const r = await getJson<{ photos: StockPhoto[]; total: number }>(`/api/admin/stock?q=${encodeURIComponent(query)}&provider=${provider}&page=${p}&orientation=${orientation}`);
      setPhotos((cur) => (p === 1 ? r.photos : [...(cur ?? []), ...r.photos]));
      setTotal(r.total);
      setPage(p);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // load providers, then run the initial query with the default one
  useEffect(() => {
    getJson<{ providers: { enabled: StockProvider[]; default: StockProvider | null } }>("/api/admin/stock")
      .then((r) => {
        setProviders(r.providers);
        setProvider(r.providers.default);
        if (initialQuery && r.providers.default) search(initialQuery, 1, r.providers.default);
      })
      .catch((e: Error) => setErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const use = async () => {
    if (!sel) return;
    setBusy(true);
    setErr("");
    try {
      const r = await postJson<{ asset: MediaAsset }>("/api/admin/stock", { provider: sel.provider, id: sel.id, alt: alt.trim(), caption: caption.trim() });
      onSelect({ ...r.asset, alt: alt.trim() || r.asset.alt, caption: caption.trim() || r.asset.caption });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  if (providers && !providers.enabled.length)
    return (
      <div className="p-8 text-sm text-muted">
        <p className="font-medium text-text">No stock photo provider is set up.</p>
        <p className="mt-2">Add PEXELS_API_KEY and/or UNSPLASH_ACCESS_KEY to the server environment (see .env.example) and restart.</p>
      </div>
    );

  if (sel)
    return (
      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-4 md:grid-cols-[1fr_320px]">
        <div>
          <button type="button" onClick={() => setSel(null)} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-text">
            <ArrowLeft className="h-4 w-4" /> Back to results
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sel.preview} alt={sel.alt} className="max-h-[60dvh] w-full rounded-xl object-contain" style={{ background: sel.avgColor }} />
        </div>
        <div className="space-y-3 text-sm">
          <p className="text-muted">
            Photo by{" "}
            <a href={sel.photographerUrl} target="_blank" rel="noreferrer" className="text-lime underline">
              {sel.photographer}
            </a>{" "}
            on{" "}
            <a href={sel.pageUrl} target="_blank" rel="noreferrer" className="text-lime underline">
              {PROVIDER_NAME[sel.provider]}
            </a>
            <span className="block text-xs text-subtle">
              {sel.width}×{sel.height}
            </span>
          </p>
          <label className="block">
            <span className="font-medium text-text">ALT text</span>
            <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} className="admin-input mt-1.5" placeholder="Describe what the photo shows" />
          </label>
          <label className="block">
            <span className="font-medium text-text">Caption (optional)</span>
            <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} className="admin-input mt-1.5" />
          </label>
          <p className="text-xs text-subtle">
            {sel.provider === "pexels"
              ? "The photo is downloaded, converted to WebP and saved to the media library. The photographer and Pexels are credited in the caption."
              : "Unsplash requires its images to be served from Unsplash. The photo is added to the media library as a linked image, and the photographer and Unsplash are credited in the caption."}
          </p>
          {err && <p className="text-orange">{err}</p>}
          <button type="button" disabled={busy} onClick={use} className="admin-btn w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Use this photo
          </button>
        </div>
      </div>
    );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        className="flex flex-wrap items-center gap-2 px-4 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          search(q, 1);
        }}
      >
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search free stock photos…" className="admin-input pl-9" />
        </div>
        {providers && providers.enabled.length > 1 && (
          <select value={provider ?? ""} onChange={(e) => setProvider(e.target.value as StockProvider)} className="admin-input w-auto" aria-label="Provider">
            {providers.enabled.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_NAME[p]}
              </option>
            ))}
          </select>
        )}
        <select value={orientation} onChange={(e) => setOrientation(e.target.value)} className="admin-input w-auto" aria-label="Orientation">
          <option value="landscape">Landscape</option>
          <option value="portrait">Portrait</option>
          <option value="squarish">Square</option>
        </select>
        <button className="admin-btn" disabled={busy || !q.trim()}>
          Search
        </button>
        {suggest && (
          <button
            type="button"
            disabled={ideasBusy}
            onClick={async () => {
              setIdeasBusy(true);
              try {
                setIdeas(await suggest());
              } catch (e) {
                setErr((e as Error).message);
              } finally {
                setIdeasBusy(false);
              }
            }}
            className="admin-btn-ghost"
          >
            {ideasBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Suggest keywords
          </button>
        )}
      </form>
      {ideas && (
        <div className="flex flex-wrap gap-2 px-4 pt-3">
          {ideas.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setQ(k);
                search(k, 1);
              }}
              className="rounded-full border border-line px-3 py-1 text-sm hover:border-lime"
            >
              {k}
            </button>
          ))}
        </div>
      )}
      {err && <p className="px-4 pt-3 text-sm text-orange">{err}</p>}
      <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4 sm:grid-cols-3 lg:grid-cols-4">
        {photos === null && !busy && <p className="col-span-full text-sm text-muted">Search {provider ? PROVIDER_NAME[provider] : "stock photos"} for free, licensed images.</p>}
        {photos?.length === 0 && <p className="col-span-full text-sm text-muted">No results. Try simpler, more concrete words.</p>}
        {photos?.map((p) => (
          <button
            key={`${p.provider}-${p.id}`}
            type="button"
            onClick={() => {
              setSel(p);
              setAlt(p.alt);
              setCaption("");
            }}
            className="group overflow-hidden rounded-xl border border-line text-left hover:border-lime"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.thumb} alt={p.alt} loading="lazy" className="aspect-[4/3] w-full object-cover" style={{ background: p.avgColor }} />
            <p className="truncate px-2 py-1.5 text-xs text-muted">{p.photographer}</p>
          </button>
        ))}
        {photos && photos.length < total && (
          <button type="button" disabled={busy} onClick={() => search(q, page + 1)} className="admin-btn-ghost col-span-full justify-center">
            {busy ? "Loading…" : "Load more"}
          </button>
        )}
        {busy && !photos && <Loader2 className="col-span-full mx-auto h-6 w-6 animate-spin text-muted" />}
      </div>
      {provider && <p className="border-t border-line px-4 py-2 text-xs text-subtle">Photos provided by {PROVIDER_NAME[provider]}. Credit is added automatically.</p>}
    </div>
  );
}
