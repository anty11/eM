/** Samostatné AML preverenie klienta: hodnotenie rizika, preverenie PO/FO, posúdenie zhôd, záznam s odtlačkom. Spustenie: npm test */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { saveEntries } from "../lib/aml/lists";
import { evaluateRisk, highRiskCountry, type AmlAnswers } from "../lib/aml/risk";
import { getRecord, listRecords, saveRecord, screenClient } from "../lib/aml/record";
import { sealProtocol } from "../lib/seal";
import { GOOD, installMock } from "./mock";
import { amlMedia, mediaName, mentions } from "../lib/aml/media";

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
  const pep1 = evaluateRisk({ ...base, pepDeclared: "family", sourceOfFunds: "mzda" }, clean);
  assert.ok(pep1.missing.some((m) => /súhlas štatutárneho orgánu/.test(m)), "zvýšená starostlivosť bez súhlasu štatutára = nedokončené");
  const pep2 = evaluateRisk({ ...base, pepDeclared: "family", sourceOfFunds: "mzda", approval: { name: "Eva Konateľka" } }, clean, "2026-12-21T10:00:00Z");
  assert.equal(pep2.level, "high");
  assert.equal(pep2.nextReview, "2027-12-21", "vysoké riziko – každý rok");
  assert.equal(evaluateRisk({ ...base, kuvVerified: false, sourceOfFunds: "x", approval: { name: "E" } }, clean).level, "high");
  assert.equal(evaluateRisk({ ...base, cash: true }, clean).level, "medium");
  assert.equal(evaluateRisk({ ...base, country: "high", sourceOfFunds: "x", approval: { name: "E" } }, clean).level, "high");
  // nové povinnosti dotazníka: osoba konajúca za klienta, spôsob overenia, konanie vo vlastnom mene, pôvod prostriedkov, krajina spoločníka
  const po = { ...clean, clientType: "PO" as const };
  assert.ok(evaluateRisk(base, po).missing.includes("osoba, ktorá za klienta koná"), "firma bez osoby, ktorá za ňu koná");
  assert.equal(evaluateRisk({ ...base, acting: { role: "statutory", name: "Janko Mrkvička" } }, po).level, "low");
  const px = evaluateRisk({ ...base, acting: { role: "proxy", name: "Peter Horváth" } }, po);
  assert.ok(px.missing.some((m) => /plná moc/.test(m)) && px.factors.some((f) => /splnomocnenec/.test(f.text)), "splnomocnenec bez plnej moci");
  assert.equal(evaluateRisk({ ...base, idMethod: "remote" }, clean).level, "medium", "na diaľku");
  assert.equal(evaluateRisk({ ...base, idMethod: "kep", faceToFace: false }, clean).level, "low", "KEP = fyzická prítomnosť");
  assert.ok(evaluateRisk({ ...base, idMethod: "none" }, clean).missing.some((m) => /overenie totožnosti/.test(m)));
  const ob = evaluateRisk({ ...base, ownBehalf: "no" }, clean);
  assert.ok(ob.missing.includes("v mene koho klient koná") && ob.factors.some((f) => f.level === "high"), "nekoná vo vlastnom mene");
  assert.ok(evaluateRisk({ ...base, country: "high", fundsType: "loan", approval: { name: "E" } }, clean).missing.some((m) => /zmluva o pôžičke/.test(m)), "doklad k pôvodu prostriedkov");
  assert.equal(evaluateRisk({ ...base, country: "high", fundsType: "loan", fundsEvidence: "zmluva", approval: { name: "E" } }, clean).level, "high");
  assert.equal(evaluateRisk({ ...base, relation: "occasional", value: 20000 }, clean).level, "medium", "príležitostný obchod od 15 000 €");
  assert.ok(evaluateRisk(base, { ...clean, highRiskOwners: ["Rusko"] }).factors.some((f) => /Rusko/.test(f.text) && f.level === "high"));
  assert.deepEqual(["Ruská federácia", "RU", "Slovenská republika", "Cyprus", "Iran", "Nigéria"].map((c) => highRiskCountry(c)), ["Rusko", "Rusko", null, null, "Irán", null], "zoznam EÚ od 29. 1. 2026");

  // negatívne správy v médiách: celé meno v titulku/perexe, kategórie, menovci s iným menom vylúčení
  assert.equal(mediaName("Ing. Ján Novák, PhD.", "P"), "Ján Novák");
  assert.equal(mediaName("ALFA TRADE s.r.o.", "E"), "ALFA TRADE");
  assert.ok(mentions("Polícia obvinila Jána Nováka? Ján Novák bol zadržaný", "Ján Novák", "P"));
  assert.ok(!mentions("Jana Nováková obvinená", "Ján Novák", "P"));
  const rss = (items: [string, string, string][]) => `<rss><channel>${items.map(([t, d, src]) => `<item><title>${t}</title><link>https://x.sk/${encodeURIComponent(t)}</link><pubDate>${d}</pubDate><source url="https://${src}">${src}</source><description>${t}</description></item>`).join("")}</channel></rss>`;
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (u: any) => {
    const url = String(u);
    if (url.includes("news.google.com") && url.includes("hl=sk")) return new Response(rss([["Ján Novák obvinený z podvodu a prania špinavých peňazí", "Mon, 01 Jun 2026 10:00:00 GMT", "sme.sk"], ["Ján Novák otvoril pekáreň", "Tue, 02 Jun 2026 10:00:00 GMT", "pravda.sk"], ["Jana Nováková zadržaná", "Wed, 03 Jun 2026 10:00:00 GMT", "tasr.sk"], ["Ján Novák obvinený z vraždy v roku 2001", "Mon, 01 Jan 2001 10:00:00 GMT", "old.sk"]]));
    if (url.includes("bing.com")) return new Response(rss([["Ján Novák obvinený z podvodu a prania špinavých peňazí", "Mon, 01 Jun 2026 10:00:00 GMT", "sme.sk"]]));
    return new Response(rss([]));
  }) as typeof fetch;
  const mres = await amlMedia([{ name: "Ing. Ján Novák", kind: "P" }]);
  assert.equal(mres.articles.length, 1, "len správa s celým menom, výrazom trestnej činnosti, do 10 rokov, bez duplicít");
  assert.deepEqual(mres.articles[0].categories, ["Finančná kriminalita", "Trestné konanie"]);
  assert.equal(mres.articles[0].date, "2026-06-01");
  assert.equal(mres.queries, 3);
  globalThis.fetch = realFetch;
  const med = evaluateRisk(base, { ...clean, mediaHits: 2, mediaCleared: 1 });
  assert.equal(med.level, "medium", "neposúdená správa = stredné riziko");
  assert.equal(evaluateRisk(base, { ...clean, mediaHits: 2, mediaCleared: 2 }).level, "low", "netýka sa klienta");
  assert.equal(evaluateRisk({ ...base, sourceOfFunds: "x", approval: { name: "E" } }, { ...clean, mediaHits: 1, mediaConfirmed: 1 }).level, "high", "potvrdená správa");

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
  const r2 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s2.id, answers: { ...base, sourceOfFunds: "mzda", approval: { name: "Eva Konateľka", date: "2026-12-26" } }, resolutions: { "pep:0": "confirmed", "bad:1": "confirmed" as any } });
  assert.deepEqual(r2.answers.approval, { name: "Eva Konateľka", date: "2026-12-26" });
  assert.equal(r2.risk.level, "high");
  assert.deepEqual(Object.keys(r2.resolutions), ["pep:0"], "neplatné kľúče posúdenia sa zahodia");
  // PO z registra: identifikácia, osoby z RPO, KUV z RPVS
  const s3 = await screenClient("org1", { type: "PO", ico: GOOD });
  assert.match(s3.profile?.name || "", /URBAN/);
  assert.ok(s3.subjects.length >= 2, "subjekt aj osoby");
  assert.equal(s3.ownership?.direct[0]?.share, 100, "podiel z vkladu a základného imania");
  assert.deepEqual(s3.ownership?.kuvProposal.map((k) => [k.share, k.basis]), [[100, "podiel 25 % a viac"]]);
  assert.match(s3.sanctions.summary, /Nenačítané: EU/, "chýbajúci zoznam EÚ sa uvedie");
  const r3 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s3.id, answers: { ...base, acting: { role: "statutory", name: "Janko Mrkvička", authority: "výpis z OR" }, idMethod: "kep", fundsType: "business", approval: { name: "x" } } as any });
  assert.equal(r3.answers.acting?.name, "Janko Mrkvička");
  assert.equal(r3.answers.faceToFace, true, "KEP = fyzická prítomnosť");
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
  // spoločný protokol: pripojená pečať preverenia partnera tej istej firmy a toho istého IČO
  const sealBase = { scanId: `SK-${GOOD}-20261226101010`, ico: GOOD, scannedAt: "2026-12-26T10:10:10.000Z", profile: { name: "URBAN & PARTNERS s.r.o." }, checks: [{ id: "rpo", status: "ok" }], verdict: { level: "caution", score: 84 }, company: "URBAN & PARTNERS s.r.o.", verdictLevel: "caution", score: 84, by: "Eva", note: "", author: "Eva", orgId: "org1" };
  const ps = await sealProtocol(sealBase as any);
  const s4 = await screenClient("org1", { type: "PO", ico: GOOD });
  const r4 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s4.id, answers: base, partner: { scanId: ps.scanId, seq: ps.seq } });
  assert.deepEqual([r4.partner?.scanId, r4.partner?.seq, r4.partner?.score, r4.partner?.verdict, r4.partner?.hash], [ps.scanId, 1, 84, "caution", ps.hash]);
  assert.equal((await getRecord("org1", r4.id))!.intact, true);
  assert.equal((await listRecords("org1"))[0].partner?.score, 84, "v zozname záznamov je značka spoločného protokolu");
  const g4 = (await getRecord("org1", r4.id))!;
  await kv().set(`aml:rec:org1:${r4.id}`, { ...g4, partner: { ...g4.partner!, score: 99 } });
  assert.equal((await getRecord("org1", r4.id))!.intact, false, "pečať partnera je súčasťou odtlačku záznamu");
  const other = await sealProtocol({ ...sealBase, scanId: "SK-12345678-20261226101010", ico: "12345678" } as any);
  await assert.rejects(saveRecord({ orgId: "org1", by: "x", author: "x", screenId: s4.id, answers: base, partner: { scanId: other.scanId, seq: other.seq } }), /inému IČO/);
  await assert.rejects(saveRecord({ orgId: "org1", by: "x", author: "x", screenId: s4.id, answers: base, partner: { scanId: ps.scanId, seq: 7 } }), /nenašiel/);
  const foreign = await sealProtocol({ ...sealBase, scanId: `SK-${GOOD}-20261226111111`, orgId: "org2" } as any);
  await assert.rejects(saveRecord({ orgId: "org1", by: "x", author: "x", screenId: s4.id, answers: base, partner: { scanId: foreign.scanId, seq: foreign.seq } }), /nenašiel/, "pečať inej firmy sa pripojiť nedá");
  console.log("OK – AML preverenie klienta: riziko, PO/FO, posúdenie zhôd, záznam s odtlačkom, spoločný protokol s pečaťou partnera.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
