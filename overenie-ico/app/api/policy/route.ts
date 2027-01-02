import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { firmFromRegister } from "@/lib/aml/firm";
import { orgRoleOf } from "@/lib/auth/users";
import { getOrg } from "@/lib/orgs";
import { hasPolicy } from "@/lib/plans";
import { confirmPolicy, getPolicy, policyConfirmed, savePolicy } from "@/lib/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 40;

/**
 * Smernica o preverovaní obchodných partnerov. GET – údaje firmy a či používateľ potvrdil použitie na vlastné riziko
 * (?register=1[&ico=] – údaje z registra na predvyplnenie, nič neukladá). POST { action: "save" | "confirm", … }.
 */
async function scope(req: Request) {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const org = await getOrg(orgId).catch(() => null);
  const locked = me.role === "admin" || hasPolicy(org) ? null : NextResponse.json({ error: "Smernica o preverovaní partnerov je v cene Balíka Pro a Premium. K ostatným balíkom ju dokúpite jednorazovo za 49 €.", addon: "policy" }, { status: 403 });
  return { me, orgId, org, locked };
}
const noStore = { headers: { "Cache-Control": "no-store" } };

export const GET = handler(async (req) => {
  const { me, orgId, org, locked } = await scope(req);
  if (locked) return locked;
  const q = new URL(req.url).searchParams;
  if (q.get("register")) {
    const r = await firmFromRegister({ ico: q.get("ico") || org?.ico, name: q.get("ico") ? undefined : org?.name, details: true }).catch(() => ({ reason: "Register teraz neodpovedá – údaje vyplňte ručne alebo to skúste neskôr." }));
    return NextResponse.json(r, noStore);
  }
  const [policy, confirmed] = await Promise.all([getPolicy(orgId), policyConfirmed(orgId, me.email)]);
  return NextResponse.json({ policy, confirmed }, noStore);
});

export const POST = handler(async (req) => {
  const { me, orgId, locked } = await scope(req);
  if (locked) return locked;
  const b = await req.json().catch(() => ({}));
  if (b.action === "save") {
    if (me.role !== "admin" && orgRoleOf(me) === "citatel") return NextResponse.json({ error: "Smernicu môže upraviť správca alebo preverovateľ." }, { status: 403 });
    const p = await savePolicy(orgId, b.policy, me.name || me.email);
    await audit({ type: "policy", by: me.email, orgId, detail: `Smernica o preverovaní partnerov upravená (verzia ${p.version || "–"})` });
    return NextResponse.json(p);
  }
  if (b.action === "confirm") {
    const c = await confirmPolicy(orgId, b, me);
    await audit({ type: "policy", by: me.email, orgId, detail: `Smernica o preverovaní partnerov – potvrdené použitie vzoru na vlastné riziko (znenie ${c.template}, verzia ${c.programVersion || "–"})` });
    return NextResponse.json(c);
  }
  return NextResponse.json({ error: "Neznáma akcia." }, { status: 400 });
});
