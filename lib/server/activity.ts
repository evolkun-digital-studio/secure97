import "server-only";
import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/server/mongo";
import { userIdsWithRoles, type PublicUser, type Role } from "@/lib/server/users";

// ---------- activity_logs ----------

export type Activity = {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string; // e.g. "article.publish"
  targetType?: "article" | "media" | "redirect" | "user" | "session" | "settings";
  targetId?: string;
  targetTitle?: string;
  detail?: string;
};

const rid = () => `${Date.now().toString(36)}${randomBytes(4).toString("hex")}`;
const NO_ID = { projection: { _id: 0 } } as const;
const logs = async () => (await getDb()).collection<Activity>("activity_logs");

export const ACTION_LABELS: Record<string, string> = {
  "session.login": "signed in",
  "session.logout": "signed out",
  "article.create": "created",
  "article.update": "edited",
  "article.publish": "published",
  "article.unpublish": "unpublished",
  "article.schedule": "scheduled",
  "article.archive": "archived",
  "article.delete": "deleted",
  "article.restore": "restored a revision of",
  "article.submit": "submitted for review",
  "article.withdraw": "withdrew from review",
  "article.approve": "approved",
  "article.request_changes": "requested changes on",
  "article.duplicate": "created a copy:",
  "article.import": "imported a document into",
  "ai.settings": "changed AI settings",
  "media.stock": "added a stock image",
  "media.upload": "uploaded",
  "media.update": "edited details of",
  "media.delete": "deleted",
  "redirect.add": "added a redirect",
  "redirect.remove": "removed a redirect",
  "user.create": "added team member",
  "user.update": "updated team member",
  "user.reset_password": "reset the password of",
  "user.profile": "updated their profile",
  "user.password": "changed their password",
};

/** Best-effort: a failed log write never breaks the action that triggered it. */
export async function logActivity(actor: Pick<PublicUser, "id" | "name">, a: Omit<Activity, "id" | "at" | "actorId" | "actorName">) {
  try {
    await (await logs()).insertOne({ id: rid(), at: new Date().toISOString(), actorId: actor.id, actorName: actor.name, ...a });
  } catch (e) {
    console.error("activity log failed", e);
  }
}

export async function listActivity(filter: { actorId?: string; action?: string; targetId?: string } = {}, limit = 200): Promise<Activity[]> {
  const q: Record<string, unknown> = {};
  if (filter.actorId) q.actorId = filter.actorId;
  if (filter.action) q.action = { $regex: `^${filter.action.replace(/[^a-z_.]/g, "")}` };
  if (filter.targetId) q.targetId = filter.targetId;
  return (await logs()).find(q, NO_ID).sort({ at: -1 }).limit(limit).toArray();
}

// ---------- notifications + admin_preferences ----------

export type NotificationKind = "review_request" | "review_outcome" | "published" | "team";
export const NOTIFICATION_KINDS: { kind: NotificationKind; label: string; hint: string }[] = [
  { kind: "review_request", label: "Review requests", hint: "An author submits an article for review (editors and admins)." },
  { kind: "review_outcome", label: "Review outcomes", hint: "Your article is approved or changes are requested." },
  { kind: "published", label: "Your articles published", hint: "Someone publishes or schedules an article you wrote." },
  { kind: "team", label: "Account changes", hint: "Your role or password is changed by an admin." },
];

export type Notification = { id: string; userId: string; at: string; kind: NotificationKind; text: string; href?: string; read: boolean };
export type Preferences = { userId: string; notify: Partial<Record<NotificationKind, boolean>> };

const notes = async () => (await getDb()).collection<Notification>("notifications");
const prefs = async () => (await getDb()).collection<Preferences>("admin_preferences");

export async function getPreferences(userId: string): Promise<Preferences> {
  return (await (await prefs()).findOne({ userId }, NO_ID)) ?? { userId, notify: {} };
}

export async function setPreferences(userId: string, notify: Preferences["notify"]) {
  await (await prefs()).updateOne({ userId }, { $set: { notify } }, { upsert: true });
}

/** Sends an in-app notification to users (or everyone with the given roles), respecting their preferences. */
export async function notify(to: { userIds?: string[]; roles?: Role[]; except?: string }, n: { kind: NotificationKind; text: string; href?: string }) {
  try {
    const ids = new Set([...(to.userIds ?? []), ...(to.roles ? await userIdsWithRoles(to.roles) : [])]);
    if (to.except) ids.delete(to.except);
    if (!ids.size) return;
    const off = await (await prefs()).find({ userId: { $in: [...ids] }, [`notify.${n.kind}`]: false }).toArray();
    for (const p of off) ids.delete(p.userId);
    const at = new Date().toISOString();
    if (ids.size) await (await notes()).insertMany([...ids].map((userId) => ({ id: rid(), userId, at, read: false, ...n })));
  } catch (e) {
    console.error("notify failed", e);
  }
}

export async function listNotifications(userId: string, limit = 100): Promise<Notification[]> {
  return (await notes()).find({ userId }, NO_ID).sort({ at: -1 }).limit(limit).toArray();
}

export async function unreadCount(userId: string) {
  return (await notes()).countDocuments({ userId, read: false });
}

export async function markRead(userId: string, id?: string) {
  await (await notes()).updateMany({ userId, ...(id && { id }) }, { $set: { read: true } });
}
