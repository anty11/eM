/** Program vlastnej činnosti, odborná príprava a interné hlásenia NOO (dôvernosť, rozhodnutie určenej osoby). Spustenie: npm test */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROGRAM_HELP } from "../app/app/aml/program/help";
import { useMemoryKV } from "../lib/auth/kv";
import { SECTORS, SECTOR_KEYS, programGaps } from "../lib/aml/sectors";
import { firmFromRegister, statutoryLine } from "../lib/aml/firm";
import { addTraining, confirmPrint, createNoo, decideNoo, getNoo, getProgram, hasConfirmed, listNoo, listTrainings, saveProgram, trainingStatus } from "../lib/aml/program";

async function main() {
  useMemoryKV();
  // predvyplnenie z registra: podľa IČO, podľa celého mena len pri jedinej zhode, inak sa nehádá
  {
    const prof = { ico: "36000001", name: "Vzor Legal s. r. o.", address: "Ulica 1, 811 01 Bratislava", statutory: [{ name: "JUDr. Jana Nová", role: "Konateľ" }, { name: "JUDr. Jana Nová", role: "Konateľ" }, { name: "Peter Starý", role: "Konateľ" }] };
    const asked: string[] = [];
    const deps = (items: any[], profile: any = prof, status = "ok") => ({ suggest: async () => ({ items }), rpo: async (ico: string) => { asked.push(ico); return { check: { status } as any, profile }; } });
    const a = await firmFromRegister({ ico: "36 000 001", name: "iné" }, deps([]));
    assert.deepEqual(a.firm, { ico: "36000001", name: "Vzor Legal s. r. o.", address: prof.address, statutory: "JUDr. Jana Nová, konateľ; Peter Starý, konateľ", terminated: undefined, by: "ico" });
    const one = { ico: "36000001", name: "VZOR LEGAL, s.r.o." };
    assert.equal((await firmFromRegister({ name: "Vzor Legal s.r.o." }, deps([one, { ico: "2", name: "Vzor Legal Plus s.r.o." }]))).firm?.by, "name");
    asked.length = 0;
    assert.match((await firmFromRegister({ name: "Vzor Legal s.r.o." }, deps([one, { ico: "36000009", name: "Vzor Legal s.r.o." }]))).reason!, /jednoznačne/);
    assert.match((await firmFromRegister({ name: "Vzor Legal a.s." }, deps([one]))).reason!, /jednoznačne/);
    assert.match((await firmFromRegister({ name: "Vzor Legal s.r.o." }, deps([{ ...one, terminated: "2020-01-01" }]))).reason!, /jednoznačne/);
    assert.match((await firmFromRegister({ ico: "123" }, deps([]))).reason!, /6 až 8/);
    assert.equal(asked.length, 0, "bez istoty sa register nevolá");
    assert.match((await firmFromRegister({ ico: "36000001" }, deps([], { ico: "36000001" }, "error"))).reason!, /neodpovedá/);
    assert.match((await firmFromRegister({ ico: "36000001" }, deps([], { ico: "36000001", notFound: true }))).reason!, /nenašlo/);
    assert.ok(statutoryLine(Array.from({ length: 60 }, (_, i) => ({ name: `Osoba Číslo ${i}`, role: "člen predstavenstva" })))!.length <= 400);
  }
  // program: určená osoba musí mať e-mail
  await assert.rejects(saveProgram("org1", { designated: { name: "Eva Určená" } }, "Admin"), /e-mail/);
  const p = await saveProgram("org1", { orgName: "Test s.r.o.", designated: { name: "Eva Určená", email: "Eva@Firma.sk" }, deputy: { name: "Ján Zástupca", email: "jan@firma.sk" }, riskLevel: "medium", reviewDate: "2027-12-31", version: "1.0", approvedAt: "neplatný" }, "Admin");
  assert.equal(p.designated?.email, "eva@firma.sk", "e-mail malými písmenami");
  assert.equal(p.approvedAt, undefined, "neplatný dátum sa neuloží");
  assert.equal((await getProgram("org1")).riskLevel, "medium");
  assert.deepEqual(await getProgram("org2"), {}, "iná firma");

  // každé políčko stránky má vysvetlivku „i“ a žiadna vysvetlivka neostala bez políčka
  {
    const page = readFileSync(join(__dirname, "../app/app/aml/program/page.tsx"), "utf8");
    const used = [...page.matchAll(/<L t="([^"]+)"/g), ...page.matchAll(/\{field\("([^"]+)"/g), ...(page.match(/labels=\{\{([^}]+)\}\}/)?.[1] || "").matchAll(/: "([^"]+)"/g)].map((m) => m[1]);
    const help = Object.keys(PROGRAM_HELP);
    assert.ok(used.length >= 40);
    assert.deepEqual(used.filter((x) => !help.includes(x)), [], "políčka bez vysvetlivky");
    assert.deepEqual(help.filter((x) => !used.includes(x)), [], "vysvetlivky bez políčka");
    assert.ok(!/<label>/.test(page), "popis bez vysvetlivky");
  }

  // odvetvia a vlastné NOO: neznáme odvetvie sa vynechá, prázdne riadky sa orežú
  const ps = await saveProgram("org3", { designated: { name: "Eva", email: "eva@x.sk" }, sectors: ["uct", "xx", "real"], customNoo: "  platba z cudzieho účtu \n\n hotovosť  ", goamlRegistered: "2026-10-20" }, "Admin");
  assert.deepEqual(ps.sectors, ["uct", "real"]);
  assert.equal(ps.customNoo, "platba z cudzieho účtu\nhotovosť");
  assert.equal(ps.goamlRegistered, "2026-10-20");
  assert.ok(programGaps(ps).includes("štatutárny orgán"));
  assert.ok(!programGaps(ps).some((g) => g.startsWith("odvetvie")), "odvetvie vyplnené");
  for (const k of SECTOR_KEYS.filter((x) => x !== "ine")) assert.ok(SECTORS[k].noo.length >= 3 && SECTORS[k].risks.length >= 2, `odvetvie ${k} má príklady NOO a riziká`);

  // potvrdenie pred tlačou: bez súhlasu nie, platí pre používateľa a firmu, uloží sa kto, kedy a znenie
  await assert.rejects(confirmPrint("org1", { agree: "áno" }, { email: "eva@firma.sk" }), /vlastné riziko/);
  assert.equal(await hasConfirmed("org1", "eva@firma.sk"), false);
  const ack = await confirmPrint("org1", { agree: true }, { email: "Eva@firma.sk", name: "Eva Určená" });
  assert.equal(ack.programVersion, "1.0");
  assert.match(ack.text, /vzor.*nie právna služba.*vlastné riziko/);
  assert.equal(await hasConfirmed("org1", "EVA@firma.sk"), true);
  assert.equal(await hasConfirmed("org1", "jan@firma.sk"), false, "iný používateľ potvrdzuje sám");
  assert.equal(await hasConfirmed("org2", "eva@firma.sk"), false, "iná firma");

  // školenia: povinné polia, stav ročného školenia
  await assert.rejects(addTraining("org1", { date: "2026-01-10", lecturer: "X", participants: [] }, "Admin"), /účastníka/);
  assert.equal(trainingStatus([]).due, true);
  await addTraining("org1", { date: "2025-11-01", kind: "annual", lecturer: "JUDr. Lektor", topics: "osnova", participants: [{ name: "Mária" }, { name: "" }] }, "Admin");
  const list = await listTrainings("org1");
  assert.equal(list[0].participants.length, 1);
  assert.deepEqual(trainingStatus(list, new Date("2026-12-26")), { last: "2025-11-01", due: true, dueDate: "2026-11-01" });
  assert.equal(trainingStatus(list, new Date("2026-06-01")).due, false);

  // preskúšanie: aj interné; samotné preskúšanie nenahrádza ročnú prípravu
  await assert.rejects(addTraining("org9", { date: "2026-12-01", kind: "exam", participants: [{ name: "Mária" }] }, "Admin"), /spôsob preskúšania/);
  await assert.rejects(addTraining("org9", { date: "2026-12-01", kind: "exam", exam: "oral", participants: [{ name: "Mária" }] }, "Admin"), /kto zamestnancov preskúšal/);
  const ex = await addTraining("org9", { date: "2026-12-01", kind: "exam", exam: "oral", examiner: "Eva Určená", provider: "internal", participants: [{ name: "Mária", result: "vyhovela" }] }, "Admin");
  assert.deepEqual([ex.provider, ex.exam, ex.examiner, ex.lecturer, ex.participants[0].result], ["internal", "oral", "Eva Určená", "Eva Určená", "vyhovela"]);
  assert.equal(trainingStatus(await listTrainings("org9"), new Date("2026-12-26")).due, true);
  const withExam = await addTraining("org9", { date: "2026-12-02", kind: "annual", lecturer: "JUDr. Lektor", provider: "neznámy", exam: "written", participants: [{ name: "Mária" }] }, "Admin");
  assert.deepEqual([withExam.provider, withExam.exam], [undefined, "written"]);
  assert.equal(trainingStatus(await listTrainings("org9"), new Date("2026-12-26")).due, false);

  // NOO: vidí oznamovateľ a určená osoba, nie iný zamestnanec; rozhoduje len určená osoba
  await assert.rejects(createNoo("org1", { client: "Klient", deal: "" }, { email: "peter@firma.sk" }), /Opíšte obchod/);
  const n = await createNoo("org1", { client: "Klient a.s.", deal: "kúpa nehnuteľnosti 400 000 € v hotovosti", forms: [5, 99], executed: "no" }, { email: "Peter@firma.sk", name: "Peter" });
  assert.deepEqual(n.forms, [5], "neplatné formy sa vynechajú");
  assert.equal((await listNoo("org1", "peter@firma.sk")).items.length, 1);
  assert.equal((await listNoo("org1", "ina@firma.sk")).items.length, 0, "iný zamestnanec nevidí");
  const des = await listNoo("org1", "eva@firma.sk");
  assert.equal(des.designated, true);
  assert.equal(des.items.length, 1);
  assert.equal(await getNoo("org1", n.id, "ina@firma.sk"), null);
  assert.equal(await getNoo("org2", n.id, "eva@firma.sk"), null, "iná firma");
  await assert.rejects(decideNoo("org1", n.id, { verdict: "report", reason: "x" }, { email: "peter@firma.sk" }), /určená osoba/);
  await assert.rejects(decideNoo("org1", n.id, { verdict: "report" }, { email: "jan@firma.sk" }), /odôvodnenie/);
  const dd = await decideNoo("org1", n.id, { verdict: "report", reason: "hotovosť bez vysvetlenia pôvodu", fsjSentAt: "2026-12-27" }, { email: "jan@firma.sk", name: "Ján" });
  assert.equal(dd.decision?.verdict, "report");
  assert.equal((await getNoo("org1", n.id, "peter@firma.sk"))?.report.decision?.fsjSentAt, "2026-12-27");

  console.log("OK – program vlastnej činnosti, odborná príprava, interné hlásenia NOO (dôvernosť, rozhodnutie určenej osoby).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
