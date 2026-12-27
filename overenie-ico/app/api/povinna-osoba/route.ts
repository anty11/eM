import { NextResponse } from "next/server";
import { kv } from "@/lib/auth/kv";
import { handler } from "@/lib/auth/guard";
import { classifyActivities } from "@/lib/obliged";
import { runOne } from "@/lib/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "neznáma";

/** Verejné: ?ico= → predmety podnikania z RPO a orientačné posúdenie podľa § 5 zákona č. 297/2008 Z. z. (10 dopytov / IP / hod.). */
export const GET = handler(async (req) => {
  if ((await kv().incr(`rl:obl:${ipOf(req)}`, 3600)) > 10) return NextResponse.json({ error: "Príliš veľa dopytov – skúste to o hodinu." }, { status: 429 });
  const ico = (new URL(req.url).searchParams.get("ico") || "").replace(/\D/g, "");
  if (ico.length < 6 || ico.length > 8) return NextResponse.json({ error: "Zadajte IČO (6 až 8 číslic)." }, { status: 400 });
  const r = await runOne(ico.padStart(8, "0"), "rpo", {}).catch(() => null);
  const p = r?.profile;
  if (!p?.name || p.notFound) return NextResponse.json({ error: r?.check.status === "error" ? "Register právnických osôb neodpovedal – skúste to o chvíľu." : "Subjekt sa v Registri právnických osôb nenašiel." }, { status: r?.check.status === "error" ? 502 : 404 });
  const acts = p.activities || [];
  const { matches, cash } = classifyActivities(acts, p.name);
  return NextResponse.json({ ico: p.ico, name: p.name, terminated: p.terminated, activities: acts.length, matches, cash }, { headers: { "Cache-Control": "no-store" } });
});
