"use client";

import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Loader2, Sparkles } from "lucide-react";
import type { ArticleContext, ImageMetadataOutput } from "@/lib/ai-schemas";
import { aiRequest } from "@/lib/admin-api";
import { listImages, setImageAttrs, setImageCaption, type DocImage } from "./editor-utils";

/** Generates image metadata from the actual image (vision) plus nearby article text. */
export function useImageMetadata(context: () => ArticleContext, articleId: string | null) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const generate = async (src: string, near: string): Promise<ImageMetadataOutput | null> => {
    setBusy(src);
    setError("");
    try {
      return (await aiRequest({ task: "image_metadata", src, near: near.slice(0, 3000), context: context(), articleId })).data;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, generate };
}

/** SEO fields for every image inside the article body. */
export function ImageSeo({ editor, context, articleId, aiEnabled, readOnly }: { editor: Editor | null; context: () => ArticleContext; articleId: string | null; aiEnabled: boolean; readOnly: boolean }) {
  const [images, setImages] = useState<DocImage[]>([]);
  const { busy, error, generate } = useImageMetadata(context, articleId);

  useEffect(() => {
    if (!editor) return;
    const refresh = () => setImages(listImages(editor));
    refresh();
    editor.on("update", refresh);
    return () => {
      editor.off("update", refresh);
    };
  }, [editor]);

  if (!images.length) return <p className="text-sm text-[#50565f]">No images in the article yet. Insert one with / → Image, or from the toolbar.</p>;

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-[#b42318]">{error}</p>}
      {images.map((im, i) => (
        <div key={`${im.pos}-${i}`} className="space-y-2 rounded-2xl border border-[#eceef1] p-3">
          <div className="flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.src} alt="" className="h-16 w-20 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 text-xs text-[#8a9099]">
              <p className="truncate">{im.src.split("/").pop()?.split("?")[0]}</p>
              {!im.alt && !im.decorative && <p className="mt-1 font-medium text-[#b26b00]">Missing ALT text</p>}
              {aiEnabled && !readOnly && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={async () => {
                    const m = await generate(im.src, im.near);
                    if (!m || !editor) return;
                    setImageAttrs(editor, im.pos, { alt: m.decorative ? "" : m.alt, title: m.title || null, ...(im.type === "figure" && { decorative: m.decorative }) });
                    if (m.caption && !im.caption) setImageCaption(editor, listImages(editor)[i]?.pos ?? im.pos, m.caption);
                  }}
                  className="mt-1 inline-flex items-center gap-1 font-medium text-[#0b6bde] hover:underline disabled:opacity-50"
                >
                  {busy === im.src ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Generate image metadata with AI
                </button>
              )}
            </div>
          </div>
          <label className="block text-sm">
            ALT text <span className="text-xs text-[#8a9099]">{im.alt.length}/125</span>
            <input
              value={im.decorative ? "" : im.alt}
              disabled={readOnly || im.decorative}
              onChange={(e) => editor && setImageAttrs(editor, im.pos, { alt: e.target.value })}
              placeholder={im.decorative ? "Decorative: empty alt" : "Describe what the image shows"}
              className="admin-input mt-1 h-10"
            />
          </label>
          <label className="block text-sm">
            Title
            <input value={im.title} disabled={readOnly} onChange={(e) => editor && setImageAttrs(editor, im.pos, { title: e.target.value || null })} className="admin-input mt-1 h-10" />
          </label>
          <label className="block text-sm">
            Caption <span className="text-xs text-[#8a9099]">(shown under the image; edit credits in the editor)</span>
            <input
              defaultValue={im.caption}
              key={im.caption}
              disabled={readOnly}
              onBlur={(e) => editor && e.target.value !== im.caption && setImageCaption(editor, im.pos, e.target.value)}
              className="admin-input mt-1 h-10"
            />
          </label>
          {im.type === "figure" && (
            <label className="flex items-center gap-2 text-sm text-[#3c4149]">
              <input type="checkbox" disabled={readOnly} checked={im.decorative} onChange={(e) => editor && setImageAttrs(editor, im.pos, { decorative: e.target.checked, ...(e.target.checked && { alt: "" }) })} />
              Purely decorative (use an empty ALT attribute)
            </label>
          )}
        </div>
      ))}
    </div>
  );
}
