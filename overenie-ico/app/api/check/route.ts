import { NextResponse } from "next/server";
import { releaseCredit, subjectKey, useCredit, type Credit } from "@/lib/credits";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { normalizeIco } from "@/lib/ico";
import { scan, scanIdFor } from "@/lib/scan";
import { getAiConfig } from "@/lib/ai/config";
import { recordScan } from "@/lib/companies";
import { countUsage } from "@/lib/usage";
import { retroBilled } from "@/lib/plans";
import { effectiveMode, getOrg } from "@/lib/orgs";
import { warmUp } from "@/lib/warm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Identita inštancie funkcie (záťažová skúška: koľko inštancií Vercel spustil a ktoré boli „studené“). */
const INSTANCE = Math.random().toString(36).slice(2, 8);
let served = 0;
let warmed = 0;

export const GET = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  // Správca platformy preveruje v mene zvolenej firmy (?org=), používateľ vždy vo svojej
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  // zobudenie funkcie pred preverením (studený štart) – načíta indexy do pamäte, nič nezapisuje
  if (new URL(req.url).searchParams.get("warm") === "1") return NextResponse.json(await warmUp(INSTANCE, served === 0 && !warmed++), { headers: { "Cache-Control": "no-store" } });
  const ico = normalizeIco(new URL(req.url).searchParams.get("ico") || "");
  if (!ico) return NextResponse.json({ error: "Zadajte platné IČO (6–8 číslic)." }, { status: 400 });
  // Do výsledku a protokolu ide len meno povereného zamestnanca – e-mail sa v zdieľaných výstupoch neuvádza (ostáva v audite).
  const scannedBy = me.name || "poverený zamestnanec";
  const org = me.org && me.org.id === orgId ? me.org : await getOrg(orgId);
  if (!org) return NextResponse.json({ error: "Firma neexistuje." }, { status: 404 });
  const orgName = org.name;
  // jednorazový účet: kontrola len s voľným overením (prvé spustenie ho priradí k IČO, ďalšie k tomu istému IČO je bez overenia)
  const subj = subjectKey({ ico });
  let credit: Credit | null = null;
  if (org.oneOff && me.role !== "admin") {
    credit = await useCredit(orgId, "check", subj, ico);
    if (!credit) return NextResponse.json({ error: "Nemáte voľné jednorazové preverenie partnera. Ďalšie si objednáte na obozretne.sk/objednat – alebo prejdite na balík, ak preverujete pravidelne." }, { status: 402 });
  }
  // Spätné preverenie k rozhodnému dátumu – len verzia Rozšírené; dátum musí byť v minulosti (nie starší ako 1. 1. 1993)
  const asOfRaw = new URL(req.url).searchParams.get("asOf") || "";
  let asOf: string | undefined;
  if (asOfRaw) {
    if (effectiveMode(org, me.role === "admin") !== "advokat" && !org.addons?.retro) return NextResponse.json({ error: "Spätné preverenie je v Balíku Pro a Premium; k Balíku Štart alebo AML balíku ho dokúpite (9,90 € za každé) – stačí nám napísať." }, { status: 403 });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfRaw) || isNaN(+new Date(asOfRaw)) || asOfRaw > new Date().toISOString().slice(0, 10) || asOfRaw < "1993-01-01")
      return NextResponse.json({ error: "Rozhodný dátum musí byť platný dátum v minulosti." }, { status: 400 });
    asOf = asOfRaw;
  }
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  // Záťažová skúška (len správca platformy): preverenie prebehne naostro, ale nezapíše sa do zoznamu firiem ani auditu
  const loadtest = new URL(req.url).searchParams.get("loadtest") === "1" && me.role === "admin";
  const servedBefore = served++;
  const ai = await getAiConfig().catch(() => null);
  const aiInfo = ai ? { available: true, auto: ai.auto, noApiSources: ai.noApiSources, provider: ai.provider } : { available: false };

  // Priebežné výsledky: každý zdroj sa pošle hneď, ako odpovie (NDJSON)
  if (new URL(req.url).searchParams.get("stream") === "1") {
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let open = true;
        const send = (o: unknown) => {
          if (!open) return;
          try {
            controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
          } catch {
            open = false;
          }
        };
        // číslo preverenia hneď na začiatku – protokol ho má, aj keby sa spojenie prerušilo pred koncom
        const scannedAt = new Date().toISOString();
        send({ type: "start", ico, scanId: scanIdFor(ico, scannedAt), scannedAt, scannedBy, orgName, ai: aiInfo, ...(loadtest ? { instance: INSTANCE, cold: servedBefore === 0, region: process.env.VERCEL_REGION } : {}) });
        // srdcový tep počas dlhých dopytov (registre bez API až 55 s), aby proxy spojenie neukončila
        const hb = setInterval(() => send({ type: "ping" }), 10000);
        try {
          const report = await scan(ico, (check, profile) => send({ type: "check", check, profile }), { asOf, fresh, scannedAt });
          if (credit && report.notFound) await releaseCredit(orgId, credit.id, "check", subj);
          if (!loadtest) {
            if (!report.notFound) await recordScan(orgId, { ico, name: report.profile.name, by: me.email, verdict: report.verdict.level, score: report.verdict.score, scanId: report.scanId, at: report.scannedAt });
            if (!report.notFound && !asOf) await countUsage(orgId, "check");
            if (!report.notFound && asOf && retroBilled(org)) await countUsage(orgId, "retro");
  if (!report.notFound && asOf && retroBilled(org)) await countUsage(orgId, "retro");
            await audit({ type: "scan", by: me.email, orgId, ico, company: report.profile.name || (report.notFound ? "IČO nenájdené" : undefined), verdict: report.notFound ? "not_found" : report.verdict.level, score: report.verdict.score, scanId: report.scanId });
          }
          send({ type: "done", report: { ...report, scannedBy, orgName, ai: aiInfo } });
        } catch (e) {
          send({ type: "error", error: (e as Error).message });
        } finally {
          clearInterval(hb);
        }
        open = false;
        controller.close();
      },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
  }

  const report = await scan(ico, undefined, { asOf, fresh });
  if (credit && report.notFound) await releaseCredit(orgId, credit.id, "check", subj);
  if (!report.notFound) await recordScan(orgId, { ico, name: report.profile.name, by: me.email, verdict: report.verdict.level, score: report.verdict.score, scanId: report.scanId, at: report.scannedAt });
  if (!report.notFound && !asOf) await countUsage(orgId, "check");
  if (!report.notFound && asOf && retroBilled(org)) await countUsage(orgId, "retro");
  await audit({
    type: "scan",
    by: me.email,
    orgId,
    ico,
    company: report.profile.name,
    verdict: report.verdict.level,
    score: report.verdict.score,
    scanId: report.scanId,
  });
  return NextResponse.json(
    { ...report, scannedBy, orgName, ai: aiInfo },
    { headers: { "Cache-Control": "no-store" } },
  );
});
