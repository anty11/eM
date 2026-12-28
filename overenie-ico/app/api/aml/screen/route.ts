import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { countUsage } from "@/lib/usage";
import { subjectKey, useCredit } from "@/lib/credits";
import { getOrg } from "@/lib/orgs";
import { screenClient } from "@/lib/aml/record";
import { warmUp } from "@/lib/warm";
import { foPurpose, foPurposeLabel } from "@/lib/aml/purpose";

const INSTANCE = Math.random().toString(36).slice(2, 8);
let calls = 0;

/** Zobudenie funkcie AML preverenia (?warm=1) – načíta indexy sankcií a PEP do pamäte, nič nezapisuje. */
export const GET = handler(async () => {
  await requireUser();
  return NextResponse.json(await warmUp(INSTANCE, calls++ === 0), { headers: { "Cache-Control": "no-store" } });
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** AML preverenie klienta – krok 1: identifikácia, sankčné zoznamy a PEP. { type: "PO"|"FO", ico? | name, dob?, nationality?, address?, idDocument? } */
export const POST = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  calls++;
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  // fyzická osoba: povinný dôvod a potvrdenie – aplikácia nie je na lustráciu súkromných osôb (VOP)
  const purpose = b.type === "FO" ? foPurpose(b.purpose) : undefined;
  if (b.type === "FO" && (!purpose || b.confirmFo !== true)) return NextResponse.json({ error: "Pri fyzickej osobe vyberte dôvod overenia a potvrďte, že ide o obchodný vzťah." }, { status: 400 });
  // jednorazový účet: AML overenie len s voľným overením (priradí sa k subjektu; opakované preverenie toho istého klienta je bez overenia)
  const org = me.org && me.org.id === orgId ? me.org : await getOrg(orgId);
  if (org?.oneOff && me.role !== "admin") {
    const subj = b.type === "FO" ? subjectKey({ name: b.name, dob: b.dob }) : subjectKey({ ico: String(b.ico || "") });
    const label = b.type === "FO" ? String(b.name || "").slice(0, 120) : String(b.ico || "");
    if (!(await useCredit(orgId, "aml", subj, label))) return NextResponse.json({ error: "Nemáte voľné jednorazové AML overenie. Ďalšie si objednáte na obozretne.sk/objednat – alebo prejdite na balík AML 5, ak overujete pravidelne." }, { status: 402 });
  }
  const s = await screenClient(orgId, {
    type: b.type === "FO" ? "FO" : "PO",
    ico: b.ico ? String(b.ico) : undefined,
    country: b.country === "CZ" ? "CZ" : undefined,
    name: b.name ? String(b.name).slice(0, 160) : undefined,
    dob: b.dob ? String(b.dob).slice(0, 10) : undefined,
    nationality: b.nationality ? String(b.nationality).slice(0, 80) : undefined,
    address: b.address ? String(b.address).slice(0, 200) : undefined,
    idDocument: b.idDocument ? String(b.idDocument).slice(0, 80) : undefined,
    purpose,
    acting: b.acting && typeof b.acting === "object" ? { name: String(b.acting.name || "").slice(0, 160), role: b.acting.role, dob: b.acting.dob ? String(b.acting.dob).slice(0, 10) : undefined } : undefined,
  });
  await countUsage(orgId, "aml");
  await audit({ type: "aml_record", by: me.email, orgId, ico: s.profile?.ico, detail: `AML preverenie ${s.id}: ${s.profile?.name || s.input.name} (sankcie: ${s.sanctions.status}, PEP: ${s.pep.status})${purpose ? `; fyzická osoba, dôvod: ${foPurposeLabel(purpose)}` : ""}` });
  return NextResponse.json(s);
});
