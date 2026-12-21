/** Samostatné AML preverenie klienta: hodnotenie rizika, preverenie PO/FO, posúdenie zhôd, záznam s odtlačkom. Spustenie: npm test */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { saveEntries } from "../lib/aml/lists";
import { evaluateRisk, type AmlAnswers } from "../lib/aml/risk";
import { getRecord, listRecords, saveRecord, screenClient } from "../lib/aml/record";
import { GOOD, installMock } from "./mock";

const base: AmlAnswers = { purpose: "vedenie účtovníctva", businessType: "standard", cash: false, country: "sk", faceToFace: true, pepDeclared: "no", kuvVerified: true };
const clean = { sanctionStrong: 0, sanctionPossible: 0, sanctionCleared: 0, sanctionConfirmed: 0, pepMatches: 0, pepConfirmed: 0 };

async function main() {
  // hodnotenie rizika
  assert.equal(evaluateRisk(base, clean).level, "low");
  assert.equal(evaluateRisk(base, clean, "2026-12-21T10:00:00Z").nextReview, "2031-12-21", "nízke riziko – do 5 rokov");
  assert.equal(evaluateRisk({ ...base, purpose: "" }, clean).level, "pending");
  assert.equal(evaluateRisk(base, { ...clean, sanctionStrong: 1 }).level, "forbidden");
  assert.equal(evaluateRisk(base, { ...clean, sanctionPossible: 1 }).level, "pending", "neposúdená možná zhoda");
  assert.equal(evaluateRisk(base, { ...clean, sanctionPossible: 1, sanctionCleared: 1 }).level, "low", "menovec");
  assert.equal(evaluateRisk(base, { ...clean, sanctionPossible: 1, sanctionConfirmed: 1 }).level, "forbidden");
  const pep = evaluateRisk({ ...base, pepDeclared: "family" }, clean);
  assert.equal(pep.level, "pending", "PEP bez pôvodu prostriedkov");
  assert.ok(pep.missing.some((m) => /pôvod/.test(m)));
  const pep2 = evaluateRisk({ ...base, pepDeclared: "family", sourceOfFunds: "mzda" }, clean, "2026-12-21T10:00:00Z");
  assert.equal(pep2.level, "high");
  assert.equal(pep2.nextReview, "2027-12-21", "vysoké riziko – každý rok");
  assert.equal(evaluateRisk({ ...base, kuvVerified: false, sourceOfFunds: "x" }, clean).level, "high");
  assert.equal(evaluateRisk({ ...base, cash: true }, clean).level, "medium");
  assert.equal(evaluateRisk({ ...base, country: "high", sourceOfFunds: "x" }, clean).level, "high");

  // preverenie a záznam (registre z mocku, zoznamy priamo v úložisku)
  useMemoryKV();
  installMock();
  const now = new Date().toISOString();
  await saveEntries("aml:list:OFAC", [{ id: "OFAC:1", type: "P", names: ["Oleg KOVALENKO"], dob: ["1964-02-12"], country: ["Russia"], program: "RUSSIA-EO14024" }]);
  await kv().set("aml:lists:meta", { at: now, lists: { OFAC: { count: 1, at: now }, EU: { count: 0, at: "" } } });
  await saveEntries("aml:pep:part:SK", [{ id: "WD:Q1", type: "P", names: ["Mária Poslankyňa"], dob: ["1980-01-01"], positions: ["poslankyňa NR SR (2023–)"], program: "poslankyňa NR SR (2023–)" }]);
  await kv().set("aml:pep:meta", { at: now, count: 1, parts: { SK: { count: 1, at: now, ms: 1 } } });

  // FO na sankčnom zozname s rovnakým dátumom narodenia → zákaz
  const s1 = await screenClient("org1", { type: "FO", name: "Oleg Kovalenko", dob: "1964-02-12" });
  assert.equal(s1.sanctions.status, "critical", s1.sanctions.summary);
  const r1 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s1.id, answers: base });
  assert.equal(r1.risk.level, "forbidden");
  // FO menovec PEP bez dátumu: upozornenie; zamestnanec potvrdí → vysoké riziko (s pôvodom prostriedkov)
  const s2 = await screenClient("org1", { type: "FO", name: "Mária Poslankyňa" });
  assert.equal(s2.pep.status, "warning", s2.pep.summary);
  const r2 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s2.id, answers: { ...base, sourceOfFunds: "mzda" }, resolutions: { "pep:0": "confirmed", "bad:1": "confirmed" as any } });
  assert.equal(r2.risk.level, "high");
  assert.deepEqual(Object.keys(r2.resolutions), ["pep:0"], "neplatné kľúče posúdenia sa zahodia");
  // PO z registra: identifikácia, osoby z RPO, KUV z RPVS
  const s3 = await screenClient("org1", { type: "PO", ico: GOOD });
  assert.match(s3.profile?.name || "", /URBAN/);
  assert.ok(s3.subjects.length >= 2, "subjekt aj osoby");
  assert.match(s3.sanctions.summary, /Nenačítané: EU/, "chýbajúci zoznam EÚ sa uvedie");
  const r3 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s3.id, answers: base });
  assert.equal(r3.summary.incomplete, true);
  assert.equal(r3.risk.level, "medium", "neúplné zoznamy = aspoň stredné riziko");
  // záznam: odtlačok, cudzia firma, zoznam
  const g = (await getRecord("org1", r3.id))!;
  assert.equal(g.intact, true);
  assert.equal(g.hash.length, 64);
  await kv().set(`aml:rec:org1:${r3.id}`, { ...g, author: "Iný" });
  assert.equal((await getRecord("org1", r3.id))!.intact, false, "zmena obsahu sa prejaví");
  assert.equal(await getRecord("org2", r3.id), null);
  await assert.rejects(saveRecord({ orgId: "org2", by: "x", author: "x", screenId: s3.id, answers: base }), /inej firme/);
  const list = await listRecords("org1");
  assert.deepEqual(list.map((x) => x.level), ["medium", "high", "forbidden"]);
  console.log("OK – AML preverenie klienta: riziko, PO/FO, posúdenie zhôd, záznam s odtlačkom.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
