import "server-only";
import { createHash, randomBytes } from "node:crypto";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import type { AiUsageInfo } from "@/lib/ai-schemas";
import { getDb } from "@/lib/server/mongo";
import type { PublicUser } from "@/lib/server/users";
import { SYSTEM_PROMPT } from "./prompts";

// OpenAI access for the CMS. The key and model come from server env vars only:
//   OPENAI_API_KEY   (required to enable AI features)
//   OPENAI_MODEL     (optional, default below)
//   OPENAI_INPUT_PRICE_PER_1M / OPENAI_OUTPUT_PRICE_PER_1M  (optional, USD, for cost estimates)
// Limits are editable by admins in Settings → AI and stored in site_settings { _id: "ai_settings" }.

export const DEFAULT_MODEL = "gpt-5.4-mini";
export const aiModel = () => process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
export const aiConfigured = () => !!process.env.OPENAI_API_KEY?.trim();

const price = (v?: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && v !== undefined && v !== "" ? n : null;
};
export const priceConfig = () => ({ input: price(process.env.OPENAI_INPUT_PRICE_PER_1M), output: price(process.env.OPENAI_OUTPUT_PRICE_PER_1M) });

let client: OpenAI | undefined;
const openai = () => (client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 1, timeout: 120_000 }));

// ---------------------------------------------------------------- settings

export type AiSettings = {
  enabled: boolean;
  perMinutePerUser: number;
  dailyRequestsPerUser: number;
  monthlyTokenBudget: number; // all users, input + output tokens; 0 = unlimited
  maxOutputTokens: number;
};
export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: true,
  perMinutePerUser: 6,
  dailyRequestsPerUser: 80,
  monthlyTokenBudget: 3_000_000,
  maxOutputTokens: 9000,
};

type SettingsDoc = { _id: string } & Partial<AiSettings>;
export async function getAiSettings(): Promise<AiSettings> {
  const doc = await (await getDb()).collection<SettingsDoc>("site_settings").findOne({ _id: "ai_settings" });
  const s = { ...DEFAULT_AI_SETTINGS };
  if (doc) for (const k of Object.keys(s) as (keyof AiSettings)[]) if (doc[k] !== undefined) (s as Record<string, unknown>)[k] = doc[k];
  return s;
}
export async function saveAiSettings(s: AiSettings) {
  await (await getDb()).collection<SettingsDoc>("site_settings").updateOne({ _id: "ai_settings" }, { $set: s }, { upsert: true });
}

// ---------------------------------------------------------------- usage

export type AiUsage = {
  id: string;
  at: string;
  userId: string;
  userName: string;
  task: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  ok: boolean;
  error?: string;
  articleId?: string;
  ms: number;
};
const usageCol = async () => (await getDb()).collection<AiUsage>("ai_usage");

export function estimateCost(inputTokens: number, outputTokens: number): number | null {
  const p = priceConfig();
  if (p.input === null || p.output === null) return null;
  return Math.round(((inputTokens * p.input + outputTokens * p.output) / 1_000_000) * 10_000) / 10_000;
}

const monthStart = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
};
const dayStart = () => new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString();

export async function usageSummary(since = monthStart()) {
  const rows = await (await usageCol())
    .aggregate<{ _id: null; requests: number; failed: number; inputTokens: number; outputTokens: number; cost: number; priced: number }>([
      { $match: { at: { $gte: since } } },
      {
        $group: {
          _id: null,
          requests: { $sum: 1 },
          failed: { $sum: { $cond: ["$ok", 0, 1] } },
          inputTokens: { $sum: "$inputTokens" },
          outputTokens: { $sum: "$outputTokens" },
          cost: { $sum: { $ifNull: ["$costUsd", 0] } },
          priced: { $sum: { $cond: [{ $eq: ["$costUsd", null] }, 0, 1] } },
        },
      },
    ])
    .toArray();
  const r = rows[0] ?? { requests: 0, failed: 0, inputTokens: 0, outputTokens: 0, cost: 0, priced: 0 };
  return { since, requests: r.requests, failed: r.failed, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: r.priced ? Math.round(r.cost * 100) / 100 : null };
}

export async function recentUsage(limit = 30): Promise<AiUsage[]> {
  return (await usageCol()).find({}, { projection: { _id: 0 } }).sort({ at: -1 }).limit(limit).toArray();
}

export async function usageByUser(since = monthStart()) {
  return (await usageCol())
    .aggregate<{ _id: string; name: string; requests: number; tokens: number }>([
      { $match: { at: { $gte: since } } },
      { $group: { _id: "$userId", name: { $last: "$userName" }, requests: { $sum: 1 }, tokens: { $sum: { $add: ["$inputTokens", "$outputTokens"] } } } },
      { $sort: { tokens: -1 } },
    ])
    .toArray();
}

// ---------------------------------------------------------------- limits

export class AiError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const minuteWindow = new Map<string, number[]>();
const inFlight = new Map<string, number>(); // dedupe key -> started at
const running = new Map<string, number>(); // userId -> concurrent requests

/** Throws AiError if the user may not start another request now. Returns a release function. */
export async function acquire(user: Pick<PublicUser, "id">, task: string, payload: unknown): Promise<() => void> {
  if (!aiConfigured()) throw new AiError("AI isn't set up yet. Add OPENAI_API_KEY to the server environment.", 503);
  const s = await getAiSettings();
  if (!s.enabled) throw new AiError("AI features are turned off in Settings → AI.", 403);

  const now = Date.now();
  const recent = (minuteWindow.get(user.id) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= s.perMinutePerUser) throw new AiError(`Slow down a little: ${s.perMinutePerUser} AI requests per minute. Try again in a moment.`, 429);

  const key = `${user.id}:${task}:${createHash("sha256").update(JSON.stringify(payload)).digest("hex")}`;
  const started = inFlight.get(key);
  if (started && now - started < 180_000) throw new AiError("That exact request is already running. Wait for it to finish.", 409);
  if ((running.get(user.id) ?? 0) >= 2) throw new AiError("You already have two AI requests running. Wait for one to finish.", 429);

  const c = await usageCol();
  const today = await c.countDocuments({ userId: user.id, at: { $gte: dayStart() } });
  if (today >= s.dailyRequestsPerUser) throw new AiError(`Daily limit reached (${s.dailyRequestsPerUser} AI requests per person). It resets at midnight UTC.`, 429);
  if (s.monthlyTokenBudget > 0) {
    const m = await usageSummary();
    if (m.inputTokens + m.outputTokens >= s.monthlyTokenBudget) throw new AiError("This month's AI token budget is used up. An admin can raise it in Settings → AI.", 429);
  }

  recent.push(now);
  minuteWindow.set(user.id, recent);
  inFlight.set(key, now);
  running.set(user.id, (running.get(user.id) ?? 0) + 1);
  return () => {
    inFlight.delete(key);
    running.set(user.id, Math.max(0, (running.get(user.id) ?? 1) - 1));
  };
}

// ---------------------------------------------------------------- calls

export type InputContent = string | { type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "low" | "high" | "auto" };

type CallOpts<T extends z.ZodType> = {
  user: Pick<PublicUser, "id" | "name">;
  task: string;
  schema: T;
  input: string | { role: "user" | "assistant"; content: string | Exclude<InputContent, string>[] }[];
  articleId?: string | null;
  maxOutputTokens?: number;
  timeoutMs?: number;
};

/** One structured-output call: schema-validated result, usage recorded, errors made readable. */
export async function callStructured<T extends z.ZodType>(o: CallOpts<T>): Promise<{ data: z.infer<T>; usage: AiUsageInfo }> {
  const model = aiModel();
  const settings = await getAiSettings();
  const t0 = Date.now();
  let inputTokens = 0;
  let outputTokens = 0;
  const record = async (ok: boolean, error?: string) => {
    try {
      await (await usageCol()).insertOne({
        id: `${Date.now().toString(36)}${randomBytes(4).toString("hex")}`,
        at: new Date().toISOString(),
        userId: o.user.id,
        userName: o.user.name,
        task: o.task,
        model,
        inputTokens,
        outputTokens,
        costUsd: estimateCost(inputTokens, outputTokens),
        ok,
        ...(error && { error: error.slice(0, 300) }),
        ...(o.articleId && { articleId: o.articleId }),
        ms: Date.now() - t0,
      });
    } catch (e) {
      console.error("ai usage log failed", e);
    }
  };

  try {
    const res = await openai().responses.parse(
      {
        model,
        instructions: SYSTEM_PROMPT,
        input: o.input as OpenAI.Responses.ResponseInput | string,
        text: { format: zodTextFormat(o.schema, o.task.replace(/[^a-z_]/g, "_")) },
        max_output_tokens: Math.min(o.maxOutputTokens ?? settings.maxOutputTokens, settings.maxOutputTokens),
        store: false,
      },
      { timeout: o.timeoutMs ?? 120_000 },
    );
    inputTokens = res.usage?.input_tokens ?? 0;
    outputTokens = res.usage?.output_tokens ?? 0;
    if (res.status === "incomplete") {
      const why = res.incomplete_details?.reason === "max_output_tokens" ? "The response hit the output token limit. Raise it in Settings → AI or ask for less." : "The model stopped early.";
      await record(false, why);
      throw new AiError(why, 502);
    }
    const refusal = res.output.flatMap((m) => (m.type === "message" ? m.content : [])).find((c) => c.type === "refusal");
    if (refusal && "refusal" in refusal) {
      await record(false, "refused");
      throw new AiError(`The model declined: ${refusal.refusal}`, 422);
    }
    const parsed = o.schema.safeParse(res.output_parsed);
    if (!parsed.success) {
      await record(false, "invalid output");
      throw new AiError("The model returned something that didn't match the expected format. Try again.", 502);
    }
    await record(true);
    return { data: parsed.data, usage: { inputTokens, outputTokens, costUsd: estimateCost(inputTokens, outputTokens), model } };
  } catch (e) {
    if (e instanceof AiError) throw e;
    const msg = readableError(e);
    await record(false, msg);
    throw new AiError(msg, e instanceof OpenAI.APIError && e.status === 429 ? 429 : 502);
  }
}

function readableError(e: unknown): string {
  if (e instanceof OpenAI.APIConnectionTimeoutError) return "OpenAI took too long to answer. Try again, or ask for something shorter.";
  if (e instanceof OpenAI.APIConnectionError) return "Couldn't reach OpenAI. Check the server's internet connection.";
  if (e instanceof OpenAI.APIError) {
    if (e.status === 401) return "OpenAI rejected the API key. Check OPENAI_API_KEY.";
    if (e.status === 403) return "This OpenAI key can't use that model. Check OPENAI_MODEL.";
    if (e.status === 404) return `The model "${aiModel()}" wasn't found. Check OPENAI_MODEL.`;
    if (e.status === 429) return "OpenAI rate limit or quota reached. Wait a minute, or check the account's billing.";
    if (e.status === 400) return `OpenAI couldn't process the request: ${e.message.slice(0, 200)}`;
    return `OpenAI error (${e.status ?? "unknown"}). Try again.`;
  }
  console.error("ai call failed", e);
  return "Something went wrong talking to OpenAI. Try again.";
}
