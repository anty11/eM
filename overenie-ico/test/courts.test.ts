/** Súdne konania (Infosud: pojednávania, rozhodnutia), spôsob konania z ORSR a prechod API RPO na novú adresu. Spustenie: npm test */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { checkCourts, courtQueryName, describeCourtItem, judgeCourtJson } from "../lib/sources/courts";
import { actingText } from "../lib/sources/orsr";
import { resetRpoHost, rpoBases, rpoJson, RPO_NEW, RPO_OLD } from "../lib/sources/rpoHost";
import type { Ctx } from "../lib/types";

async function main() {
  useMemoryKV();
  process.env.BROWSER_DISABLED = "1";

  // 1) popis záznamu a vyhodnotenie odpovede
  assert.equal(courtQueryName("SLOVNAFT, a.s."), "SLOVNAFT");
  assert.equal(courtQueryName("URBAN & PARTNERS s.r.o."), "URBAN & PARTNERS");
  assert.equal(courtQueryName("Ukážka, spol. s r. o."), "Ukážka");
  const it = describeCourtItem({ datumPojednavania: "2027-02-10T09:00:00", sud: { nazov: "Okresný súd Bratislava I" }, spisovaZnacka: "12Cb/45/2026", predmet: "o zaplatenie 12 000 €", forma: "Pojednávanie" });
  assert.equal(it.date, "2027-02-10");
  assert.match(it.text, /10\. 2\. 2027 – Okresný súd Bratislava I – sp\. zn\. 12Cb\/45\/2026 – Pojednávanie – predmet: o zaplatenie/);
  const body = JSON.stringify({ numFound: 3, pojednavanieList: [
    { datumPojednavania: "2027-02-10", spisovaZnacka: "12Cb/45/2026", ucastnici: ["URBAN & PARTNERS s.r.o.", "Iná firma a.s."] },
    { datumPojednavania: "2026-03-01", spisovaZnacka: "5C/1/2025", ucastnici: ["Urban a partneri, spol. s r. o."] },
    { datumPojednavania: "2027-01-05", spisovaZnacka: "7Cb/2/2026", ucastnici: ["Úplne iná s.r.o."] },
  ] });
  const j = judgeCourtJson(body, "47244895", "URBAN & PARTNERS s.r.o.")!;
  assert.equal(j.total, 3);
  assert.equal(j.hits.length, 1, "zhoda len pri rovnakom obchodnom mene (bez právnej formy) alebo IČO");
  assert.equal(judgeCourtJson("<html>", "1", "x"), null);
  assert.equal(judgeCourtJson(JSON.stringify({ numFound: 0, rozhodnutieList: [] }), "47244895", "URBAN & PARTNERS s.r.o.")!.hits.length, 0);

  // 2) kontrola: pojednávanie (prvý názov zdroja 404 → druhý), rozhodnutia prázdne; naučené názvy v Redise
  const urls: string[] = [];
  globalThis.fetch = (async (input: any) => {
    const u = String(input);
    urls.push(u);
    if (u.includes("/v1/pojednavanie?")) return new Response("Not Found", { status: 404 });
    if (u.includes("/v1/pojednavania?")) return new Response(body, { headers: { "content-type": "application/json" } });
    if (u.includes("/v1/rozhodnutie?")) return new Response(JSON.stringify({ numFound: 0, rozhodnutieList: [] }), { headers: { "content-type": "application/json" } });
    return new Response("?", { status: 500 });
  }) as typeof fetch;
  const ctx = { ico: "47244895", profile: { ico: "47244895", name: "URBAN & PARTNERS s.r.o." }, rpoDone: Promise.resolve() } as unknown as Ctx;
  const c = await checkCourts(ctx);
  assert.equal(c.status, "info", c.summary);
  assert.equal((c.data as any).hearings.length, 1);
  assert.equal(c.findings.reduce((s, f) => s + f.penalty, 0), 0, "účasť v konaní nemá body");
  assert.ok(c.findings.some((f) => /Vytýčené pojednávania \(1\)/.test(f.text) && f.ask), c.findings.map((f) => f.text).join(" | "));
  assert.deepEqual(await kv().get("courts:res"), { hearings: "pojednavania", decisions: "rozhodnutie" });
  assert.ok(urls.some((u) => u.includes("query=URBAN%20%26%20PARTNERS&")), "hľadá sa obchodným menom bez právnej formy");
  assert.ok(urls.some((u) => u.includes("/v1/obcianPojednavania?")), "najprv názov zdroja z aplikácie Infosud");

  // 3) zdroj nedostupný → manuálne s dôvodom
  globalThis.fetch = (async () => {
    throw new Error("proxy neodpovedala");
  }) as typeof fetch;
  const m = await checkCourts(ctx);
  assert.equal(m.status, "manual");
  assert.match(m.summary, /automatický dopyt zlyhal: .*proxy neodpovedala/);

  // 4) spôsob konania – posledný platný zápis
  assert.equal(actingText(["Za spoločnosť koná konateľ samostatne.", "(od: 01.01.2015)", "Konatelia konajú spoločne.", "(od: 02.02.2022)"]), "Konatelia konajú spoločne.");
  assert.equal(actingText(undefined), undefined);

  // 5) RPO: od 26. 12. 2026 najprv nová adresa (stará vracala zastarané údaje); pri 404 / chybe spojenia druhá
  resetRpoHost();
  assert.deepEqual(rpoBases(Date.parse("2026-12-20T12:00:00Z")), [RPO_OLD, RPO_NEW]);
  assert.deepEqual(rpoBases(Date.parse("2026-12-27T08:00:00Z")), [RPO_NEW, RPO_OLD]);
  const seen: string[] = [];
  globalThis.fetch = (async (input: any) => {
    const u = String(input);
    seen.push(new URL(u).host);
    if (u.startsWith(RPO_NEW)) throw Object.assign(new Error("getaddrinfo ENOTFOUND rpoapi.minv.sk"), { code: "ENOTFOUND" });
    return new Response(JSON.stringify({ results: [{ id: 1 }] }), { headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const r = await rpoJson<{ results: any[] }>("/search?identifier=47244895", { timeoutMs: 3000 });
  assert.equal(r.results[0].id, 1);
  assert.ok(seen.includes("api.statistics.sk"), seen.join(","));
  assert.equal(rpoBases()[0], RPO_OLD, "úspešná adresa sa zapamätá");
  resetRpoHost();

  console.log("OK – súdne konania (pojednávania, rozhodnutia), spôsob konania, prechod API RPO na rpoapi.minv.sk.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
