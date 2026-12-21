import { NextResponse } from "next/server";
import { buildLists } from "@/lib/aml/lists";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Denná obnova vlastných sankčných zoznamov (EÚ, OSN, OFAC, UK) – Vercel Cron. Chránené CRON_SECRET, ak je nastavený.
 * Spustiť ručne: Diagnostika → „Sankčné zoznamy – postaviť index teraz“ (admin).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await buildLists());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
