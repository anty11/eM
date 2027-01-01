import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { getOrg } from "@/lib/orgs";
import { firmFromRegister } from "@/lib/aml/firm";
import { addTraining, confirmPrint, createNoo, decideNoo, getNoo, getProgram, hasConfirmed, listNoo, listTrainings, saveProgram, trainingStatus } from "@/lib/aml/program";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Program vlastnej činnosti, školenia a interné hlásenia NOO firmy. GET – nastavenia, školenia, stav ročného školenia, viditeľné
 * hlásenia (?noo=ID – jedno hlásenie; ?register=1[&ico=] – údaje firmy z registra na predvyplnenie, nič neukladá). POST { action: "program" | "confirm" | "training" | "noo" | "decide", … }.
 */
/** Program vlastnej činnosti je doplnok za poplatok – aktivuje ho správca platformy firme (Administrácia → Firmy). */
async function requireAddon(me: { role: string }, orgId: string) {
  if (me.role === "admin") return null;
  const o = await getOrg(orgId).catch(() => null);
  if (o?.addons?.program) return null;
  return NextResponse.json({ error: "Program vlastnej činnosti, školenia a interné hlásenia sú doplnok za poplatok. Ak oň máte záujem, napíšte nám – aktivujeme ho po dohode.", addon: "program" }, { status: 403 });
}

export const GET = handler(async (req) => {
  const me = await requireUser();
  const q = new URL(req.url).searchParams;
  const orgId = orgScope(me, q.get("org"));
  const locked = await requireAddon(me, orgId);
  if (locked) return locked;
  if (q.get("noo")) {
    const r = await getNoo(orgId, String(q.get("noo")), me.email);
    if (!r) return NextResponse.json({ error: "Hlásenie sa nenašlo alebo k nemu nemáte prístup." }, { status: 404 });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  }
  if (q.get("register")) {
    const o = q.get("ico") ? null : await getOrg(orgId).catch(() => null);
    const r = await firmFromRegister({ ico: q.get("ico") || o?.ico, name: o?.name }).catch(() => ({ reason: "Register teraz neodpovedá – údaje vyplňte ručne alebo to skúste neskôr." }));
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  }
  const [program, trainings, noo, confirmed] = await Promise.all([getProgram(orgId), listTrainings(orgId), listNoo(orgId, me.email), hasConfirmed(orgId, me.email)]);
  return NextResponse.json({ confirmed, program, trainings, training: trainingStatus(trainings), noo }, { headers: { "Cache-Control": "no-store" } });
});

export const POST = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const locked = await requireAddon(me, orgId);
  if (locked) return locked;
  const b = await req.json().catch(() => ({}));
  const by = me.name || me.email;
  if (b.action === "program") {
    const p = await saveProgram(orgId, b.program, by);
    await audit({ type: "aml_record", by: me.email, orgId, detail: `Program vlastnej činnosti upravený (verzia ${p.version || "–"}, určená osoba ${p.designated?.name || "–"})` });
    return NextResponse.json(p);
  }
  if (b.action === "confirm") {
    const c = await confirmPrint(orgId, b, me);
    await audit({ type: "aml_record", by: me.email, orgId, detail: `Program vlastnej činnosti – potvrdené použitie vzoru na vlastné riziko (znenie ${c.template}, verzia programu ${c.programVersion || "–"})` });
    return NextResponse.json(c);
  }
  if (b.action === "training") {
    const t = await addTraining(orgId, b.training, by);
    await audit({ type: "aml_record", by: me.email, orgId, detail: `Záznam o odbornej príprave ${t.id} (${t.date}, ${t.participants.length} účastníkov)` });
    return NextResponse.json(t);
  }
  if (b.action === "noo") {
    const r = await createNoo(orgId, b.noo, me);
    // do auditu bez obsahu hlásenia (dôvernosť)
    await audit({ type: "aml_record", by: me.email, orgId, detail: `Interné hlásenie NOO ${r.id} podané určenej osobe` });
    return NextResponse.json(r);
  }
  if (b.action === "decide") {
    const r = await decideNoo(orgId, String(b.id || ""), b.decision, me);
    await audit({ type: "aml_record", by: me.email, orgId, detail: `Interné hlásenie NOO ${r.id}: rozhodnutie určenej osoby zapísané` });
    return NextResponse.json(r);
  }
  return NextResponse.json({ error: "Neznáma akcia." }, { status: 400 });
});
