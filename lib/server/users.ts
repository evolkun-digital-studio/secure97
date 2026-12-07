import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getDb } from "@/lib/server/mongo";

// Collection "admins": one document per admin-panel account.
export type Role = "admin" | "editor" | "author";
export const ROLES: Role[] = ["admin", "editor", "author"];
export const ROLE_INFO: Record<Role, string> = {
  admin: "Everything, including team members and permissions.",
  editor: "Edit, approve, publish and delete any article; manage media and redirects.",
  author: "Write articles and submit them for review. Can't publish.",
};

export type AdminUser = {
  id: string;
  username: string; // lowercase, unique
  name: string;
  email?: string;
  role: Role;
  passwordHash: string;
  sessionVersion: number; // bump to sign the user out everywhere
  disabled?: boolean;
  createdAt: string;
  lastLoginAt?: string;
};
export type PublicUser = Omit<AdminUser, "passwordHash">;

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [alg, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await scrypt(pw, Buffer.from(salt, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

export const passwordProblem = (pw: string) =>
  pw.length < 10 ? "Password must be at least 10 characters." : pw.length > 200 ? "Password is too long." : null;

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

const NO_SECRET = { projection: { _id: 0, passwordHash: 0 } } as const;
const users = async () => (await getDb()).collection<AdminUser>("admins");
export const newUserId = () => `u${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;

export async function countUsers() {
  return (await users()).countDocuments();
}

export async function findUserWithSecret(username: string) {
  return (await users()).findOne({ username: username.toLowerCase() }, { projection: { _id: 0 } });
}

export async function getUser(id: string): Promise<PublicUser | null> {
  return (await users()).findOne({ id }, NO_SECRET);
}

export async function getUserWithSecret(id: string) {
  return (await users()).findOne({ id }, { projection: { _id: 0 } });
}

export async function listUsers(): Promise<PublicUser[]> {
  return (await users()).find({}, NO_SECRET).sort({ createdAt: 1 }).toArray();
}

export async function createUser(u: { username: string; name: string; email?: string; role: Role; password: string }): Promise<PublicUser> {
  const doc: AdminUser = {
    id: newUserId(),
    username: u.username.toLowerCase(),
    name: u.name,
    ...(u.email && { email: u.email }),
    role: u.role,
    passwordHash: await hashPassword(u.password),
    sessionVersion: 1,
    createdAt: new Date().toISOString(),
  };
  await (await users()).insertOne({ ...doc });
  const { passwordHash: _omit, ...pub } = doc;
  void _omit;
  return pub;
}

export async function updateUser(id: string, patch: Partial<Pick<AdminUser, "name" | "email" | "role" | "disabled" | "lastLoginAt">>) {
  const unset = patch.email === "" ? { email: "" as const } : undefined;
  if (unset) delete patch.email;
  await (await users()).updateOne({ id }, { $set: patch, ...(unset && { $unset: unset }) });
}

/** Sets a new password and signs the user out of every other session. Returns the new session version. */
export async function setPassword(id: string, pw: string) {
  const u = await (await users()).findOneAndUpdate(
    { id },
    { $set: { passwordHash: await hashPassword(pw) }, $inc: { sessionVersion: 1 } },
    { returnDocument: "after" },
  );
  return u?.sessionVersion ?? 1;
}

export async function bumpSession(id: string) {
  await (await users()).updateOne({ id }, { $inc: { sessionVersion: 1 } });
}

export async function countActiveAdmins() {
  return (await users()).countDocuments({ role: "admin", disabled: { $ne: true } });
}

export async function userIdsWithRoles(roles: Role[]) {
  return (await (await users()).find({ role: { $in: roles }, disabled: { $ne: true } }).project<{ id: string }>({ id: 1 }).toArray()).map((u) => u.id);
}
