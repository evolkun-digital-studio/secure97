"use client";

import { useActionState } from "react";
import { updateAiSettings } from "@/app/admin/ai-actions";
import type { ActionState } from "@/app/admin/team-actions";
import type { AiSettings } from "@/lib/server/ai/client";

const fields: { name: Exclude<keyof AiSettings, "enabled">; label: string; hint: string; step?: number }[] = [
  { name: "perMinutePerUser", label: "Requests per minute, per user", hint: "Short-burst limit. Each AI tool click is one request." },
  { name: "dailyRequestsPerUser", label: "Requests per day, per user", hint: "Resets at 00:00 UTC." },
  { name: "monthlyTokenBudget", label: "Monthly token budget (all users)", hint: "Input + output tokens. 0 means no budget.", step: 100000 },
  { name: "maxOutputTokens", label: "Max output tokens per request", hint: "A 1,000-word article with metadata needs about 4,000–6,000." },
];

export function AiSettingsForm({ settings }: { settings: AiSettings }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateAiSettings, undefined);
  return (
    <form action={action} className="space-y-5 text-sm text-muted">
      <label className="flex items-start gap-3">
        <input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="mt-1 h-4 w-4" />
        <span>
          <span className="font-medium text-text">Enable AI tools</span>
          <span className="block text-xs text-subtle">Turns off every AI feature for all users without removing the API key.</span>
        </span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <label key={f.name} className="block">
            {f.label}
            <input name={f.name} type="number" min={0} step={f.step ?? 1} defaultValue={settings[f.name]} required className="admin-input mt-1.5" />
            <span className="mt-1 block text-xs text-subtle">{f.hint}</span>
          </label>
        ))}
      </div>
      {state?.error && <p className="text-sm text-[#b42318]">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
      <button disabled={pending} className="admin-btn">
        {pending ? "Saving…" : "Save AI settings"}
      </button>
    </form>
  );
}
