import "server-only";
import { MongoClient, type Db } from "mongodb";

const g = globalThis as unknown as { _mongo?: Promise<MongoClient>; _indexes?: Promise<void> };

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection("blogs").createIndex({ slug: 1 }, { unique: true }),
    db.collection("blogs").createIndex({ id: 1 }, { unique: true }),
    db.collection("blogs").createIndex({ status: 1, date: -1 }),
    db.collection("blog_revisions").createIndex({ postId: 1, savedAt: -1 }),
    db.collection("blog_redirects").createIndex({ from: 1 }, { unique: true }),
    db.collection("media_assets").createIndex({ id: 1 }, { unique: true }),
    db.collection("media_assets").createIndex({ createdAt: -1 }),
    db.collection("admins").createIndex({ username: 1 }, { unique: true }),
    db.collection("admins").createIndex({ id: 1 }, { unique: true }),
    db.collection("activity_logs").createIndex({ at: -1 }),
    db.collection("activity_logs").createIndex({ targetId: 1, at: -1 }),
    db.collection("notifications").createIndex({ userId: 1, at: -1 }),
    db.collection("admin_preferences").createIndex({ userId: 1 }, { unique: true }),
    db.collection("ai_usage").createIndex({ at: -1 }),
    db.collection("ai_usage").createIndex({ userId: 1, at: -1 }),
    db.collection("media_assets").createIndex({ url: 1 }),
  ]);
}

/** Shared client; cached on globalThis so dev hot-reloads don't open new pools. */
export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  if (!g._mongo) {
    const client = new MongoClient(uri);
    g._mongo = client.connect().catch(async (error: unknown) => {
      // A rejected promise must not poison every subsequent request (including HMR).
      g._mongo = undefined;
      await client.close().catch(() => {});
      throw error;
    });
  }
  const db = (await g._mongo).db(process.env.MONGODB_DB ?? "securr97");
  g._indexes ??= ensureIndexes(db).catch((e) => {
    g._indexes = undefined;
    throw e;
  });
  await g._indexes;
  return db;
}
