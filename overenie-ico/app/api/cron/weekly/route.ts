import { NextResponse } from "next/server";
import { mailWeekly, weeklyReport } from "@/lib/weekly";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Týždenný prehľad pre prevádzkovateľa (Vercel Cron v pondelok 06:10 UTC) – e-mail na ADMIN_EMAILS. Chránené CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const r = await weeklyReport();
    const mailed = new URL(req.url).searchParams.get("dry") ? 0 : await mailWeekly(r);
    return NextResponse.json({ ...r, mailed });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
