import { NextResponse } from "next/server";
import { listsStatus } from "@/lib/aml/status";

/** Verejný stav sankčných zoznamov a zoznamu PEP pre web a aplikáciu („Zoznamy aktualizované dnes 05:30“). */
export async function GET() {
  const s = await listsStatus();
  return NextResponse.json(s, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
