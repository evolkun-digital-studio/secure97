import "server-only";
import { randomBytes } from "node:crypto";
import { GridFSBucket } from "mongodb";
import { getDb } from "@/lib/server/mongo";
import { r2Delete, r2Enabled, r2Put, r2Url } from "@/lib/server/r2";

// Uploaded files live in MongoDB GridFS (bucket "media"); metadata in media_assets.
// Served at /uploads/<filename> by app/uploads/[file]/route.ts.
// When R2 is configured, new uploads go to Cloudflare R2 under uploads/<filename> instead.

export type MediaAsset = {
  id: string;
  filename: string; // e.g. mf3k2a-1a2b3c4d.jpg
  url: string; // /uploads/<filename> or R2 public URL
  storage?: "gridfs" | "r2";
  originalName: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  alt?: string;
  title?: string;
  caption?: string;
  description?: string;
  createdAt: string;
};

export const IMAGE_TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  "image/webp": { ext: "webp", magic: (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
  "image/gif": { ext: "gif", magic: (b) => b.toString("ascii", 0, 4) === "GIF8" },
};
export const MAX_UPLOAD = 8 * 1024 * 1024;

const assets = async () => (await getDb()).collection<MediaAsset>("media_assets");
const bucket = async () => new GridFSBucket(await getDb(), { bucketName: "media" });
const NO_ID = { projection: { _id: 0 } } as const;

/** Reads pixel size from the file header (JPEG/PNG/WebP/GIF); undefined if unknown. */
function imageSize(b: Buffer, mime: string): { width: number; height: number } | undefined {
  try {
    if (mime === "image/png") return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (mime === "image/gif") return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
    if (mime === "image/webp") {
      const chunk = b.toString("ascii", 12, 16);
      if (chunk === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
      if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
      if (chunk === "VP8L") {
        const bits = b.readUInt32LE(21);
        return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
      }
    }
    if (mime === "image/jpeg") {
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) return;
        const marker = b[i + 1];
        const len = b.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
          return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
  } catch {}
}

export async function saveUpload(file: File): Promise<MediaAsset | { error: string }> {
  if (file.size > MAX_UPLOAD) return { error: `${file.name}: max 8 MB.` };
  const type = IMAGE_TYPES[file.type];
  const buf = Buffer.from(await file.arrayBuffer());
  if (!type || !type.magic(buf)) return { error: `${file.name}: only JPEG, PNG, WebP or GIF images.` };
  const id = `${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
  const filename = `${id}.${type.ext}`;
  if (r2Enabled) {
    try {
      await r2Put(`uploads/${filename}`, buf, file.type);
    } catch (e) {
      console.error("R2 upload failed", e);
      return { error: `${file.name}: upload to storage failed.` };
    }
  } else {
    const b = await bucket();
    await new Promise<void>((resolve, reject) => {
      b.openUploadStream(filename, { metadata: { mime: file.type } }).on("error", reject).on("finish", () => resolve()).end(buf);
    });
  }
  const asset: MediaAsset = {
    id,
    filename,
    url: r2Enabled ? r2Url(`uploads/${filename}`) : `/uploads/${filename}`,
    storage: r2Enabled ? "r2" : "gridfs",
    originalName: file.name.slice(0, 200),
    mime: file.type,
    size: file.size,
    ...imageSize(buf, file.type),
    alt: "",
    createdAt: new Date().toISOString(),
  };
  await (await assets()).insertOne({ ...asset });
  return asset;
}

export async function listMedia(q = ""): Promise<MediaAsset[]> {
  const rx = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
  const filter = rx ? { $or: [{ originalName: rx }, { alt: rx }, { title: rx }, { caption: rx }] } : {};
  return (await assets()).find(filter, NO_ID).sort({ createdAt: -1 }).limit(500).toArray();
}

export async function updateMedia(id: string, meta: Pick<MediaAsset, "alt" | "title" | "caption" | "description">) {
  await (await assets()).updateOne({ id }, { $set: meta });
}

export async function deleteMedia(id: string) {
  const a = await (await assets()).findOneAndDelete({ id });
  if (!a) return;
  if (a.storage === "r2") return r2Delete(`uploads/${a.filename}`).catch((e) => console.error("R2 delete failed", e));
  const b = await bucket();
  for await (const f of b.find({ filename: a.filename })) await b.delete(f._id);
}

/** File bytes for the /uploads route, or null. */
export async function readUpload(filename: string): Promise<{ data: Buffer; mime: string } | null> {
  const b = await bucket();
  const f = await b.find({ filename }).limit(1).next();
  if (!f) return null;
  const chunks: Buffer[] = [];
  for await (const c of b.openDownloadStream(f._id)) chunks.push(c as Buffer);
  return { data: Buffer.concat(chunks), mime: (f.metadata?.mime as string) ?? "application/octet-stream" };
}

/** Deletes media library assets whose URL is in the list. Returns how many were removed. */
export async function deleteMediaByUrls(urls: string[]): Promise<number> {
  if (!urls.length) return 0;
  const found = await (await assets()).find({ url: { $in: urls } }, NO_ID).toArray();
  for (const a of found) await deleteMedia(a.id);
  return found.length;
}
