import "server-only";
import { randomBytes } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { isLive, postId, seedPosts, type Post } from "@/lib/blog";
import { getDb } from "@/lib/server/mongo";

// MongoDB collections: blogs, blog_revisions, blog_redirects.
export const POSTS_TAG = "posts";
export const REDIRECTS_TAG = "redirects";

export const newId = () => `${Date.now().toString(36)}${randomBytes(4).toString("hex")}`;
const NO_ID = { projection: { _id: 0 } } as const;

export type Revision = { id: string; postId: string; savedAt: string; note: string; post: Post };
export type Redirect = { from: string; to: string; createdAt: string; auto?: boolean };

const blogs = async () => (await getDb()).collection<Post>("blogs");
const revisions = async () => (await getDb()).collection<Revision>("blog_revisions");
const redirects = async () => (await getDb()).collection<Redirect>("blog_redirects");

let seeded: Promise<void> | undefined;
/** First run: copy posts from the older "posts" collection, or insert the seed articles. */
function ensureSeeded() {
  seeded ??= (async () => {
    const db = await getDb();
    const marker = db.collection<{ _id: string }>("site_settings");
    if (await marker.findOne({ _id: "blogs_seeded" })) return;
    const legacy = await db.collection<Post>("posts").find({}, NO_ID).toArray();
    const now = new Date().toISOString();
    const docs = (legacy.length ? legacy : seedPosts).map((p) => ({ ...p, id: postId(p), createdAt: p.createdAt ?? now }));
    const c = await blogs();
    if (!(await c.countDocuments())) await c.insertMany(docs.map((d) => ({ ...d })));
    await marker.updateOne({ _id: "blogs_seeded" }, { $set: { at: now } }, { upsert: true });
  })().catch((e) => {
    seeded = undefined;
    throw e;
  });
  return seeded;
}

// ---------- admin reads/writes ----------

export async function listAllPosts(): Promise<Post[]> {
  await ensureSeeded();
  return (await blogs()).find({}, NO_ID).sort({ date: -1 }).toArray();
}

export async function getPostById(id: string): Promise<Post | null> {
  await ensureSeeded();
  return (await blogs()).findOne({ id }, NO_ID);
}

export async function slugTaken(slug: string, exceptId?: string) {
  return !!(await (await blogs()).findOne({ slug, ...(exceptId ? { id: { $ne: exceptId } } : {}) }));
}

/** Replace (or insert) a post. Snapshots the previous version into blog_revisions. */
export async function writePost(post: Post, note: string): Promise<Post | null> {
  const c = await blogs();
  const prev = await c.findOne({ id: post.id }, NO_ID);
  if (prev) await addRevision(prev, note);
  await c.replaceOne({ id: post.id }, post, { upsert: true });
  if (prev && prev.slug !== post.slug && isLive(prev)) await addRedirect(prev.slug, post.slug, true);
  else await removeRedirect(post.slug); // this slug now belongs to a real article
  return prev;
}

export async function removePost(id: string) {
  const prev = await (await blogs()).findOneAndDelete({ id }, NO_ID);
  if (prev) await addRevision(prev, "Deleted");
  return prev;
}

const normMeta = (s?: string) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Another live article (published or scheduled) with the same title, SEO title or meta description.
 * Used to block publishing duplicate metadata.
 */
export async function findDuplicateMeta(
  exceptId: string,
  m: { title: string; metaTitle?: string; metaDescription?: string },
): Promise<{ field: string; title: string; id: string } | null> {
  const others = (await (await blogs()).find({ id: { $ne: exceptId }, status: { $nin: ["draft", "archived", "review"] } }, NO_ID).toArray()).filter((p) => p.id !== exceptId);
  const title = normMeta(m.title);
  const metaTitle = normMeta(m.metaTitle || m.title);
  const desc = normMeta(m.metaDescription);
  for (const p of others) {
    if (title && normMeta(p.title) === title) return { field: "The title", title: p.title, id: postId(p) };
    if (metaTitle && normMeta(p.seo?.title || p.title) === metaTitle) return { field: "The SEO title", title: p.title, id: postId(p) };
    if (desc && normMeta(p.seo?.description) === desc) return { field: "The meta description", title: p.title, id: postId(p) };
  }
  return null;
}

// ---------- revisions ----------

async function addRevision(post: Post, note: string) {
  const c = await revisions();
  await c.insertOne({ id: newId(), postId: postId(post), savedAt: new Date().toISOString(), note, post });
  // keep the 50 most recent per article
  const old = await c.find({ postId: postId(post) }).sort({ savedAt: -1 }).skip(50).project({ id: 1 }).toArray();
  if (old.length) await c.deleteMany({ id: { $in: old.map((r) => r.id) } });
}

export async function listRevisions(postIdValue: string): Promise<Revision[]> {
  return (await revisions()).find({ postId: postIdValue }, NO_ID).sort({ savedAt: -1 }).toArray();
}

export async function getRevision(id: string): Promise<Revision | null> {
  return (await revisions()).findOne({ id }, NO_ID);
}

export async function recentRevisions(limit = 8): Promise<Revision[]> {
  return (await revisions()).find({}, NO_ID).sort({ savedAt: -1 }).limit(limit).toArray();
}

// ---------- redirects (slug -> slug, under /blog) ----------

export async function listRedirects(): Promise<Redirect[]> {
  return (await redirects()).find({}, NO_ID).sort({ createdAt: -1 }).toArray();
}

export async function addRedirect(from: string, to: string, auto = false) {
  if (from === to) return;
  const c = await redirects();
  await c.updateMany({ to: from }, { $set: { to } }); // collapse chains a->from => a->to
  // the target slug is live now, so it can't redirect anywhere; and replace any old rule for `from`
  await c.deleteMany({ from: { $in: [to, from] } });
  await c.insertOne({ from, to, auto, createdAt: new Date().toISOString() });
  await c.deleteMany({ $expr: { $eq: ["$from", "$to"] } }); // drop loops created by the collapse
}

export async function removeRedirect(from: string) {
  await (await redirects()).deleteOne({ from });
}

export async function getRedirect(from: string): Promise<string | null> {
  "use cache";
  cacheTag(REDIRECTS_TAG);
  return (await (await redirects()).findOne({ from }))?.to ?? null;
}

// ---------- public, cached ----------

const byDate = (a: Post, b: Post) => b.date.localeCompare(a.date);

/** Live posts, newest first. Invalidated by the admin via the "posts" tag; re-checked every minute for scheduled posts. */
export async function getPublishedPosts(): Promise<Post[]> {
  "use cache";
  cacheTag(POSTS_TAG);
  cacheLife("minutes");
  await ensureSeeded();
  const now = Date.now();
  const docs = await (await blogs()).find({ status: { $nin: ["draft", "archived"] } }, NO_ID).toArray();
  return docs.filter((p) => isLive(p, now)).sort(byDate);
}

export async function getPublishedPost(slug: string): Promise<Post | undefined> {
  return (await getPublishedPosts()).find((p) => p.slug === slug);
}

// ---------- permanent delete ----------

/** Media URLs an article points at (cover, social image, images in the body). */
export function mediaUrlsOf(p: Post): string[] {
  const urls = new Set<string>();
  if (p.cover) urls.add(p.cover);
  if (p.seo?.ogImage) urls.add(p.seo.ogImage);
  for (const b of p.body ?? []) if (b.type === "image") urls.add(b.src);
  for (const m of (p.content ?? "").matchAll(/<img[^>]+src="([^"]+)"/g)) urls.add(m[1]);
  return [...urls];
}

/**
 * Permanently removes an article, its revisions and redirects that point to it.
 * Tags, category and SEO data live on the article document, so they go with it.
 * Returns the deleted article, or null if it didn't exist.
 */
export async function purgePost(id: string): Promise<Post | null> {
  const prev = await (await blogs()).findOneAndDelete({ id }, NO_ID);
  if (!prev) return null;
  await (await revisions()).deleteMany({ postId: id });
  await (await redirects()).deleteMany({ $or: [{ to: prev.slug }, { from: prev.slug }] });
  return prev;
}

/** Of the given URLs, the ones no remaining article uses. */
export async function unusedMediaUrls(urls: string[]): Promise<string[]> {
  if (!urls.length) return [];
  const rest = await (await blogs()).find({}, NO_ID).toArray();
  const used = new Set(rest.flatMap(mediaUrlsOf));
  return urls.filter((u) => !used.has(u));
}
