/** Vlastný zoznam PEP z Wikidata: dopyty SPARQL, spracovanie výsledkov, denná obnova, kontrola `pep`. Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { buildPep, loadPepIndex, parsePep, pepMeta, pepQueries } from "../lib/aml/pep";
import { searchIndex } from "../lib/aml/lists";
import { checkPep } from "../lib/sources/aml";
import { computeVerdict } from "../lib/scoring";
import type { Ctx } from "../lib/types";

const v = (value: string) => ({ value });
const row = (q: string, sk: string, en: string, pos: string, start: string, end?: string, dob?: string) => ({
  p: v(`http://www.wikidata.org/entity/${q}`),
  ...(sk ? { sk: v(sk) } : {}),
  ...(en ? { en: v(en) } : {}),
  posLabel: v(pos),
  start: v(`${start}-01-01T00:00:00Z`),
  ...(end ? { end: v(`${end}-01-01T00:00:00Z`) } : {}),
  ...(dob ? { dob: v(`${dob}T00:00:00Z`) } : {}),
});

async function main() {
  useMemoryKV();
  // dopyty: SK aj miestne funkcie, susedné krajiny, hranica 13 mesiacov po skončení funkcie
  const qs = pepQueries();
  assert.ok(["SK", "SK-DIPLO", "CZ", "HU", "PL", "AT", "UA", "EU", "HEADS"].every((k) => qs[k]));
  assert.match(qs.SK.sparql, /wd:Q214/);
  assert.match(qs["SK-LOCAL"].sparql, /\?j wdt:P17 wd:Q214/, "obce a kraje na Slovensku");
  const lim = qs.SK.sparql.match(/\?end >= "(\d{4}-\d{2}-\d{2})/)![1];
  const days = (Date.now() - +new Date(lim)) / 864e5;
  assert.ok(days > 390 && days < 400, "funkcia skončená pred viac ako 13 mesiacmi sa nepočíta");

  // spracovanie: jedna osoba = jeden záznam so všetkými funkciami a menami
  const m = parsePep(
    [
      row("Q100", "Ján Poslanec", "Jan Poslanec", "poslanec Národnej rady Slovenskej republiky", "2023", undefined, "1975-03-02"),
      row("Q100", "Ján Poslanec", "Jan Poslanec", "minister financií Slovenskej republiky", "2024"),
      row("Q101", "", "Q101", "starosta", "2022"),
      row("Q102", "", "Anna Primátorka", "primátor mesta Žilina", "2022"),
    ],
    "SK",
  );
  assert.equal(m.size, 2, "bez mena (len Q-kód) sa vynechá");
  const jan = m.get("Q100")!;
  assert.deepEqual(jan.names, ["Ján Poslanec", "Jan Poslanec"]);
  assert.deepEqual(jan.dob, ["1975-03-02"]);
  assert.deepEqual(jan.positions, ["poslanec Národnej rady Slovenskej republiky (2023–)", "minister financií Slovenskej republiky (2024–)"]);

  // obnova po častiach: zlyhaná časť ponechá svoju predchádzajúcu verziu, čerstvé časti sa neopakujú, rozpočet času
  const many = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => row(`Q${prefix}${i}`, "", `Person${prefix}${i} Surname${i}`, "member of parliament", "2021"));
  let skFail = false;
  let qleverDown = true;
  let calls = 0;
  let qlever = 0;
  globalThis.fetch = (async (input: any, init: any) => {
    calls++;
    const u = new URL(String(input));
    if (u.host === "qlever.cs.uni-freiburg.de") {
      qlever++;
      calls--; // počítajú sa len dopyty na WDQS (záloha)
      assert.match(u.searchParams.get("query") || "", /^PREFIX wd:/, "QLever potrebuje predpony");
      if (qleverDown) return new Response("down", { status: 503 });
    } else assert.equal(u.host, "query.wikidata.org");
    assert.match(new Headers(init?.headers).get("user-agent") || "", /Obozretne/, "Wikidata vyžaduje vlastný User-Agent");
    const q = u.searchParams.get("query") || "";
    if (q.includes("?j wdt:P17 wd:Q214") || q.includes("wd:Q121998")) return Response.json({ results: { bindings: [] } });
    if (q.includes("wd:Q214")) {
      if (skFail) return new Response("timeout", { status: 500 });
      return Response.json({ results: { bindings: [row("Q100", "Ján Poslanec", "Jan Poslanec", "poslanec Národnej rady Slovenskej republiky", "2023", undefined, "1975-03-02"), row("Q102", "", "Anna Primátorka", "primátor mesta Žilina", "2022"), ...many("9", 150)] } });
    }
    if (q.includes("wd:Q213")) return Response.json({ results: { bindings: [row("Q200", "", "Petr Novotný", "poslanec Poslanecké sněmovny", "2021")] } });
    return Response.json({ results: { bindings: [] } });
  }) as typeof fetch;
  const m1 = await buildPep();
  assert.equal(m1.count, 153);
  assert.equal(m1.parts.SK.count, 152);
  assert.equal(m1.parts.CZ.count, 1);
  assert.ok(Object.values(m1.parts).every((p) => p.at && !p.error));
  const c1 = calls;
  await buildPep();
  assert.equal(calls, c1, "čerstvé časti (< 20 h) sa neopakujú");
  skFail = true;
  const m3 = await buildPep(["SK"]);
  assert.match(m3.parts.SK.error || "", /HTTP 500/);
  assert.equal(calls, c1 + 2, "pri 5xx jedno opakovanie");
  assert.equal(m3.parts.SK.count, 152, "zlyhaná časť ponechá predchádzajúcu verziu");
  assert.equal((await pepMeta())!.count, 153);
  skFail = false;
  const c2 = calls;
  await buildPep(undefined, 50000);
  assert.equal(calls, c2, "bez rozpočtu času sa ďalšia časť nezačne");
  await buildPep();
  assert.equal(calls, c2 + 1, "ďalšie spustenie doplní len zlyhanú časť SK");
  assert.equal((await pepMeta())!.parts.SK.error, undefined);

  // vyhľadávanie
  const idx = (await loadPepIndex())!;
  assert.equal(searchIndex(idx, { name: "Ing. Ján Poslanec", kind: "P" })[0]?.sourceType, "PEP");
  assert.equal(searchIndex(idx, { name: "Ján Kováč", kind: "P" }).length, 0);

  // kontrola: zhoda = upozornenie bez bodov s funkciou; firma sa neporovnáva; bez osôb = informácia
  const ctx = (statutory: { name: string; role: string }[]): Ctx => ({ ico: "1", profile: { ico: "1", name: "Ján Poslanec s.r.o.", statutory }, rpoDone: Promise.resolve(), rpvsDone: Promise.resolve(undefined) });
  const hit = await checkPep(ctx([{ name: "Ján Poslanec", role: "konateľ" }, { name: "Mária Malá", role: "konateľ" }]));
  assert.equal(hit.status, "warning", hit.summary);
  assert.equal(hit.findings[0].penalty, 0);
  assert.match(hit.summary, /Ján Poslanec \(konateľ\) ↔ Ján Poslanec – poslanec Národnej rady/);
  assert.equal(hit.search?.[0].queries.length, 2, "len osoby, nie obchodné meno");
  assert.equal(computeVerdict([hit]).score, 100);
  const clean = await checkPep(ctx([{ name: "Mária Malá", role: "konateľ" }]));
  assert.equal(clean.status, "ok");
  assert.match(clean.summary, /Bez zhody so zoznamom PEP.*153 osôb/);
  assert.equal((await checkPep(ctx([]))).status, "info");
  // QLever dostupný: odpovedá on, WDQS sa nevolá
  qleverDown = false;
  const c3 = calls, q3 = qlever;
  await buildPep(["CZ"]);
  assert.equal(qlever, q3 + 1);
  assert.equal(calls, c3, "pri dostupnom QLever sa WDQS nevolá");
  console.log("OK – PEP: dopyty Wikidata, spracovanie, obnova, vyhľadávanie, kontrola.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
