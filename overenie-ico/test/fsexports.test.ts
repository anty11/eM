/** Exporty FS (ZIP+XML): parser riadkov bez znalosti schémy, denný index platiteľov DPH, história zrušení. Spustenie: npm test */
import assert from "node:assert/strict";
import { zipSync } from "fflate";
import { useMemoryKV } from "../lib/auth/kv";
import { buildFsExports, parseXmlRows, vatHistory, KEY_NAMES, debtorFromIndex, idsFromIndex } from "../lib/sources/fsexports";
import { kv } from "../lib/auth/kv";
import { vatFromIndex } from "../lib/sources/fs";

const enc = (s: string) => new TextEncoder().encode(s);
const vatXml = (icos: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<zoznam>\n${icos.map((i) => `<zaznam><ic_dph>SK${i}00</ic_dph><nazov><![CDATA[Firma ${i} & spol.]]></nazov><ico>${i}</ico><druh_registracie>platiteľ DPH</druh_registracie><datum_registracie>2015-03-01</datum_registracie></zaznam>`).join("\n")}\n</zoznam>`;

async function main() {
  useMemoryKV();
  // parser
  const p = parseXmlRows(vatXml(["12345678", "87654321"]));
  assert.equal(p.rowTag, "zaznam");
  assert.equal(p.rows.length, 2);
  assert.equal(p.rows[0].nazov, "Firma 12345678 & spol.", "CDATA a entity");
  assert.deepEqual(p.fields.sort(), ["datum_registracie", "druh_registracie", "ic_dph", "ico", "nazov"]);
  // skutočná štruktúra FS (27. 12. 2026): dátum aktualizácie pred zoznamom, riadky <ITEM> vnorené v <DS_DPHS>
  const fsXml = `<?xml version="1.0" encoding="UTF-8"?>\r\n<ZoznamSubjektovRegistrovanychkDPH>\r\n  <DatumAktualizacieZoznamu>26122026</DatumAktualizacieZoznamu>\r\n  <DS_DPHS>\r\n    <ITEM>\r\n      <IC_DPH>SK1020000135</IC_DPH>\r\n      <ICO>36151475</ICO>\r\n      <NAZOV_DS>JUDr. Beáta Krausová</NAZOV_DS>\r\n      <DATUM_REG>01.08.1998</DATUM_REG>\r\n    </ITEM>\r\n    <ITEM>\r\n      <IC_DPH>SK1020000146</IC_DPH>\r\n      <ICO>36151476</ICO>\r\n      <NAZOV_DS>Iná</NAZOV_DS>\r\n    </ITEM>\r\n  </DS_DPHS>\r\n</ZoznamSubjektovRegistrovanychkDPH>`;
  const fp = parseXmlRows(fsXml);
  assert.equal(fp.rowTag, "ITEM", "riadok FS = ITEM, nie DatumAktualizacieZoznamu");
  assert.equal(fp.rows.length, 2);
  assert.equal(fp.rows[0].ICO, "36151475");

  // deň 1: 100 001 platiteľov; deň 2: jeden vypadne → história zrušenia s oknom dní
  const many = Array.from({ length: 100_001 }, (_, i) => String(10_000_000 + i));
  let day = "2026-10-27";
  const realDate = Date.prototype.toISOString;
  Date.prototype.toISOString = function () { return `${day}T05:10:00.000Z`; };
  let vat = many;
  globalThis.fetch = (async (input: any) => {
    const u = String(input);
    assert.ok(/ds_dphs|ds_dphz|ds_dsdd|ds_ids/.test(u), `sťahujú sa len exporty FS (${u})`);
    const xml = u.includes("ds_dsdd")
      ? `<?xml version="1.0"?><zoznam><zaznam><nazov_subjektu>Dlžník s. r. o.</nazov_subjektu><obec>Nitra</obec><suma>1 234,50</suma></zaznam><zaznam><ico>10000009</ico><nazov_subjektu>Iný dlžník a. s.</nazov_subjektu><suma>99</suma></zaznam></zoznam>`
      : u.includes("ds_ids")
      ? `<?xml version="1.0"?><zoznam><zaznam><ico>10000003</ico><ids>menej spoľahlivý</ids></zaznam><zaznam><ico>10000004</ico><ids>vysoko spoľahlivý</ids></zaznam></zoznam>`
      : u.includes("ds_dphz")
      ? `<?xml version="1.0"?><zoznam><zaznam><ic_dph>SK1000000700</ic_dph><nazov>Riziková</nazov><ico>10000007</ico><datum_zverejnenia>2026-09-01</datum_zverejnenia></zaznam></zoznam>`
      : vatXml(vat);
    return new Response(zipSync({ "export.xml": enc(xml) }), { status: 200 });
  }) as typeof fetch;
  const m1 = await buildFsExports();
  assert.equal(m1.vatCount, 100_001);
  assert.equal(m1.goneAdded, 0);
  const h1 = await vatHistory("10000005");
  assert.equal(h1.current?.icDph, "SK1000000500");
  assert.equal(h1.current?.registeredFrom, "2015-03-01");
  assert.equal(h1.gone, undefined);
  // index názvov na návrhy pri písaní
  assert.equal(m1.namesCount, 100_001, m1.namesError);
  assert.deepEqual(await kv().zrangeByLex(KEY_NAMES, "firma 1000000", 2), ["firma 10000000 spol|10000000|Firma 10000000 & spol.|", "firma 10000001 spol|10000001|Firma 10000001 & spol.|"]);

  day = "2026-10-28";
  vat = many.filter((i) => i !== "10000005");
  const m2 = await buildFsExports();
  assert.equal(m2.goneAdded, 1);
  assert.equal(m2.firstSnapshot, "2026-10-27");
  // nočné kópie zoznamu daňových dlžníkov a indexu spoľahlivosti (záloha pri ECONNRESET API OpenData)
  assert.equal(m2.debtError, undefined, m2.debtError);
  assert.equal(m2.idsError, undefined, m2.idsError);
  const realNow = Date.now;
  Date.now = () => +new Date("2026-10-28T08:00:00Z");
  assert.deepEqual((await debtorFromIndex("10000009", []))?.hit, { name: "Iný dlžník a. s.", amount: "99", by: "ico" });
  assert.equal((await debtorFromIndex("12345678", ["DLŽNÍK s.r.o."]))?.hit?.by, "name", "zápis formy a veľkosť písmen nerozhodujú (foldName)");
  assert.deepEqual((await debtorFromIndex("12345678", ["Dlžník s. r. o."]))?.hit, { name: "Dlžník s. r. o.", amount: "1 234,50", by: "name" });
  assert.equal((await debtorFromIndex("12345678", ["Čistá firma s. r. o."]))?.hit, undefined);
  assert.equal((await idsFromIndex("10000003"))?.value, "menej spoľahlivý");
  assert.equal((await idsFromIndex("10000099"))?.value, undefined);
  Date.now = () => +new Date("2026-12-05T08:00:00Z");
  assert.ok(await debtorFromIndex("10000009", []), "kópia do 45 dní sa použije (výpadky FS trvajú aj 2 týždne)");
  Date.now = () => +new Date("2026-12-20T08:00:00Z");
  assert.equal(await debtorFromIndex("10000009", []), null, "kópia staršia ako 45 dní sa nepoužije");
  Date.now = realNow;
  const h2 = await vatHistory("10000005");
  assert.equal(h2.current, undefined);
  assert.deepEqual(h2.gone, { lastSeen: "2026-10-27", firstMissing: "2026-10-28", icDph: "SK1000000500", kind: "platiteľ DPH" });
  assert.equal((await vatHistory("10000006")).gone, undefined);
  Date.prototype.toISOString = realDate;

  // záloha DPH pri výpadku API FS: denný index (len čerstvý – najviac 3 dni), vždy „Overiť manuálne“ pre zoznam s dôvodmi na zrušenie
  const ctxOf = (ico: string) => ({ ico, profile: { ico } }) as any;
  assert.equal(await vatFromIndex(ctxOf("10000006"), "test"), null, "starý index sa ako záloha nepoužije");
  const mt = await kv().get<any>("fsx:meta");
  await kv().set("fsx:meta", { ...mt, at: new Date().toISOString() });
  const b1 = (await vatFromIndex(ctxOf("10000006"), "fetch failed"))!;
  assert.equal(b1.status, "manual");
  assert.match(b1.summary, /Registrovaný platiteľ DPH SK1000000600/);
  assert.match(b1.search?.[0].rule || "", /fetch failed/);
  assert.doesNotMatch(b1.summary, /fetch failed/);
  assert.equal(b1.findings[0].severity, "positive");
  const b2 = (await vatFromIndex(ctxOf("10000005"), "x"))!;
  assert.match(b2.summary, /zanikla medzi 27\. 10\. 2026 a 28\. 10\. 2026/);
  assert.equal(b2.findings[0].severity, "warning");

  // zoznam s dôvodmi na zrušenie registrácie (ds_dphz.zip) – pri čerstvej kópii už záloha nie je „manuálne“
  assert.equal(m2.riskCount, 1, m2.riskError);
  const mr = await kv().get<any>("fsx:meta");
  await kv().set("fsx:meta", { ...mr, at: new Date().toISOString(), riskAt: new Date().toISOString() });
  const r1 = (await vatFromIndex(ctxOf("10000006"), "fetch failed"))!;
  assert.equal(r1.status, "ok");
  assert.match(r1.summary, /V zozname platiteľov s dôvodmi na zrušenie registrácie nie je/);
  const r2 = (await vatFromIndex(ctxOf("10000007"), "fetch failed"))!;
  assert.equal(r2.status, "critical");
  assert.equal(r2.findings[0].penalty, 35);
  assert.match(r2.summary, /POZOR.*od 1\. 9\. 2026/);

  // príliš malý zoznam (alebo výpadok FS) = chyba v meta, posledný úspešný index DPH ostáva a ostatné kópie sa obnovia
  vat = ["12345678"];
  const bad = await buildFsExports();
  assert.match(bad.error || "", /neočakávane málo záznamov/);
  assert.equal(bad.vatCount, 100_000, "ostáva posledný úspešný index");
  assert.ok((await vatHistory("10000001")).current, "index DPH sa neprepísal");
  assert.equal(bad.debtError, undefined, "kópia dlžníkov sa obnovila aj pri chybe DPH");
  console.log("OK – exporty FS: parser, denný index DPH, história zrušení, záloha DPH pri výpadku API (aj zoznam s dôvodmi na zrušenie).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
