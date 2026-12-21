import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { getRecord } from "@/lib/aml/record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Jeden AML záznam (s kontrolou odtlačku – `intact`). */
export const GET = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const { id } = await ctx.params;
  const r = await getRecord(orgId, String(id).slice(0, 40));
  if (!r) return NextResponse.json({ error: "Záznam sa nenašiel." }, { status: 404 });
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
});
