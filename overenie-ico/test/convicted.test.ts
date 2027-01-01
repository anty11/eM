/**
 * Odsúdené právnické osoby (kópia zoznamu GP SR, `lib/sources/convicted.ts`) a ÚVO mimo počtu zdrojov (`uvoReference`).
 * Spustenie: npm test
 */
import assert from "node:assert/strict";
import { REGISTERS, SOURCE_COUNT } from "../app/components/site/content";
import { checkConvicted, convictionFindings, MAX_AGE_DAYS } from "../lib/sources/convicted";
import { buildConvictedCopy, convictedState, parseConvictedCsv } from "../lib/sources/convictedcopy";
import { MANUAL, uvoReference } from "../lib/sources/manual";
import { AUTO_MANUAL_IDS } from "../lib/scan";
import { retroLines } from "../lib/retro";
import { computeVerdict } from "../lib/scoring";
import type { Ctx } from "../lib/types";

const ctx = (ico: string) => ({ ico, profile: { ico }, rpoDone: Promise.resolve(), dicReady: Promise.resolve(), resolveDic: () => undefined }) as unknown as Ctx;
const HEAD = "Názov právnickej osoby;Sídlo;IČO;Počet záznamov v zozname;Počet záznamov v detaile;Odsúdenia;Detail URL";
const row = (i: number, final = "20.3.2026") => `"Skúšobná ""${i}"" s.r.o.";Ulica 1;${10000000 + i};1;1;1. Okresný súd Nitra; Rozsudok 1.3.2026`.replace(/;1\. Okresný.*$/, `;"1. Okresný súd Nitra; Rozsudok 1.3.2026; spisová značka 1T/${i}/2026; právoplatnosť ${final}; trestný čin: Prečin podľa § 277 odsek 1, skutok spáchaný; trest: Peňažný trest: 1500 EUR;";https://x.sk/?_zid=${i}`);
const csv = (n: number, extra: string[] = []) => "\uFEFF" + [HEAD, ...Array.from({ length: n }, (_, i) => row(i)), ...extra].join("\r\n");

async function main() {
  // kým sa nestiahne prvý zoznam, platí súbor v aplikácii
  const meta = await convictedState();
  assert.equal(meta.origin, "bundled");
  const NOW = +new Date(meta.at) + 3600_000;
  assert.ok(meta.count >= 300 && /^\d{4}-\d{2}-\d{2}$/.test(meta.lastFinal));

  // nie je v zozname: vždy s dátumom, nikdy „bez odsúdenia“
  const clean = await checkConvicted(ctx("47244895"), NOW);
  assert.equal(clean.status, "ok");
  assert.match(clean.summary, /^V zozname s odsúdeniami do .*20\d\d sa nenašla\.$/);
  assert.doesNotMatch(clean.summary + clean.note, /bez odsúdenia|neodsúden/i);
  assert.match(clean.note!, /kópii.*Novšie a zahladené odsúdenia/);
  assert.equal(clean.findings.length, 0);

  // IČO v zozname s nulami navyše (052566251 → 52566251) a kratšie IČO
  const kokorda = await checkConvicted(ctx("52566251"), NOW);
  assert.equal(kokorda.status, "warning");
  assert.match(kokorda.verifyUrl!, /_zid=\d+$/);
  // trest zrušenia právnickej osoby = kritické
  const dissolved = await checkConvicted(ctx("697621"), NOW);
  assert.equal(dissolved.status, "critical");
  assert.equal(computeVerdict([dissolved]).level, "not_recommended");

  // viac odsúdení: boduje sa len najzávažnejšie; daňový trestný čin za posledných 5 rokov = kritické
  const two = await checkConvicted(ctx("51004828"), NOW);
  assert.equal((two.data as any).convictions.length, 2);
  assert.equal(two.findings.reduce((s, f) => s + f.penalty, 0), 35);
  assert.match(two.findings[0].text, /^Právoplatné odsúdenie za trestný čin v oblasti daní a poistného za posledných 5 rokov – neodvedenie dane a poistného/);
  assert.match(two.findings[1].text, /^Ďalšie odsúdenie: neoprávnené nakladanie s odpadmi/);
  const v = computeVerdict([two]);
  assert.equal(v.level, "not_recommended");
  assert.equal(v.score, 65);
  // hranica 5 rokov, netrestné dane, dátum rozhodnutia namiesto chýbajúcej právoplatnosti, prednosť zrušenia
  const at = Date.UTC(2027, 0, 1, 12);
  const c = (sections: string[], final: string | null, penalties = ["penazny"], date: string | null = null) => ({ court: "Okresný súd X", date, ref: null, final, sections, penalties });
  const sev = (...items: ReturnType<typeof c>[]) => { const f = convictionFindings(items, at); return [f[0].severity, f[0].penalty, f[0].cap]; };
  assert.deepEqual(sev(c(["277"], "2022-01-01")), ["critical", 35, undefined]);
  assert.deepEqual(sev(c(["277"], "2021-12-31")), ["warning", 25, "caution"]);
  assert.deepEqual(sev(c(["221"], "2026-05-01")), ["warning", 25, "caution"]);
  assert.deepEqual(sev(c(["277a"], null, ["penazny"], "2026-01-20")), ["critical", 35, undefined]);
  assert.deepEqual(sev(c(["276"], null)), ["warning", 25, "caution"]);
  assert.deepEqual(sev(c(["277"], "2026-05-01"), c(["221"], "2020-05-01", ["zrusenie"])), ["critical", 40, undefined]);
  assert.match(convictionFindings([c(["221"], "2026-05-01"), c(["277"], "2020-02-02")], at)[0].text, /^Právoplatné odsúdenia právnickej osoby \(2\) – podvod/);

  // chýbajúci dátum právoplatnosti sa prizná
  assert.match(convictionFindings([{ court: "Okresný súd X", date: null, ref: null, final: null, sections: ["999"], penalties: [] }])[0].text, /§\u00a0999 Trestného zákona; Okresný súd X, dátum právoplatnosti zoznam neuvádza$/);

  // spätné preverenie: rozlíši odsúdenie pred a po rozhodnom dátume
  const line = (asOf: string) => retroLines(asOf, { ico: "51004828" } as any, [two]).find((l) => l.source === "Odsúdené právnické osoby")!;
  assert.equal(line("2022-01-01").tone, "bad");
  assert.equal(line("2020-01-01").tone, "neutral");

  // stará kópia sa nepoužije
  const old = await checkConvicted(ctx("52566251"), NOW + (MAX_AGE_DAYS + 2) * 86400_000);
  assert.equal(old.status, "manual");
  assert.equal(old.findings.length, 0);

  // CSV: úvodzovky, IČO s nulami navyše, dve odsúdenia, preklep v roku, neznáma hlavička
  {
    const two2 = `Dve s.r.o.;U;000697621;2;2;"""1. Mestký súd Košice; Rozsudok 1.1.2020; spisová značka 1T/1/2020; právoplatnosť 2.1.2020; trestný čin: Prečin podľa § 221 odsek 1; trest: Peňažný trest: 1500 EUR;""; ""2. Okresný súd Zvolen; Rozsudok 3.1.2021; spisová značka 2T/1/2021; právoplatnosť 4.1.2021; trestný čin: Zločin podľa § 276 odsek 1; trest: Zrušenie právnickej osoby;""";https://x.sk/?_zid=7`;
    const p = parseConvictedCsv(csv(3, [two2, row(50, "1.1.2062")]), "2026-12-31");
    assert.equal(p.firms["10000000"].name, 'Skúšobná "0" s.r.o.');
    assert.deepEqual(p.firms["00697621"].items.map((i) => [i.court, i.final, i.sections[0], i.penalties[0]]), [["Mestský súd Košice", "2020-01-02", "221", "penazny"], ["Okresný súd Zvolen", "2021-01-04", "276", "zrusenie"]]);
    assert.equal(p.lastFinal, "2026-03-20", "dátum v budúcnosti sa nepoužije");
    assert.throws(() => parseConvictedCsv("<html>Údržba</html>"), /chýba stĺpec/);
  }

  // denné sťahovanie: neúplný alebo chybný súbor nikdy neprepíše dobrý zoznam
  {
    const real = globalThis.fetch;
    const serve = (body: string, status = 200) => { globalThis.fetch = (async () => new Response(body, { status, headers: { "last-modified": "Mon, 28 Dec 2026 10:00:00 GMT" } })) as typeof fetch; };
    serve(csv(40));
    assert.match((await buildConvictedCopy()).error!, /len 40 firiem/);
    assert.equal((await convictedState()).origin, "bundled");
    serve(csv(420));
    const ok = await buildConvictedCopy();
    assert.equal(ok.error, undefined);
    assert.equal(ok.count, 420);
    assert.equal(ok.modified, "2026-12-28T10:00:00.000Z");
    const hit = await checkConvicted(ctx("10000007"));
    assert.equal(hit.status, "critical");
    assert.match(hit.note!.replace(/\u00a0/g, " "), /súbor zverejnený 28\. 12\. 2026, stiahnutý \d/);
    assert.match((await checkConvicted(ctx("51004828"))).summary, /do 20\.\u00a03\.\u00a02026 sa nenašla/, "platí už stiahnutý zoznam");
    serve("chyba", 503);
    const bad = await buildConvictedCopy();
    assert.match(bad.error!, /HTTP 503/);
    assert.equal(bad.count, 420, "posledný dobrý zoznam ostal");
    assert.equal((await checkConvicted(ctx("10000007"))).status, "critical");
    globalThis.fetch = real;
  }

  // ÚVO: len odkaz – mimo počtu, mimo automatických registrov, bez vplyvu na skóre a predbežnosť
  assert.ok(!MANUAL.some((m) => m.id === "uvo") && !AUTO_MANUAL_IDS.includes("uvo"));
  const uvo = uvoReference(ctx("47244895"));
  assert.equal(uvo.offCount, true);
  assert.match(uvo.verifyUrl!, /globalSearch=47244895&searchType=OSZ$/);
  assert.deepEqual(computeVerdict([clean, uvo]), computeVerdict([clean]));

  // web: počet zdrojov ostáva 21, ÚVO v ňom nie je
  assert.equal(SOURCE_COUNT, 21);
  assert.ok(REGISTERS.some((r) => /odsúden/i.test(r.name)) && !REGISTERS.some((r) => /obstaráv/i.test(r.name)));
  console.log(`OK – odsúdené právnické osoby (${meta.count} firiem do ${meta.lastFinal}) a ÚVO mimo počtu.`);
}
main().catch((e) => { console.error(e); process.exit(1); });
