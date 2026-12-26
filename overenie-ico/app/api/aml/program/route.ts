import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { addTraining, createNoo, decideNoo, getNoo, getProgram, listNoo, listTrainings, saveProgram, trainingStatus } from "@/lib/aml/program";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Program vlastnej činnosti, školenia a interné hlásenia NOO firmy. GET – nastavenia, školenia, stav ročného školenia, viditeľné
 * hlásenia (?noo=ID – jedno hlásenie). POST { action: "program" | "training" | "noo" | "decide", … }.
 */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const q = new URL(req.url).searchParams;
  const orgId = orgScope(me, q.get("org"));
  if (q.get("noo")) {
    const r = await getNoo(orgId, String(q.get("noo")), me.email);
    if (!r) return NextResponse.json({ error: "Hlásenie sa nenašlo alebo k nemu nemáte prístup." }, { status: 404 });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  }
  const [program, trainings, noo] = await Promise.all([getProgram(orgId), listTrainings(orgId), listNoo(orgId, me.email)]);
  return NextResponse.json({ program, trainings, training: trainingStatus(trainings), noo }, { headers: { "Cache-Control": "no-store" } });
});

export const POST = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  const by = me.name || me.email;
  if (b.action === "program") {
    const p = await saveProgram(orgId, b.program, by);
    await audit({ type: "aml_record", by: me.email, orgId, detail: `Program vlastnej činnosti upravený (verzia ${p.version || "–"}, určená osoba ${p.designated?.name || "–"})` });
    return NextResponse.json(p);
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
