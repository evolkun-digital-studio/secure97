import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { logActivity } from "@/lib/server/activity";
import { guardApi, isResponse, zodMessage } from "@/lib/server/api-guard";
import { searchStock, stockProviders, importStockPhoto, type StockProvider } from "@/lib/server/stock-images";

const minute = new Map<string, number[]>();
function limited(userId: string, max = 30) {
  const now = Date.now();
  const r = (minute.get(userId) ?? []).filter((t) => now - t < 60_000);
  r.push(now);
  minute.set(userId, r);
  return r.length > max;
}

/** GET /api/admin/stock?q=&provider=&page=&orientation= — search; no q returns the configured providers. */
export async function GET(req: NextRequest) {
  const user = await guardApi(req, "media.upload");
  if (isResponse(user)) return user;
  const sp = req.nextUrl.searchParams;
  const providers = stockProviders();
  const q = (sp.get("q") ?? "").trim();
  if (!q) return NextResponse.json({ providers });
  const provider = (sp.get("provider") ?? providers.default) as StockProvider | null;
  if (!provider || !providers.enabled.includes(provider)) return NextResponse.json({ error: "No stock image provider is configured. Add PEXELS_API_KEY or UNSPLASH_ACCESS_KEY." }, { status: 503 });
  if (limited(user.id)) return NextResponse.json({ error: "Too many searches. Wait a minute." }, { status: 429 });
  const page = Math.min(50, Math.max(1, Number(sp.get("page")) || 1));
  const o = sp.get("orientation");
  try {
    const r = await searchStock(provider, q, page, o === "landscape" || o === "portrait" || o === "squarish" ? o : undefined);
    return NextResponse.json({ ...r, provider, providers });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

const UseBody = z.object({
  provider: z.enum(["pexels", "unsplash"]),
  id: z.string().min(1).max(40),
  alt: z.string().max(300).optional(),
  caption: z.string().max(500).optional(),
});

/** POST /api/admin/stock { provider, id, alt?, caption? } — adds the photo to the media library. */
export async function POST(req: Request) {
  const user = await guardApi(req, "media.upload");
  if (isResponse(user)) return user;
  const parsed = UseBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: zodMessage(parsed.error) }, { status: 400 });
  if (!stockProviders().enabled.includes(parsed.data.provider)) return NextResponse.json({ error: "That provider isn't configured." }, { status: 503 });
  if (limited(`${user.id}:use`, 20)) return NextResponse.json({ error: "Too many requests. Wait a minute." }, { status: 429 });
  try {
    const asset = await importStockPhoto(parsed.data.provider, parsed.data.id, parsed.data);
    await logActivity(user, { action: "media.stock", targetType: "media", targetId: asset.id, targetTitle: `${asset.provider}: ${asset.photographer ?? asset.originalName}` });
    return NextResponse.json({ asset });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
