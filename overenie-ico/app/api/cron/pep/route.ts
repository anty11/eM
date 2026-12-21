import { NextResponse } from "next/server";
import { buildPep } from "@/lib/aml/pep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Denná obnova vlastného zoznamu PEP z Wikidata – Vercel Cron. Chránené CRON_SECRET, ak je nastavený.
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
