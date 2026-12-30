import { NextResponse } from "next/server";
import { kv } from "@/lib/auth/kv";
import { bump } from "@/lib/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "neznáma";

/** Verejné: začatá objednávka (prvé vyplnenie formulára) – len počítadlo pre týždenný prehľad, bez osobných údajov. 5 / IP / hod. */
export async function POST(req: Request) {
  if ((await kv().incr(`rl:orderstart:${ipOf(req)}`, 3600).catch(() => 99)) <= 5) await bump("order_start");
  return new NextResponse(null, { status: 204 });
}
