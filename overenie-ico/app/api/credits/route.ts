import { NextResponse } from "next/server";
import { handler, orgScope, requireUser, sameOrigin } from "@/lib/auth/guard";
import { creditSummary, extendCredit, upsell } from "@/lib/credits";
import { audit } from "@/lib/audit";
import { getOrg } from "@/lib/orgs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Jednorazové overenia firmy: zakúpené, platné, voľné a ponuka balíka (len pri jednorazovom účte). */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const org = me.org && me.org.id === orgId ? me.org : await getOrg(orgId);
  if (!org?.oneOff) return NextResponse.json({ oneOff: false }, { headers: { "Cache-Control": "no-store" } });
  const s = await creditSummary(orgId);
  return NextResponse.json({ oneOff: true, ...s, upsell: upsell(s) }, { headers: { "Cache-Control": "no-store" } });
});

/** Správca platformy: predĺženie platnosti jednorazového overenia na žiadosť zákazníka. */
export const POST = handler(async (req) => {
  sameOrigin(req);
  const me = await requireUser({ admin: true });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string; days?: number; note?: string };
  if (b.action !== "extend" || !b.id) return NextResponse.json({ error: "Neznáma akcia." }, { status: 400 });
  try {
    const c = await extendCredit(orgId, String(b.id), Number(b.days ?? 30), me.email, b.note);
    await audit({ type: "org_updated", by: me.email, orgId, detail: `jednorazové overenie ${c.kind} predĺžené do ${c.expiresAt.slice(0, 10)}${b.note ? ` (${String(b.note).slice(0, 80)})` : ""}` });
    return NextResponse.json({ ok: true, credit: c });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
});
