import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { usageStatus } from "@/lib/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Využitie balíka firmy v aktuálnom fakturačnom období (preverenia a AML overenia oproti limitu). */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  return NextResponse.json(await usageStatus(orgId), { headers: { "Cache-Control": "no-store" } });
});
