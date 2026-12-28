import { NextResponse } from "next/server";
import { NewsError, subscribe } from "@/lib/newsletter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Verejné: prihlásenie na odber noviniek (`lib/newsletter.ts`). */
export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "neznáma";
  try {
    const r = await subscribe(await req.json().catch(() => ({})), ip);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof NewsError) return NextResponse.json({ error: e.message }, { status: 400 });
    return NextResponse.json({ error: "Prihlásenie sa nepodarilo – skúste to neskôr." }, { status: 500 });
  }
}
