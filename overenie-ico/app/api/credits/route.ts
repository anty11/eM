import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { creditSummary, upsell } from "@/lib/credits";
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
