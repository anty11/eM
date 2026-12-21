/** Vlastné sankčné zoznamy: parsery EÚ / OSN / OFAC / UK, denný index v Redise, vyhľadávanie a kontrola `sanctions`. Spustenie: npm test */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { buildLists, listsMeta, loadIndex, ownLists, parseCsv, parseEu, parseOfac, parseUk, parseUn, searchIndex } from "../lib/aml/lists";
import { amlSubjects, screenSubjects, checkSanctions } from "../lib/sources/aml";
import type { Ctx } from "../lib/types";

// ukážky v tvare skutočných súborov (skrátené)
const euEntity = (i: number, extra = "") => `<sanctionEntity designationDetails="" unitedNationId="" euReferenceNumber="EU.${i}.1" logicalId="${i}">
  <regulation regulationType="regulation" publicationDate="2022-03-15" programme="RUS" logicalId="9${i}"/>
  <subjectType code="person" classificationCode="P"/>
  <nameAlias firstName="Ivan" middleName="" lastName="Petrov${i}" wholeName="Ivan Petrov${i}" strong="true" regulationLanguage="en" logicalId="1${i}"/>
  <nameAlias wholeName="Иван Петров" strong="true" logicalId="2${i}"/>
  <birthdate circa="false" birthdate="1970-05-1${i % 10}" dayOfMonth="1" monthOfYear="5" year="1970" logicalId="3${i}"/>
  <citizenship countryIso2Code="RU" countryDescription="RUSSIAN FEDERATION" logicalId="4${i}"/>${extra}
</sanctionEntity>`;
const euXml = (n: number) => `<?xml version="1.0" encoding="UTF-8"?>
<export xmlns="http://eu.europa.ec/fpi/fsd/export" generationDate="2026-12-20T10:00:00">
${Array.from({ length: n }, (_, i) => euEntity(i)).join("\n")}
<sanctionEntity euReferenceNumber="EU.X.99" logicalId="99999"><subjectType code="enterprise" classificationCode="E"/><nameAlias wholeName="Joint Stock Company &quot;Alfa Steel&quot;" logicalId="5"/><regulation programme="RUS" publicationDate="2023-01-01"/></sanctionEntity>
</export>`;

const unXml = (n: number) => `<?xml version="1.0" encoding="UTF-8"?>
<CONSOLIDATED_LIST dateGenerated="2026-12-20T00:00:00">
<INDIVIDUALS>
${Array.from({ length: n }, (_, i) => `<INDIVIDUAL><DATAID>${1000 + i}</DATAID><VERSIONNUM>1</VERSIONNUM><FIRST_NAME>ABDUL</FIRST_NAME><SECOND_NAME>RAHMAN${i}</SECOND_NAME><THIRD_NAME/><UN_LIST_TYPE>Al-Qaida</UN_LIST_TYPE><REFERENCE_NUMBER>QDi.${i}</REFERENCE_NUMBER><LISTED_ON>2001-01-25</LISTED_ON><NATIONALITY><VALUE>Afghanistan</VALUE></NATIONALITY><INDIVIDUAL_ALIAS><QUALITY>Good</QUALITY><ALIAS_NAME>Abd al-Rahman${i}</ALIAS_NAME></INDIVIDUAL_ALIAS><INDIVIDUAL_DATE_OF_BIRTH><TYPE_OF_DATE>EXACT</TYPE_OF_DATE><DATE>1961-02-03</DATE></INDIVIDUAL_DATE_OF_BIRTH></INDIVIDUAL>`).join("\n")}
</INDIVIDUALS>
<ENTITIES><ENTITY><DATAID>9001</DATAID><FIRST_NAME>AL-RASHID TRUST</FIRST_NAME><UN_LIST_TYPE>Al-Qaida</UN_LIST_TYPE><REFERENCE_NUMBER>QDe.005</REFERENCE_NUMBER><LISTED_ON>2001-10-06</LISTED_ON><ENTITY_ALIAS><QUALITY>a.k.a.</QUALITY><ALIAS_NAME>Al Rasheed Trust</ALIAS_NAME></ENTITY_ALIAS></ENTITY></ENTITIES>
</CONSOLIDATED_LIST>`;

const sdn = (n: number) =>
  [
    ...Array.from({ length: n }, (_, i) => `${100 + i},"KOVALENKO${i}, Oleg","individual","RUSSIA-EO14024",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,"DOB 12 Feb 1964; nationality Russia; Gender Male."`),
    `9,"ALFA TRADE LLC","-0- ","SDGT",-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,-0- ,"Registration ID 123."`,
    `10,"SEA STAR",vessel,"IRAN",-0- ,"9XYZ","Tanker",-0- ,-0- ,"Iran",-0- ,-0- `,
    "\x1a",
  ].join("\r\n");
const alt = `9,1,"aka","ALFA TRADING COMPANY",-0- \r\n100,2,"aka","KOVALENKO0, Oleh",-0- \r\n`;

const ukCsv = (n: number) =>
  [
    "Report Date: 20-Dec-2026",
    '"Last Updated","Unique ID","OFSI Group ID","UN Reference Number","Name 6","Name 1","Name 2","Name 3","Name 4","Name 5","Name type","Regime Name","Designation Type","D.O.B","Nationality(/ies)","Date Designated"',
    ...Array.from({ length: n }, (_, i) => `"01/01/2026","RUS${i}","${i}","","SMIRNOV${i}","Pavel","","","","","Primary Name","Russia","Individual","05/06/1975","Russia","15/03/2022"`),
    '"01/01/2026","RUS0","0","","SMIRNOFF0","Pavel","","","","","Alias","Russia","Individual","","",""',
    '"01/01/2026","RUS999","999","","Beta Shipping Holding","","","","","","Primary Name","Russia","Entity","","",""',
    '"01/01/2026","SHIP1","1","","Black Pearl","","","","","","Primary Name","Russia","Ship","","",""',
  ].join("\n");

async function main() {
  useMemoryKV();
  // CSV
  assert.deepEqual(parseCsv('a,"b,c","d ""e"""\n1,2,3'), [["a", "b,c", 'd "e"'], ["1", "2", "3"]]);

  // parsery
  const eu = parseEu(euXml(3));
  assert.equal(eu.length, 4);
  assert.deepEqual(eu[0], { id: "EU:EU.0.1", type: "P", names: ["Ivan Petrov0", "Иван Петров"], dob: ["1970-05-10"], country: ["RU"], program: "RUS", listed: "2022-03-15" });
  assert.equal(eu[3].type, "E");
  assert.equal(eu[3].names[0], 'Joint Stock Company "Alfa Steel"');

  const un = parseUn(unXml(2));
  assert.equal(un.length, 3);
  assert.deepEqual(un[0].names, ["ABDUL RAHMAN0", "Abd al-Rahman0"]);
  assert.deepEqual(un[0].dob, ["1961-02-03"]);
  assert.equal(un[2].type, "E");
  assert.deepEqual(un[2].names, ["AL-RASHID TRUST", "Al Rasheed Trust"]);

  const of = parseOfac(sdn(2), alt);
  assert.equal(of.length, 3, "loď sa vynechá");
  assert.deepEqual(of[0].names, ["Oleg KOVALENKO0", "Oleh KOVALENKO0"], "PRIEZVISKO, Meno → Meno PRIEZVISKO + alias");
  assert.deepEqual(of[0].dob, ["1964-02-12"]);
  assert.deepEqual(of[0].country, ["Russia"]);
  assert.equal(of[2].type, "E");
  assert.deepEqual(of[2].names, ["ALFA TRADE LLC", "ALFA TRADING COMPANY"]);

  const uk = parseUk(ukCsv(2));
  assert.equal(uk.length, 3, "aliasy pod jedným ID, loď vynechaná");
  assert.deepEqual(uk[0].names, ["Pavel SMIRNOV0", "Pavel SMIRNOFF0"]);
  assert.deepEqual(uk[0].dob, ["1975-06-05"]);
  assert.equal(uk[2].type, "E");

  // denný index: všetky zoznamy; zlyhaný zoznam ponechá predchádzajúcu verziu
  let ukFail = false;
  globalThis.fetch = (async (input: any) => {
    const u = String(input);
    const body = u.includes("europa.eu") ? euXml(1200) : u.includes("un.org") ? unXml(400) : u.includes("SDN.CSV") ? sdn(3100) : u.includes("ALT.CSV") ? alt : u.includes("fcdo") ? (ukFail ? "" : ukCsv(600)) : null;
    if (body === null) return new Response("nie", { status: 404 });
    if (!body) return new Response("chyba", { status: 503 });
    return new Response(body, { status: 200 });
  }) as typeof fetch;
  const m1 = await buildLists();
  assert.equal(m1.lists.EU?.count, 1201);
  assert.equal(m1.lists.UN?.count, 401);
  assert.equal(m1.lists.OFAC?.count, 3101);
  assert.equal(m1.lists.UK?.count, 601);
  ukFail = true;
  const m2 = await buildLists();
  assert.equal(m2.lists.UK?.count, 601, "UK ponechaný z predchádzajúcej obnovy");
  assert.match(m2.lists.UK?.lastError || "", /HTTP 503/);
  assert.equal(m2.lists.UK?.error, undefined, "predchádzajúca verzia je k dispozícii → nie je to chyba zoznamu");
  assert.deepEqual(await listsMeta(), m2);

  // vyhľadávanie
  const idx = (await loadIndex())!;
  assert.equal(idx.entries.length, 1201 + 401 + 3101 + 601);
  const h = searchIndex(idx, { name: "Oleg Kovalenko7", kind: "P" });
  assert.equal(h[0]?.sourceId, "OFAC");
  assert.deepEqual(h[0].dob, ["1964-02-12"]);
  assert.equal(searchIndex(idx, { name: "Ján Novák", kind: "P" }).length, 0);
  assert.equal(searchIndex(idx, { name: "ALFA TRADE s.r.o.", kind: "E" })[0]?.name, "ALFA TRADE LLC");
  assert.ok(searchIndex(idx, { name: "Iwan Petrow5", kind: "P" }).some((x) => x.sourceId === "EU"), "prepis v/w");

  // kontrola: subjekt na zozname → kritické; osoba len podľa mena → manuálne posúdenie; čistý subjekt → bez zhody
  const r1 = await screenSubjects(amlSubjects({ ico: "1", name: "ALFA TRADE s.r.o.", statutory: [{ name: "Ján Novák", role: "konateľ" }] }), ownLists, "Sankčné zoznamy");
  assert.equal(r1.status, "critical");
  assert.match(r1.findings[0].text, /USA – OFAC SDN/);
  const r2 = await screenSubjects(amlSubjects({ ico: "1", name: "Gama s.r.o.", statutory: [{ name: "Pavel Smirnov3", role: "konateľ" }] }), ownLists, "Sankčné zoznamy");
  assert.equal(r2.status, "manual", r2.summary);
  const ctx: Ctx = { ico: "12345678", profile: { ico: "12345678", name: "Delta Stavby s.r.o.", statutory: [{ name: "Peter Malý", role: "konateľ" }] }, rpoDone: Promise.resolve(), rpvsDone: Promise.resolve(undefined) };
  const c = await checkSanctions(ctx);
  assert.equal(c.status, "ok", c.summary);
  assert.match(c.summary, /EU 1\s?201 zázn\./);
  assert.equal(c.search?.[0].queries.length, 2);

  // výpadok zoznamu EÚ: záloha cez dilisense (len s kľúčom; len sankčné záznamy; chyba zálohy preverenie nezastaví)
  const meta = (await listsMeta())!;
  await kv().set("aml:lists:meta", { ...meta, lists: { ...meta.lists, EU: { count: 0, at: "", error: "výpadok" } } });
  const backupCalls: string[] = [];
  const backup = (fail = false) => ({
    id: "dilisense",
    label: "dilisense",
    url: "",
    async screen(q: { name: string }) {
      backupCalls.push(q.name);
      if (fail) throw new Error("mesačný limit AML volaní vyčerpaný (90)");
      const hits = q.name === "Delta Stavby s.r.o." ? [{ name: "DELTA STAVBY LLC", aliases: [], sourceType: "SANCTION" as const, sourceId: "eu_consolidated_financial_sanctions", entityType: "ENTITY" as const }, { name: "Delta Stavby", aliases: [], sourceType: "PEP" as const, sourceId: "dilisense_pep", entityType: "ENTITY" as const }] : [];
      return { hits, total: hits.length, url: "" };
    },
  });
  const noKey = await checkSanctions(ctx, ownLists, backup());
  assert.equal(backupCalls.length, 0, "bez kľúča sa záloha nevolá");
  assert.match(noKey.summary, /Nenačítané: EU.*sanctionsmap/);
  process.env.DILISENSE_API_KEY = "test";
  const bk = await checkSanctions(ctx, ownLists, backup());
  assert.equal(backupCalls.length, 2);
  assert.equal(bk.status, "critical", bk.summary);
  assert.match(bk.findings[0].text, /EÚ – konsolidovaný zoznam/);
  assert.match(bk.summary, /nahradený overením cez dilisense \(2 mená\)/);
  const bf = await checkSanctions(ctx, ownLists, backup(true));
  assert.equal(bf.status, "ok");
  assert.match(bf.summary, /Záloha za zoznam EÚ \(dilisense\) neprebehla: .*mesačný limit/);
  process.env.AML_EU_BACKUP = "0";
  backupCalls.length = 0;
  await checkSanctions(ctx, ownLists, backup());
  assert.equal(backupCalls.length, 0, "AML_EU_BACKUP=0 zálohu vypne");
  delete process.env.AML_EU_BACKUP;
  delete process.env.DILISENSE_API_KEY;
  console.log("OK – sankčné zoznamy: parsery EÚ/OSN/OFAC/UK, denný index, vyhľadávanie, kontrola.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
