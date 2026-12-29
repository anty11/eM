/** Samostatné AML preverenie klienta: hodnotenie rizika, preverenie PO/FO, posúdenie zhôd, záznam s odtlačkom. Spustenie: npm test */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { saveEntries } from "../lib/aml/lists";
import { evaluateRisk, highRiskCountry, type AmlAnswers } from "../lib/aml/risk";
import { getRecord, listRecords, saveRecord, screenClient } from "../lib/aml/record";
import { sealProtocol } from "../lib/seal";
import { missingDocs, requiredDocs } from "../lib/aml/docs";
import { approveRecord, endRecord, refreshDocsMissing, scopeKind, verifyAmlPublic } from "../lib/aml/record";
import { createDeclaration, listDeclarations, publicDeclaration, submitDeclaration } from "../lib/aml/declaration";
import { addExtra, CHUNK_BYTES, filesEnabled, readFile, setFileStore, uploadChunk, uploadFile } from "../lib/aml/files";
import { GOOD, installMock } from "./mock";
import { amlMedia, mediaName, mentions } from "../lib/aml/media";
import { parseBirthNumber } from "../lib/aml/rc";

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
  assert.equal(evaluateRisk({ ...base, acting: { role: "statutory", name: "Janko Mrkvička", birthNumber: "780101/1009" } }, po).level, "low");
  assert.deepEqual(parseBirthNumber("855215/1003"), { valid: true, normalized: "855215/1003", dob: "1985-02-15" }, "žena (+50 v mesiaci)");
  assert.equal(parseBirthNumber("530101123").dob, "1953-01-01", "deväťmiestne do 1953");
  assert.equal(parseBirthNumber("8552151235").valid, false, "kontrolný súčet");
  assert.equal(parseBirthNumber("630101123").valid, false, "deväťmiestne po 1953");
  // rodné číslo (§ 7 ods. 1 písm. a): bez neho záznam nedokončený, „nepridelené“ stačí
  assert.ok(evaluateRisk({ ...base, acting: { role: "statutory", name: "Janko Mrkvička" } }, po).missing.some((m) => /rodné číslo osoby/.test(m)));
  assert.equal(evaluateRisk({ ...base, acting: { role: "statutory", name: "Janko Mrkvička", noBirthNumber: true } }, po).level, "low");
  assert.ok(evaluateRisk({ ...base, acting: { role: "client" } }, clean).missing.some((m) => /rodné číslo klienta/.test(m)));
  assert.ok(evaluateRisk({ ...base, entrepreneur: { on: true, ico: "123" } }, clean).missing.some((m) => /miesto podnikania/.test(m)), "podnikateľ bez miesta podnikania");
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
  const r3 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s3.id, answers: { ...base, acting: { role: "statutory", name: "Janko Mrkvička", authority: "výpis z OR", birthNumber: "7801011009", idValidUntil: "2030-01-01" }, idMethod: "kep", fundsType: "business", approval: { name: "x" } } as any });
  assert.equal(r3.answers.acting?.name, "Janko Mrkvička");
  assert.equal(r3.answers.acting?.birthNumber, "780101/1009", "rodné číslo v jednotnom tvare");
  assert.equal(r3.answers.acting?.idValidUntil, "2030-01-01", "platnosť dokladu sa uloží");
  assert.equal(r3.answers.faceToFace, true, "KEP = fyzická prítomnosť");
  assert.equal(r3.summary.incomplete, true);
  assert.equal(r3.risk.level, "medium", "neúplné zoznamy = aspoň stredné riziko");
  // záznam: odtlačok, cudzia firma, zoznam
  const g = (await getRecord("org1", r3.id))!;
  assert.equal(g.intact, true);
  assert.equal(g.hash.length, 64);
  // verejné overenie: kód z tlače, bez výsledkov a rizika; zlý kód = nič
  assert.match(g.verifyCode || "", /^[A-Z2-9]{10}$/);
  const pv = (await verifyAmlPublic(r3.id, g.verifyCode!.toLowerCase()))!;
  assert.equal(pv.intact, true);
  assert.equal(pv.hash, g.hash);
  assert.ok(!("risk" in pv) && !("summary" in pv) && !("answers" in pv), "verejne bez výsledkov a rizika");
  assert.equal(await verifyAmlPublic(r3.id, "AAAAAAAAAA"), null);
  assert.equal((await getRecord("org1", r3.id))!.verifyCode, g.verifyCode, "kód sa nemení");
  const { intact: _i, ended: _e, approvalSigned: _a, extras: _x, verifyCode: _v, ...stored } = g;
  void _i; void _e; void _a; void _x; void _v;
  await kv().set(`aml:rec:org1:${r3.id}`, { ...stored, author: "Iný" });
  assert.equal((await getRecord("org1", r3.id))!.intact, false, "zmena obsahu sa prejaví");
  assert.equal((await verifyAmlPublic(r3.id, g.verifyCode!))!.intact, false, "verejné overenie odhalí zmenu obsahu");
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
  // doklady do spisu podľa odpovedí
  const keys = (x: any) => requiredDocs(x).map((dd) => dd.key);
  assert.deepEqual(keys({ clientType: "FO", answers: { ...base, idMethod: "physical" } }), ["id_copy", "pep_declaration"]);
  assert.deepEqual(keys({ clientType: "PO", answers: { ...base, idMethod: "kep", acting: { role: "proxy", name: "P" }, fundsType: "loan", pepDeclared: "pep" }, resolutions: { "sanctions:0": "cleared" } }),
    ["registry", "kep_doc", "power_of_attorney", "kuv_declaration", "pep_declaration", "funds_evidence", "approval", "match_assessment"]);
  assert.ok(keys({ clientType: "PO", answers: base, summary: { complexOwnership: true } }).includes("structure_chart"));
  assert.ok(keys({ clientType: "FO", answers: { ...base, idMethod: "remote" } }).includes("remote_proof"));
  const lst = requiredDocs({ clientType: "FO", answers: { ...base, idMethod: "physical" } });
  assert.equal(missingDocs(lst, {}).length, 2);
  assert.equal(missingDocs(lst, { id_copy: { status: "on_file" }, pep_declaration: { status: "not_needed" } }).length, 1, "netreba bez dôvodu nestačí");
  assert.equal(missingDocs(lst, { id_copy: { status: "on_file" }, pep_declaration: { status: "not_needed", note: "klient je štátny orgán" } }).length, 0);
  // riziko: § 15, § 11, platnosť dokladu
  assert.equal(evaluateRisk({ ...base, refusal: { reason: "nepredložil doklady" } }, clean).level, "forbidden");
  assert.match(evaluateRisk({ ...base, simplified: { on: true, reason: "orgán verejnej moci" } }, clean).care, /Zjednodušená starostlivosť \(§ 11\)/);
  assert.ok(evaluateRisk({ ...base, acting: { role: "client", idValidUntil: "2020-01-01" } }, clean).missing.some((m) => /platný doklad/.test(m)));
  // záznam: doklady, aktualizácia (verzia), ukončenie, súhlas štatutára
  const s5 = await screenClient("org1", { type: "PO", ico: GOOD });
  const r5 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s5.id, answers: { ...base, acting: { role: "statutory", name: "Janko Mrkvička", birthNumber: "780101/1009" }, idMethod: "physical", docs: { id_copy: { status: "on_file", note: "spis 12" }, bogus: { status: "on_file" } } } as any });
  assert.ok(r5.docs!.required.some((dd) => dd.key === "registry"));
  assert.deepEqual(Object.keys(r5.answers.docs || {}), ["id_copy"], "neznáme doklady sa zahodia");
  assert.ok(r5.docs!.missing.length >= 2, "chýba vyhlásenie o KUV a PEP");
  const s6 = await screenClient("org1", { type: "PO", ico: GOOD });
  const r6 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s6.id, answers: { ...base, acting: { role: "statutory", name: "Janko Mrkvička", birthNumber: "780101/1009" } }, previousId: r5.id });
  assert.deepEqual([r6.previousId, r6.version], [r5.id, 2]);
  const sFo = await screenClient("org1", { type: "FO", name: "Iná Osoba" });
  await assert.rejects(saveRecord({ orgId: "org1", by: "x", author: "x", screenId: sFo.id, answers: base, previousId: r5.id }), /tomu istému klientovi/);
  const lst2 = await listRecords("org1");
  assert.equal(lst2.find((x) => x.id === r5.id)?.superseded, true, "staršia verzia je nahradená");
  await endRecord("org1", r6.id, { date: "2026-12-31", reason: "koniec zmluvy", by: "Eva" });
  assert.equal((await listRecords("org1")).find((x) => x.id === r6.id)?.ended, "2026-12-31");
  assert.equal((await getRecord("org1", r6.id))!.intact, true, "ukončenie nemení záznam");
  await assert.rejects(approveRecord("org1", r6.id, { name: "Eva", email: "a@b.sk" }), /iná osoba/);
  const ap = await approveRecord("org1", r6.id, { name: "Konateľ", email: "k@b.sk" });
  assert.equal(ap.recordHash, r6.hash);
  assert.equal((await getRecord("org1", r6.id))!.approvalSigned?.name, "Konateľ");
  // prílohy: súkromné úložisko (v teste pamäť), overenie pri uložení, dodatočné prílohy
  const mem = new Map<string, { body: Buffer; type: string }>();
  setFileStore({
    put: async (pth, body, type) => { mem.set(pth, { body, type }); },
    get: async (pth) => (mem.has(pth) ? { stream: new Blob([new Uint8Array(mem.get(pth)!.body)]).stream(), contentType: mem.get(pth)!.type } : null),
    del: async (pth) => { mem.delete(pth); },
  });
  assert.equal(filesEnabled(), true);
  const s7 = await screenClient("org1", { type: "FO", name: "Peter Príloha" });
  assert.equal(await scopeKind("org1", s7.id), "screen");
  assert.equal(await scopeKind("org2", s7.id), null, "cudzia firma");
  await assert.rejects(uploadFile({ orgId: "org1", scopeId: s7.id, docKey: "id_copy", name: "x.exe", type: "application/x-msdownload", bytes: Buffer.from("MZ"), by: "Eva" }), /Povolené sú PDF/);
  await assert.rejects(uploadFile({ orgId: "org1", scopeId: s7.id, docKey: "id_copy", name: "big.pdf", type: "application/pdf", bytes: Buffer.alloc(26 * 1024 * 1024), by: "Eva" }), /25 MB/);
  // väčší súbor po častiach: 9 MB = 3 časti po 3,5 MB; spojený súbor sedí, dočasné časti zmazané
  const big = Buffer.alloc(9 * 1024 * 1024, 7);
  big.write("%PDF-1.7", 0);
  const total = Math.ceil(big.length / CHUNK_BYTES);
  assert.equal(total, 3);
  const upl = "0123456789abcdef";
  const part = (i: number) => big.subarray(i * CHUNK_BYTES, Math.min(big.length, (i + 1) * CHUNK_BYTES));
  const common = { orgId: "org1", uploadId: upl, total, scopeId: s7.id, docKey: "funds_evidence", name: "Výpis z účtu.pdf", type: "application/pdf", size: big.length, by: "Eva" };
  assert.deepEqual(await uploadChunk({ ...common, index: 2, bytes: part(2) }), { done: false, got: 1 }, "poradie častí nie je dôležité");
  await assert.rejects(uploadChunk({ ...common, index: 0, size: big.length + 1, bytes: part(0) }), /nepatrí|Neplatná/);
  assert.equal((await uploadChunk({ ...common, index: 0, bytes: part(0) })).done, false);
  const fin = await uploadChunk({ ...common, index: 1, bytes: part(1) });
  assert.equal(fin.done, true);
  assert.equal((fin as any).size, big.length);
  assert.equal((fin as any).sha256, (await import("node:crypto")).createHash("sha256").update(big).digest("hex"));
  assert.ok(![...mem.keys()].some((k) => k.includes("/tmp/")), "dočasné časti sa zmazali");
  await assert.rejects(uploadChunk({ ...common, uploadId: "zz", index: 0, bytes: part(0) }), /Neplatné nahrávanie/);
  const f1 = await uploadFile({ orgId: "org1", scopeId: s7.id, docKey: "id_copy", name: "Občiansky preukaz.pdf", type: "application/pdf", bytes: Buffer.from("%PDF-1.4 test"), by: "Eva" });
  assert.match(f1.pathname, new RegExp(`^aml/org1/${s7.id}/id_copy/[0-9a-f]{16}-Obciansky-preukaz\\.pdf$`));
  assert.equal(f1.sha256.length, 64);
  assert.equal(await readFile("org2", f1.pathname), null, "cudzia firma súbor nedostane");
  assert.ok(await readFile("org1", f1.pathname));
  const fake = { ...f1, sha256: "0".repeat(64) };
  const r7 = await saveRecord({ orgId: "org1", by: "a@b.sk", author: "Eva", screenId: s7.id, answers: { ...base, idMethod: "physical", docs: { id_copy: { status: "uploaded", files: [f1, fake] }, pep_declaration: { status: "uploaded", files: [fake] } } } as any });
  assert.deepEqual(r7.answers.docs?.id_copy?.files?.map((x) => x.sha256), [f1.sha256], "len overené súbory");
  assert.equal(r7.answers.docs?.pep_declaration?.status, "missing", "nahraté bez platného súboru = chýba");
  assert.deepEqual(r7.docs!.missing.length, 1);
  assert.equal(await scopeKind("org1", s7.id), "record");
  const f2 = await uploadFile({ orgId: "org1", scopeId: s7.id, docKey: "pep_declaration", name: "vyhlasenie.pdf", type: "application/pdf", bytes: Buffer.from("%PDF podpisane"), by: "Eva" });
  await addExtra("org1", s7.id, "pep_declaration", f2);
  assert.equal(await refreshDocsMissing("org1", s7.id), 0, "dodatočná príloha doplní chýbajúci doklad");
  assert.equal((await listRecords("org1")).find((x) => x.id === s7.id)?.docsMissing, 0);
  assert.equal((await getRecord("org1", s7.id))!.intact, true, "dodatočná príloha nemení záznam");
  assert.equal((await getRecord("org1", s7.id))!.extras?.length, 1);
  setFileStore(null);
  // online vyhlásenie klienta: odkaz, verejné údaje, potvrdenie raz, rozdiely oproti dotazníku
  const decl = await createDeclaration(r4, "Eva");
  assert.match(decl.token, /^[A-Za-z0-9_-]{24}$/);
  const pubD = (await publicDeclaration(decl.token))!;
  assert.equal(pubD.status, "open");
  assert.ok(!("orgId" in pubD), "verejne bez interného ID firmy");
  assert.equal(await publicDeclaration("x".repeat(24)), null);
  await assert.rejects(submitDeclaration(decl.token, { pepDeclared: "no", ownBehalf: "yes", sourceOfFunds: "tržby", signerName: "Ján", kuv: [{ name: "Janko Mrkvička" }] }, { ip: "1.2.3.4", ua: "t" }), /Potvrďte/);
  await assert.rejects(submitDeclaration(decl.token, { confirm: true, pepDeclared: "pep", ownBehalf: "yes", sourceOfFunds: "tržby", signerName: "Ján", kuv: [{ name: "Janko Mrkvička" }] }, { ip: "1.2.3.4", ua: "t" }), /funkciu/);
  const signedD = await submitDeclaration(decl.token, { confirm: true, pepDeclared: "pep", pepDetail: "Ján X, poslanec", ownBehalf: "yes", sourceOfFunds: "tržby z predaja", signerName: "Ján Konateľ", signerRole: "konateľ", kuv: [{ name: "Iná Osoba", dob: "1970-01-01" }] }, { ip: "1.2.3.4", ua: "test" });
  assert.equal(signedD.signed!.hash.length, 64);
  await assert.rejects(submitDeclaration(decl.token, { confirm: true }, { ip: "1.2.3.4", ua: "t" }), /už bolo potvrdené/);
  const ld = await listDeclarations("org1", r4.id);
  assert.equal(ld[0].status, "signed");
  assert.ok(ld[0].differs.includes("politická exponovanosť") && ld[0].differs.includes("koneční užívatelia výhod"), ld[0].differs.join(", "));
  assert.deepEqual(await listDeclarations("org2", r4.id), [], "cudzia firma nevidí vyhlásenia");

  console.log("OK – AML preverenie klienta: riziko, PO/FO, posúdenie zhôd, záznam s odtlačkom, spoločný protokol s pečaťou partnera, doklady do spisu, prílohy, aktualizácia, ukončenie, súhlas.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
