import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { retentionPlan, setHold } from "@/lib/retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Plán mazania firmy: po lehote (podržané) a do 30 dní. */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  return NextResponse.json(await retentionPlan(orgId), { headers: { "Cache-Control": "no-store" } });
});

/** { kind: "aml" | "protocol", id, reason } – ponechať po lehote; { …, release: true } – zrušiť ponechanie. */
export const POST = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  const kind = b.kind === "protocol" ? "protocol" : "aml";
  const id = String(b.id || "").slice(0, 60);
  if (!id) return NextResponse.json({ error: "Chýba položka." }, { status: 400 });
  await setHold(orgId, kind, id, b.release ? null : { reason: String(b.reason || ""), by: me.name || me.email }, me.email);
  return NextResponse.json(await retentionPlan(orgId));
});
