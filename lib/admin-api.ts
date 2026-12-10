import type { AiRequest, AiResponse } from "@/lib/ai-schemas";

// Browser helpers for the admin API routes. Keys never reach the browser: these only call our own server.

export type AiResult<T extends AiRequest["task"]> = Extract<AiResponse, { task: T }> & { warnings?: string[] };

async function readJson(res: Response) {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status}).`);
  return data;
}

export async function aiRequest<T extends AiRequest["task"]>(req: AiRequest & { task: T }, signal?: AbortSignal): Promise<AiResult<T>> {
  const res = await fetch("/api/admin/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req), signal });
  return (await readJson(res)) as unknown as AiResult<T>;
}

export async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  return (await readJson(res)) as T;
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  return (await readJson(await fetch(url, { signal }))) as T;
}

export async function postForm<T>(url: string, fd: FormData, signal?: AbortSignal): Promise<T> {
  return (await readJson(await fetch(url, { method: "POST", body: fd, signal }))) as T;
}

export const fmtUsage = (u?: { inputTokens: number; outputTokens: number; costUsd: number | null }) =>
  u ? `${(u.inputTokens + u.outputTokens).toLocaleString("en")} tokens${u.costUsd !== null ? ` · ~$${u.costUsd.toFixed(3)}` : ""}` : "";
