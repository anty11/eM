/** Záloha identifikácie z Obchodného registra (orsr.sk), keď RPO neodpovie. Spustenie: npm test */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { orsrExtractLinks, parseOrsrExtract } from "../lib/sources/orsr";
import { checkRpo } from "../lib/sources/rpo";
import type { Ctx } from "../lib/types";

const vypisBytes = readFileSync(new URL("./fixtures/orsr-vypis.cp1250.html", import.meta.url));
const hladaj = readFileSync(new URL("./fixtures/orsr-hladaj.html", import.meta.url), "utf8");

async function main() {
  // 1) parsovanie výpisu (windows-1250)
  const html = new TextDecoder("windows-1250").decode(vypisBytes);
  const o = parseOrsrExtract(html, "https://www.orsr.sk/vypis.asp?ID=1366&SID=2&P=0")!;
  assert.equal(o.name, "SLOVNAFT, a.s.");
  assert.equal(o.address, "Vlčie hrdlo 1, Bratislava 824 12");
  assert.equal(o.legalForm, "Akciová spoločnosť");
  assert.equal(o.established, "1992-05-01");
  assert.equal(o.registrationNumber, "Sa, vložka 426/B");
  assert.equal(o.inLiquidation, false);
  assert.deepEqual(o.statutory.map((s) => s.name), ["Ing. Gabriel Szabó", "Ferenc Horváth"]);
  assert.equal(o.statutory[0].role, "predseda predstavenstva");
  assert.equal(o.statutory[1].since, "2020-06-20");
  assert.deepEqual(o.owners.map((s) => s.name), ["MOL Nyrt."]);
  assert.equal(o.owners[0].role, "akcionár");
  assert.equal(o.acting, "Za spoločnosť konajú dvaja členovia predstavenstva spoločne.", "konanie menom spoločnosti");
  assert.deepEqual(o.procurators, []);
  assert.deepEqual(orsrExtractLinks(hladaj), ["https://www.orsr.sk/vypis.asp?ID=1366&SID=2&P=0"]);
  console.log("OK – parsovanie výpisu z obchodného registra.");

  // 2) RPO zlyhá → identifikácia z orsr.sk
  const calls: string[] = [];
  globalThis.fetch = (async (input: any) => {
    const url = String(input);
    calls.push(url);
    const u = new URL(url);
    if (u.host === "api.statistics.sk") return new Response("Service Unavailable", { status: 503 });
    if (u.host === "www.orsr.sk" && u.pathname.includes("hladaj_ico")) return new Response(hladaj, { headers: { "content-type": "text/html; charset=windows-1250" } });
    if (u.host === "www.orsr.sk" && u.pathname.includes("vypis")) return new Response(vypisBytes, { headers: { "content-type": "text/html" } });
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  const ctx: Ctx = { ico: "31322832", profile: { ico: "31322832" } } as Ctx;
  const t0 = Date.now();
  const r = await checkRpo(ctx);
  assert.equal(r.status, "ok", r.summary);
  assert.equal((r.data as any).via, "orsr");
  assert.ok(r.summary.includes("podľa Obchodného registra SR"));
  assert.equal(ctx.profile.name, "SLOVNAFT, a.s.");
  assert.equal(ctx.profile.statutory?.length, 2);
  assert.ok(r.findings.some((f) => f.severity === "positive"), "stabilná história");
  assert.ok(Date.now() - t0 < 3000, "pri rýchlej chybe RPO sa záloha spustí hneď");
  assert.ok(calls.some((c) => c.includes("hladaj_ico.asp?ICO=31322832")));
  console.log("OK – RPO nedostupné → identifikácia z orsr.sk.");

  // 2b) RPO mešká (neodpovedá) → po 7 s sa spustí orsr.sk, po ďalších 3 s sa použije
  globalThis.fetch = (async (input: any) => {
    const u = new URL(String(input));
    if (u.host === "api.statistics.sk") return new Promise<Response>((r) => setTimeout(() => r(new Response("{}", { status: 504 })), 16000));
    if (u.pathname.includes("hladaj_ico")) return new Response(hladaj);
    return new Response(vypisBytes);
  }) as typeof fetch;
  const t1 = Date.now();
  const ctxSlow = { ico: "31322832", profile: { ico: "31322832" } } as Ctx;
  const rs = await checkRpo(ctxSlow);
  const took = Date.now() - t1;
  assert.equal((rs.data as any).via, "orsr");
  assert.ok(took >= 9500 && took < 12500, `záloha po ~10 s (${took} ms)`);
  assert.equal(ctxSlow.profile.name, "SLOVNAFT, a.s.");
  console.log(`OK – pomalé RPO → orsr.sk po ${Math.round(took / 1000)} s (namiesto chyby po 22 s).`);

  // 3) obe zlyhajú → chyba s vysvetlením
  globalThis.fetch = (async () => new Response("x", { status: 503 })) as typeof fetch;
  const r2 = await checkRpo({ ico: "31322832", profile: { ico: "31322832" } } as Ctx);
  assert.equal(r2.status, "error");
  assert.ok(r2.summary.includes("záloha z Obchodného registra"), r2.summary);
  // 4) „Ďalšie právne skutočnosti“: konanie o zrušení spoločnosti (§ 68 ObZ) – vo výpise ORSR; RPO ho neuvádza → krížová kontrola
  const FACT = "Dňa 20.03.2024 sa začalo konanie o zrušení spoločnosti pred Mestským súdom Bratislava III, č. k. B1-48CbR/256/2022";
  const section = `<table width="100%" border="0"><tr><td width="20%" valign="top"><span class="tl">Ďalšie právne skutočnosti:&nbsp;</span></td><td width="80%"><table width="100%"><tr><td width="67%"><span class="ra">Spoločnosť bola založená zakladateľskou listinou zo dňa 1.2.2016.</span></td><td width="33%" valign="top"><span class="ra">(od: 15.02.2016)</span></td></tr><tr><td width="67%"><span class="ra">${FACT}</span></td><td width="33%" valign="top"><span class="ra">(od: 28.03.2024)</span></td></tr></table></td></tr></table>`;
  const withFacts = html.replace('<table width="100%"><tr><td><span class="tl">Dátum aktualizácie', `${section} <table width="100%"><tr><td><span class="tl">Dátum aktualizácie`);
  const parsed = parseOrsrExtract(withFacts, "https://www.orsr.sk/vypis.asp?ID=1&SID=2&P=0")!;
  assert.equal(parsed.legalFacts.length, 2);
  assert.equal(parsed.legalFacts[1].text, FACT);
  assert.equal(parsed.legalFacts[1].since, "2024-03-28");
  const withFactsBytes = new TextEncoder().encode(withFacts); // mock vracia UTF-8; dekodér výpisu to zvládne cez charset v hlavičke
  const rpoEntity = { id: 1, identifiers: [{ value: "50565516" }], fullNames: [{ value: "Firma s.r.o." }], legalForms: [{ value: { value: "Spoločnosť s ručením obmedzeným" } }], establishment: "2016-02-15", addresses: [{ street: "Hlavná", buildingNumber: "1", municipality: { value: "Bratislava" }, postalCodes: ["81101"] }], statutoryBodies: [{ personName: { formatedName: "Ján Novák" }, validFrom: "2016-02-15" }], stakeholders: [], otherLegalFacts: [] };
  globalThis.fetch = (async (input: any) => {
    const u = new URL(String(input));
    if (u.host === "api.statistics.sk") return new Response(JSON.stringify(u.pathname.includes("/entity/") ? rpoEntity : { results: [rpoEntity] }), { headers: { "content-type": "application/json" } });
    if (u.pathname.includes("hladaj_ico")) return new Response(hladaj);
    return new Response(withFactsBytes, { headers: { "content-type": "text/html; charset=utf-8" } });
  }) as typeof fetch;
  const ctxF = { ico: "50565516", profile: { ico: "50565516" } } as Ctx;
  const rf = await checkRpo(ctxF);
  assert.equal(rf.status, "critical", rf.summary);
  const crit = rf.findings.find((x) => x.severity === "critical");
  assert.ok(crit && /konanie o zrušení spoločnosti/.test(crit.text) && /výpis ORSR – v RPO chýba/.test(crit.text), JSON.stringify(rf.findings));
  assert.equal(crit!.penalty, 60);
  assert.ok((rf.data as any).dissolution === true);
  assert.ok(rf.search!.some((s) => /Ďalšie právne skutočnosti/.test(s.dataset) && s.queries[0].returned === 2 && s.queries[0].matched === 1), JSON.stringify(rf.search));
  assert.ok(!/založená zakladateľskou/.test(JSON.stringify(rf.findings)), "bežný zápis o založení nie je nález");
  // tá istá skutočnosť v zálohe z ORSR (RPO nedostupné)
  globalThis.fetch = (async (input: any) => {
    const u = new URL(String(input));
    if (u.host === "api.statistics.sk") return new Response("x", { status: 503 });
    if (u.pathname.includes("hladaj_ico")) return new Response(hladaj);
    return new Response(withFactsBytes, { headers: { "content-type": "text/html; charset=utf-8" } });
  }) as typeof fetch;
  const rb = await checkRpo({ ico: "50565516", profile: { ico: "50565516" } } as Ctx);
  assert.equal(rb.status, "critical");
  assert.ok(rb.findings.some((x) => x.severity === "critical" && /konanie o zrušení/.test(x.text)));
  console.log("OK – ďalšie právne skutočnosti: konanie o zrušení z výpisu ORSR (krížová kontrola aj záloha).");

  // 5) RPO vráti prázdny výsledok pre existujúce IČO (výpadok indexu API) → krížová kontrola v ORSR, nie „IČO sa nenašlo“
  globalThis.fetch = (async (input: any) => {
    const u = new URL(String(input));
    if (u.host === "api.statistics.sk") return new Response(JSON.stringify({ results: [] }), { headers: { "content-type": "application/json" } });
    if (u.pathname.includes("hladaj_ico")) return new Response(hladaj);
    return new Response(vypisBytes, { headers: { "content-type": "text/html" } });
  }) as typeof fetch;
  const ctxE = { ico: "31322832", profile: { ico: "31322832" }, asOf: "2026-01-10" } as Ctx;
  const re = await checkRpo(ctxE);
  assert.notEqual((re.data as any)?.notFound, true, "existujúci subjekt sa nesmie vyhlásiť za nenájdený");
  assert.equal(ctxE.profile.name, "SLOVNAFT, a.s.");
  assert.equal((re.data as any).via, "orsr");
  assert.ok(re.search!.some((s) => /API RPO/.test(s.dataset) && s.queries[0].returned === 0), "záznam: RPO vrátilo 0");
  // ani ORSR nič → nenájdené
  globalThis.fetch = (async (input: any) => {
    const u = new URL(String(input));
    if (u.host === "api.statistics.sk") return new Response(JSON.stringify({ results: [] }), { headers: { "content-type": "application/json" } });
    return new Response("<html>Nenašiel sa žiadny záznam</html>");
  }) as typeof fetch;
  const rn = await checkRpo({ ico: "00000001", profile: { ico: "00000001" } } as Ctx);
  assert.equal((rn.data as any).notFound, true);
  console.log("OK – prázdny výsledok RPO → krížová kontrola ORSR.");
  console.log("OK – testy zálohy z obchodného registra prešli.");
  process.exit(0);
}

main().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
