"use server";

import { logActivity } from "@/lib/server/activity";
import { assertUser } from "@/lib/server/admin-auth";
import { deleteMedia, listMedia, saveUpload, updateMedia, type MediaAsset } from "@/lib/server/media-store";

export async function uploadMedia(fd: FormData): Promise<{ assets: MediaAsset[]; errors: string[] }> {
  const user = await assertUser("media.upload");
  const files = fd.getAll("file").filter((f): f is File => f instanceof File).slice(0, 20);
  const assets: MediaAsset[] = [];
  const errors: string[] = [];
  for (const f of files) {
    const r = await saveUpload(f);
    if ("error" in r) errors.push(r.error);
    else assets.push(r);
  }
  if (!files.length) errors.push("No file selected.");
  for (const a of assets) await logActivity(user, { action: "media.upload", targetType: "media", targetId: a.id, targetTitle: a.originalName });
  return { assets, errors };
}

export async function searchMedia(q: string): Promise<MediaAsset[]> {
  await assertUser("media.upload");
  return listMedia(q.slice(0, 100));
}

export async function saveMediaMeta(id: string, meta: { alt?: string; title?: string; caption?: string; description?: string; decorative?: boolean; originalName?: string }) {
  const user = await assertUser("media.upload");
  const s = (v?: string, n = 500) => (v ?? "").trim().slice(0, n);
  await updateMedia(id, { alt: meta.decorative ? "" : s(meta.alt, 300), title: s(meta.title, 300), caption: s(meta.caption), description: s(meta.description, 2000), decorative: !!meta.decorative });
  await logActivity(user, { action: "media.update", targetType: "media", targetId: id, targetTitle: meta.originalName });
}

export async function removeMedia(id: string, name?: string) {
  const user = await assertUser("media.manage");
  await deleteMedia(id);
  await logActivity(user, { action: "media.delete", targetType: "media", targetId: id, targetTitle: name });
}
