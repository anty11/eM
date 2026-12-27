import { NextResponse } from "next/server";
import { mailHealth, runHealth } from "@/lib/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Ranná kontrola zdrojov o 06:00 (Vercel Cron, `lib/health.ts`). Chránené CRON_SECRET, ak je nastavený. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const r = await runHealth();
  const mailed = await mailHealth(r);
  return NextResponse.json({ at: r.at, problems: r.problems, mailed });
}
