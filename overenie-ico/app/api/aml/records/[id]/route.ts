import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { approveRecord, endRecord, getRecord } from "@/lib/aml/record";
import { audit } from "@/lib/audit";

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

/** Akcie nad záznamom (záznam sa nemení): { action: "end", date, reason } – ukončenie vzťahu; { action: "approve" } – súhlas štatutára. */
export const POST = handler(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const { id } = await ctx.params;
  const b = await req.json().catch(() => ({}));
  if (b.action === "end") {
    const e = await endRecord(orgId, String(id).slice(0, 40), { date: String(b.date || ""), reason: String(b.reason || ""), by: me.name || me.email });
    await audit({ type: "aml_record", by: me.email, orgId, detail: `AML záznam ${id}: ukončenie vzťahu ${e.date}${e.reason ? ` (${e.reason})` : ""}` });
    return NextResponse.json(e);
  }
  if (b.action === "approve") {
    const a = await approveRecord(orgId, String(id).slice(0, 40), { name: me.name || me.email, email: me.email });
    await audit({ type: "aml_record", by: me.email, orgId, detail: `AML záznam ${id}: súhlas štatutárneho orgánu potvrdený v aplikácii` });
    return NextResponse.json(a);
  }
  return NextResponse.json({ error: "Neznáma akcia." }, { status: 400 });
});
