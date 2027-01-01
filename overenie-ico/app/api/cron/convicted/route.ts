import { NextResponse } from "next/server";
import { buildConvictedCopy } from "@/lib/sources/convictedcopy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Denná kópia zoznamu odsúdených právnických osôb (Vercel Cron, `lib/sources/convictedcopy.ts`). Chránené CRON_SECRET, ak je nastavený. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const r = await buildConvictedCopy();
  return NextResponse.json(r, { status: r.error && !r.at ? 500 : 200 });
}
