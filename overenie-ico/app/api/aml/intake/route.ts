import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { createIntake, listIntakes, INTAKE_ENABLED, INTAKE_OFF_MSG } from "@/lib/aml/intake";
import { appUrl, mailEnabled, sendMail } from "@/lib/mail";
import { getOrg } from "@/lib/orgs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dotazníky klientov vopred (najnovšie prvé) – bez odpovedí (tie v detaile). */
export const GET = handler(async (req) => {
  if (!INTAKE_ENABLED) return NextResponse.json({ error: INTAKE_OFF_MSG }, { status: 404 });
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const list = await listIntakes(orgId);
  return NextResponse.json(
    list.map((x) => ({ token: x.token, label: x.label, email: x.email, createdAt: x.createdAt, createdBy: x.createdBy, expiresAt: x.expiresAt, status: x.status, recordId: x.recordId, submittedAt: x.submitted?.at, client: x.submitted ? (x.submitted.answer.clientType === "PO" ? `${x.submitted.answer.company || "IČO"} ${x.submitted.answer.ico || ""}`.trim() : x.submitted.answer.name) : undefined })),
    { headers: { "Cache-Control": "no-store" } },
  );
});

/** Nový odkaz na dotazník: { label?, email? } – s e-mailom a nastaveným odosielaním ho pošle klientovi. */
export const POST = handler(async (req) => {
  if (!INTAKE_ENABLED) return NextResponse.json({ error: INTAKE_OFF_MSG }, { status: 404 });
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  const orgName = me.org?.name || (await getOrg(orgId).catch(() => null))?.name;
  const it = await createIntake({ orgId, orgName, by: me.name || me.email, label: b.label, email: b.email });
  const link = `${appUrl(req)}/dotaznik/${it.token}`;
  let mailed = false;
  if (it.email && mailEnabled() && b.send !== false) {
    const r = await sendMail({
      to: it.email,
      subject: `Dotazník pre klienta${orgName ? ` – ${orgName}` : ""}`,
      text: `Dobrý deň,\n\n${orgName || "vaša zmluvná strana"} vás ako povinná osoba podľa zákona č. 297/2008 Z. z. žiada o vyplnenie krátkeho dotazníka pred začatím spolupráce (identifikácia, koneční užívatelia výhod, účel vzťahu, pôvod prostriedkov).\n\nDotazník vyplníte tu (platí ${new Date(it.expiresAt).toLocaleDateString("sk-SK")}):\n${link}\n\nVyplnenie trvá asi 5 minút. Ďakujeme.`,
    });
    mailed = r.sent;
    if (!r.sent) await audit({ type: "mail_failed", by: "system", target: it.email, orgId, detail: `dotazník klienta: ${r.error}` });
  }
  await audit({ type: "aml_record", by: me.email, orgId, detail: `dotazník klienta vopred${it.label ? ` (${it.label})` : ""} – odkaz platný do ${it.expiresAt.slice(0, 10)}${mailed ? `, odoslaný na ${it.email}` : ""}` });
  return NextResponse.json({ token: it.token, link, expiresAt: it.expiresAt, mailed });
});
