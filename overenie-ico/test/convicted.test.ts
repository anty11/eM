/**
 * Odsúdené právnické osoby (kópia zoznamu GP SR, `lib/sources/convicted.ts`) a ÚVO mimo počtu zdrojov (`uvoReference`).
 * Spustenie: npm test
 */
import assert from "node:assert/strict";
import { REGISTERS, SOURCE_COUNT } from "../app/components/site/content";
import { checkConvicted, convictedMeta, convictionFindings, MAX_AGE_DAYS } from "../lib/sources/convicted";
import { MANUAL, uvoReference } from "../lib/sources/manual";
import { AUTO_MANUAL_IDS } from "../lib/scan";
import { retroLines } from "../lib/retro";
import { computeVerdict } from "../lib/scoring";
import type { Ctx } from "../lib/types";

const ctx = (ico: string) => ({ ico, profile: { ico }, rpoDone: Promise.resolve(), dicReady: Promise.resolve(), resolveDic: () => undefined }) as unknown as Ctx;
const meta = convictedMeta();
const NOW = +new Date(`${meta.received}T12:00:00Z`);

async function main() {
  assert.ok(meta.count >= 300 && /^\d{4}-\d{2}-\d{2}$/.test(meta.lastFinal) && meta.lastFinal <= meta.received);

  // nie je v zozname: vždy s dátumom, nikdy „bez odsúdenia“
  const clean = await checkConvicted(ctx("47244895"), NOW);
  assert.equal(clean.status, "ok");
  assert.match(clean.summary, /^V zozname s odsúdeniami do .*20\d\d sa nenašla\.$/);
  assert.doesNotMatch(clean.summary + clean.note, /bez odsúdenia|neodsúden/i);
  assert.match(clean.note!, /kópii.*Novšie odsúdenia/);
  assert.equal(clean.findings.length, 0);

  // IČO v zozname s nulami navyše (052566251 → 52566251) a kratšie IČO
  const kokorda = await checkConvicted(ctx("52566251"), NOW);
  assert.equal(kokorda.status, "warning");
  assert.match(kokorda.verifyUrl!, /_zid=\d+$/);
  // trest zrušenia právnickej osoby = kritické
  const dissolved = await checkConvicted(ctx("697621"), NOW);
  assert.equal(dissolved.status, "critical");
  assert.equal(computeVerdict([dissolved]).level, "not_recommended");

  // viac odsúdení: jedna zrážka, ďalšie len ako informácia; strop „S výhradou“
  const two = await checkConvicted(ctx("51004828"), NOW);
  assert.equal((two.data as any).convictions.length, 2);
  assert.equal(two.findings.reduce((s, f) => s + f.penalty, 0), 25);
  assert.match(two.findings[0].text, /^Právoplatné odsúdenia právnickej osoby \(2\) – neodvedenie dane a poistného/);
  const v = computeVerdict([two]);
  assert.equal(v.level, "caution");
  assert.equal(v.score, 75);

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
