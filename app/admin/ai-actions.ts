"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/server/activity";
import { assertUser } from "@/lib/server/admin-auth";
import { getAiSettings, saveAiSettings, type AiSettings } from "@/lib/server/ai/client";
import type { ActionState } from "./team-actions";

const num = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const Settings = z.object({
  enabled: z.boolean(),
  perMinutePerUser: num(1, 60),
  dailyRequestsPerUser: num(1, 2000),
  monthlyTokenBudget: num(0, 1_000_000_000),
  maxOutputTokens: num(1000, 32_000),
});

/** Admin-only: AI usage limits. Keys and the model stay in server environment variables. */
export async function updateAiSettings(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await assertUser("team.manage");
  const parsed = Settings.safeParse({
    enabled: form.get("enabled") === "on",
    perMinutePerUser: form.get("perMinutePerUser"),
    dailyRequestsPerUser: form.get("dailyRequestsPerUser"),
    monthlyTokenBudget: form.get("monthlyTokenBudget"),
    maxOutputTokens: form.get("maxOutputTokens"),
  });
  if (!parsed.success) return { error: `Check the values: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` };
  const before = await getAiSettings();
  const next: AiSettings = parsed.data;
  await saveAiSettings(next);
  const changed = (Object.keys(next) as (keyof AiSettings)[]).filter((k) => next[k] !== before[k]).map((k) => `${k}: ${before[k]} → ${next[k]}`);
  await logActivity(me, { action: "ai.settings", targetType: "settings", targetTitle: "AI settings", detail: changed.join(", ") || "no change" });
  revalidatePath("/admin/settings/ai");
  revalidatePath("/admin/ai");
  return { ok: "AI settings saved." };
}
