import "server-only";
import { findMediaByProvider, saveImageBuffer, saveRemoteAsset, type MediaAsset } from "@/lib/server/media-store";
import { safeFetch } from "@/lib/server/safe-fetch";

// Licensed stock photos.
// Pexels (PEXELS_API_KEY): photos may be downloaded and self-hosted. We download the large size,
//   convert it to WebP, store it in the media library and credit the photographer and Pexels.
// Unsplash (UNSPLASH_ACCESS_KEY): the API guidelines require hotlinking the returned image URLs,
//   triggering the photo's download endpoint when it's used, and crediting the photographer and
//   Unsplash with links (with utm parameters). We record the photo in the media library as a remote asset.
// STOCK_IMAGE_PROVIDER picks the default when both are configured.

export type StockProvider = "pexels" | "unsplash";
export type StockPhoto = {
  provider: StockProvider;
  id: string;
  width: number;
  height: number;
  thumb: string;
  preview: string;
  alt: string;
  photographer: string;
  photographerUrl: string;
  pageUrl: string;
  avgColor?: string;
};

const UTM = "utm_source=secure97_cms&utm_medium=referral";
const keys = () => ({ pexels: process.env.PEXELS_API_KEY?.trim(), unsplash: process.env.UNSPLASH_ACCESS_KEY?.trim() });

export function stockProviders(): { enabled: StockProvider[]; default: StockProvider | null } {
  const k = keys();
  const enabled = (["pexels", "unsplash"] as const).filter((p) => k[p]);
  const pref = process.env.STOCK_IMAGE_PROVIDER?.trim().toLowerCase();
  return { enabled: [...enabled], default: enabled.find((p) => p === pref) ?? enabled[0] ?? null };
}

type PexelsPhoto = {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  photographer_url: string;
  avg_color?: string;
  alt?: string;
  src: { original: string; large2x: string; large: string; medium: string; small: string; tiny: string };
};
type UnsplashPhoto = {
  id: string;
  width: number;
  height: number;
  color?: string;
  alt_description?: string | null;
  description?: string | null;
  urls: { raw: string; full: string; regular: string; small: string; thumb: string };
  links: { html: string; download_location: string };
  user: { name: string; links: { html: string } };
};

const withUtm = (u: string) => `${u}${u.includes("?") ? "&" : "?"}${UTM}`;

export async function searchStock(provider: StockProvider, query: string, page = 1, orientation?: "landscape" | "portrait" | "squarish"): Promise<{ photos: StockPhoto[]; total: number }> {
  const k = keys()[provider];
  if (!k) throw new Error(`${provider === "pexels" ? "PEXELS_API_KEY" : "UNSPLASH_ACCESS_KEY"} isn't set.`);
  const q = encodeURIComponent(query.slice(0, 100));
  const signal = AbortSignal.timeout(10_000);
  if (provider === "pexels") {
    const o = orientation === "squarish" ? "square" : orientation;
    const res = await fetch(`https://api.pexels.com/v1/search?query=${q}&per_page=24&page=${page}${o ? `&orientation=${o}` : ""}`, { headers: { Authorization: k }, signal });
    if (!res.ok) throw new Error(res.status === 401 ? "Pexels rejected the API key." : res.status === 429 ? "Pexels rate limit reached. Try again later." : `Pexels answered ${res.status}.`);
    const d = (await res.json()) as { photos: PexelsPhoto[]; total_results: number };
    return {
      total: d.total_results,
      photos: d.photos.map((p) => ({
        provider,
        id: String(p.id),
        width: p.width,
        height: p.height,
        thumb: p.src.medium,
        preview: p.src.large,
        alt: p.alt ?? "",
        photographer: p.photographer,
        photographerUrl: p.photographer_url,
        pageUrl: p.url,
        avgColor: p.avg_color,
      })),
    };
  }
  const res = await fetch(`https://api.unsplash.com/search/photos?query=${q}&per_page=24&page=${page}&content_filter=high${orientation ? `&orientation=${orientation}` : ""}`, {
    headers: { Authorization: `Client-ID ${k}`, "Accept-Version": "v1" },
    signal,
  });
  if (!res.ok) throw new Error(res.status === 401 ? "Unsplash rejected the access key." : res.status === 403 ? "Unsplash rate limit reached. Try again later." : `Unsplash answered ${res.status}.`);
  const d = (await res.json()) as { results: UnsplashPhoto[]; total: number };
  return {
    total: d.total,
    photos: d.results.map((p) => ({
      provider,
      id: p.id,
      width: p.width,
      height: p.height,
      thumb: p.urls.small,
      preview: p.urls.regular,
      alt: p.alt_description ?? p.description ?? "",
      photographer: p.user.name,
      photographerUrl: withUtm(p.user.links.html),
      pageUrl: withUtm(p.links.html),
      avgColor: p.color,
    })),
  };
}

/**
 * Adds the chosen photo to the media library (or returns the existing record) so it can be used
 * as a featured image or inserted into an article. Photo details are re-read from the provider,
 * never trusted from the browser.
 */
export async function importStockPhoto(provider: StockProvider, id: string, meta: { alt?: string; caption?: string }): Promise<MediaAsset> {
  const k = keys()[provider];
  if (!k) throw new Error("That stock provider isn't configured.");
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new Error("Invalid photo id.");
  const signal = AbortSignal.timeout(15_000);

  if (provider === "pexels") {
    const existing = await findMediaByProvider("pexels", id);
    if (existing) return existing;
    const res = await fetch(`https://api.pexels.com/v1/photos/${id}`, { headers: { Authorization: k }, signal });
    if (!res.ok) throw new Error(`Pexels answered ${res.status}.`);
    const p = (await res.json()) as PexelsPhoto;
    const file = await safeFetch(p.src.large2x, { timeoutMs: 20_000, maxBytes: 8_000_000, accept: "image/*" });
    const alt = (meta.alt || p.alt || "").slice(0, 200);
    const saved = await saveImageBuffer(file.body, `${alt || `pexels-${id}`}.jpg`, {
      alt,
      caption: meta.caption,
      title: alt,
      provider: "pexels",
      providerId: id,
      sourceUrl: p.url,
      photographer: p.photographer,
      photographerUrl: p.photographer_url,
      description: `Photo by ${p.photographer} on Pexels.`,
    });
    if ("error" in saved) throw new Error(saved.error);
    return saved;
  }

  const res = await fetch(`https://api.unsplash.com/photos/${id}`, { headers: { Authorization: `Client-ID ${k}`, "Accept-Version": "v1" }, signal });
  if (!res.ok) throw new Error(`Unsplash answered ${res.status}.`);
  const p = (await res.json()) as UnsplashPhoto;
  // required by the Unsplash API guidelines whenever a photo is used
  await fetch(p.links.download_location, { headers: { Authorization: `Client-ID ${k}`, "Accept-Version": "v1" }, signal }).catch((e) => console.error("unsplash download ping failed", e));
  const alt = (meta.alt || p.alt_description || "").slice(0, 200);
  return saveRemoteAsset({
    url: `${p.urls.regular}${p.urls.regular.includes("?") ? "&" : "?"}fm=webp&q=80`,
    originalName: `unsplash-${id}`,
    mime: "image/webp",
    size: 0,
    width: p.width,
    height: p.height,
    alt,
    title: alt,
    caption: meta.caption,
    description: `Photo by ${p.user.name} on Unsplash.`,
    provider: "unsplash",
    providerId: id,
    sourceUrl: withUtm(p.links.html),
    photographer: p.user.name,
    photographerUrl: withUtm(p.user.links.html),
  });
}
