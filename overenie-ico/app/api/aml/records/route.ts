import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { listRecords, saveRecord } from "@/lib/aml/record";
import { getOrg } from "@/lib/orgs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Zoznam AML záznamov firmy (najnovšie prvé). */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  return NextResponse.json(await listRecords(orgId), { headers: { "Cache-Control": "no-store" } });
});

/** AML preverenie – krok 2: uloženie záznamu o vykonaní starostlivosti. { screenId, answers, resolutions, author } */
export const POST = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  const r = await saveRecord({ orgId, orgName: me.org?.name || (await getOrg(orgId).catch(() => null))?.name, by: me.email, author: String(b.author || me.name || me.email), screenId: String(b.screenId || ""), answers: b.answers || {}, resolutions: b.resolutions || {} });
  await audit({ type: "aml_record", by: me.email, orgId, ico: r.screening.profile?.ico, detail: `AML záznam ${r.id}: ${r.screening.profile?.name || r.screening.input.name} – ${r.risk.label}` });
  return NextResponse.json(r);
});
