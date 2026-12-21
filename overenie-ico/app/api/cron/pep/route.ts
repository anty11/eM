import { NextResponse } from "next/server";
import { buildPep } from "@/lib/aml/pep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Obnova vlastného zoznamu PEP z Wikidata po častiach – Vercel Cron 3× denne (05:50, 07:20, 09:40 UTC); každé spustenie urobí
 * chýbajúce, zlyhané alebo staršie časti, koľko stihne za ~4 min. Chránené CRON_SECRET, ak je nastavený.
 * Spustiť ručne: Diagnostika → „Zoznam PEP – postaviť teraz“ (admin).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await buildPep());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
