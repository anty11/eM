import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/auth/guard";
import { suggestCompanies } from "@/lib/suggest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Návrhy firiem pri písaní IČO alebo názvu (Register právnických osôb). */
export const GET = handler(async (req) => {
  await requireUser();
  const q = new URL(req.url).searchParams.get("q") || "";
  try {
    return NextResponse.json(await suggestCompanies(q));
  } catch (e) {
    return NextResponse.json({ items: [], note: `register neodpovedal – zadajte IČO (${(e as Error).message.slice(0, 80)})` });
  }
});
