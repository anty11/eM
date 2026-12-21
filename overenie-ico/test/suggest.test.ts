/** Návrhy firiem pri písaní IČO alebo názvu (RPO search identifier / fullName, rozpísané posledné slovo, poradie). Spustenie: npm test */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { KEY_NAMES, nameMember } from "../lib/sources/fsexports";
import { rankSuggestions, suggestCompanies } from "../lib/suggest";
import { BAD, GOOD, calls, installMock } from "./mock";

async function main() {
  useMemoryKV();
  installMock();
  // IČO: presná zhoda, krátke číslo bez dopytu
  const a = await suggestCompanies(GOOD);
  assert.equal(a.items[0]?.ico, GOOD);
  assert.match(a.items[0].name, /URBAN & PARTNERS/);
  assert.ok(a.items[0].address, "adresa sídla");
  const n0 = calls.length;
  assert.deepEqual((await suggestCompanies("4724")).items, []);
  assert.equal(calls.length, n0, "neúplné IČO sa nehľadá");
  // názov: celé slová, bez diakritiky
  const b = await suggestCompanies("urban partners");
  assert.equal(b.items[0]?.ico, GOOD);
  // rozpísané posledné slovo: hľadá sa bez neho a filtruje podľa začiatku slova
  const c = await suggestCompanies("urban partn");
  assert.equal(c.items[0]?.ico, GOOD);
  assert.ok(calls.some((u) => u.includes("fullName=urban") && !u.includes("partn")), "druhý dopyt bez rozpísaného slova");
  // nič
  const d = await suggestCompanies("xyzabc neexistuje");
  assert.equal(d.items.length, 0);
  assert.match(d.note || "", /nič sa nenašlo/);
  assert.match((await suggestCompanies("a")).note || "", /aspoň 2 znaky/);
  // index názvov (z exportu DPH): návrhy podľa začiatku názvu od 2 znakov, bez dopytu do registra
  await kv().zaddLex(KEY_NAMES, [nameMember("FRANZ TRADE s.r.o.", "11111111", "Brno"), nameMember("Frapa, spol. s r.o.", "22222222", "Košice"), nameMember("Fragment a.s.", "33333333", "Žilina"), nameMember("Alfa s.r.o.", "44444444", "Nitra")]);
  const n2 = calls.length;
  const f = await suggestCompanies("fra");
  assert.deepEqual(f.items.map((x) => x.ico), ["33333333", "11111111", "22222222"]);
  assert.equal(f.items[1].town, "Brno");
  assert.equal(calls.length, n2, "3 návrhy z indexu – register sa nevolá");
  assert.deepEqual((await suggestCompanies("Fráň")).items.map((x) => x.ico), ["11111111"], "bez diakritiky");
  // pamäť: opakovaný dopyt bez volania registra
  const n1 = calls.length;
  await suggestCompanies("urban partners");
  assert.equal(calls.length, n1);
  // poradie: existujúce pred zaniknutými, začiatok mena, kratšie
  const r = rankSuggestions(
    [
      { ico: "1", name: "Alfa Stav zaniknutá s.r.o.", terminated: "2020-01-01" },
      { ico: "2", name: "Nová Alfa s.r.o." },
      { ico: "3", name: "Alfa s.r.o." },
      { ico: "3", name: "Alfa s.r.o." },
    ],
    "alfa",
  );
  assert.deepEqual(r.map((x) => x.ico), ["3", "2", "1"]);
  void BAD;
  console.log("OK – návrhy firiem: IČO, názov, rozpísané slovo, poradie, pamäť.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
