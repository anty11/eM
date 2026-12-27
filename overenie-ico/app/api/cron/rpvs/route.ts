import { NextResponse } from "next/server";
import { buildRpvsCopy } from "@/lib/sources/rpvscopy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Nočná kópia RPVS (Vercel Cron, `lib/sources/rpvscopy.ts`). Chránené CRON_SECRET, ak je nastavený. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const r = await buildRpvsCopy();
  return NextResponse.json(r, { status: r.error && !r.at ? 500 : 200 });
}
