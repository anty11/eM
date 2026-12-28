/** Testy dotazníka klienta vopred (lib/aml/intake.ts). Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { INTAKE_ENABLED, createIntake, getIntake, intakeOfRecord, intakeToScreen, linkIntake, listIntakes, publicIntake, submitIntake } from "../lib/aml/intake";

// od v2.42.2 je dotazník vypnutý (povinná osoba musí mať všetky údaje sama); funkcie knižnice ostávajú
assert.equal(INTAKE_ENABLED, false);
import { kv } from "../lib/auth/kv";

const rejects = async (p: Promise<unknown>, re: RegExp) => {
  await assert.rejects(p, (e: Error) => re.test(e.message) || (console.error("Neočakávaná chyba:", e.message), false));
};
const meta = { ip: "5.6.7.8", ua: "test" };
const PO = {
  clientType: "PO", ico: "36 554 211", company: "Ukážka s.r.o.", actingName: "Ján Konateľ", actingRole: "statutory",
  kuv: [{ name: "Ján Konateľ", dob: "1980-02-03", share: "100 %" }, { name: "" }],
  purpose: "vedenie účtovníctva", relation: "business", value: "12 000", cash: "no", fundsType: "business", sourceOfFunds: "tržby",
  pepDeclared: "no", ownBehalf: "yes", signerName: "Ján Konateľ", signerRole: "konateľ", confirm: true,
};

async function main() {
  useMemoryKV();
  const it = await createIntake({ orgId: "orgA", orgName: "Účtovníctvo s.r.o.", by: "jana@u.sk", label: "Ukážka – účtovníctvo", email: "klient@ukazka.sk" });
  assert.match(it.token, /^[A-Za-z0-9_-]{24}$/);
  await assert.rejects(createIntake({ orgId: "orgA", by: "x", email: "zly" }), /Neplatný e-mail/);
  const pub = await publicIntake(it.token);
  assert.deepEqual(Object.keys(pub!).sort(), ["expiresAt", "orgName", "status", "submittedAt"].sort());
  assert.equal(pub!.status, "open");
  assert.ok(!JSON.stringify(pub).includes("Ukážka – účtovníctvo") && !JSON.stringify(pub).includes("klient@"), "klient nevidí internú poznámku ani e-mail");
  assert.equal(await publicIntake("x"), null);

  // povinné polia
  await rejects(submitIntake(it.token, { ...PO, clientType: "" }, meta), /firmu alebo fyzickú/);
  await rejects(submitIntake(it.token, { ...PO, ico: "12" }, meta), /IČO/);
  await rejects(submitIntake(it.token, { ...PO, kuv: [] }, meta), /konečného užívateľa/);
  await rejects(submitIntake(it.token, { ...PO, cash: "" }, meta), /hotovosti/);
  await rejects(submitIntake(it.token, { ...PO, pepDeclared: "pep" }, meta), /funkciu/);
  await rejects(submitIntake(it.token, { ...PO, ownBehalf: "no" }, meta), /v mene koho/);
  await rejects(submitIntake(it.token, { ...PO, confirm: false }, meta), /pravdivé/);
  await rejects(submitIntake(it.token, { ...PO, kuv: [{ name: "X", dob: "3.2.1980" }] }, meta), /RRRR-MM-DD/);
  await rejects(submitIntake(it.token, { clientType: "FO", name: "Eva", dob: "1990-01-01", actingName: "Eva", purpose: "kúpa bytu", cash: "no", sourceOfFunds: "hypotéka", pepDeclared: "no", ownBehalf: "yes", signerName: "Eva", confirm: true }, meta), /doklad/);

  const done = await submitIntake(it.token, PO, meta);
  assert.equal(done.submitted!.answer.ico, "36554211");
  assert.equal(done.submitted!.answer.value, 12000);
  assert.equal(done.submitted!.answer.kuv.length, 1, "prázdne riadky KUV sa vynechajú");
  assert.match(done.submitted!.hash, /^[0-9a-f]{64}$/);
  await rejects(submitIntake(it.token, PO, meta), /už bol odoslaný/);
  assert.equal((await publicIntake(it.token))!.status, "submitted");

  // oddelenie firiem, zoznam, pripojenie k záznamu len raz
  assert.equal(await getIntake("orgB", it.token), null);
  assert.equal((await listIntakes("orgA")).length, 1);
  assert.equal((await listIntakes("orgB")).length, 0);
  assert.equal(await linkIntake("orgB", it.token, "R1"), false);
  assert.equal(await linkIntake("orgA", it.token, "R1"), true);
  assert.equal(await linkIntake("orgA", it.token, "R2"), false);
  assert.equal((await getIntake("orgA", it.token))!.status, "used");
  assert.equal((await intakeOfRecord("orgA", "R1"))!.token, it.token);
  assert.equal(await intakeOfRecord("orgA", "R2"), null);
  const open = await createIntake({ orgId: "orgA", by: "x" });
  assert.equal(await linkIntake("orgA", open.token, "R3"), false, "nevyplnený dotazník sa nepripojí");

  // predvyplnenie AML preverenia
  const pre = intakeToScreen(done.submitted!.answer);
  assert.deepEqual(pre.input, { type: "PO", ico: "36554211" });
  assert.equal(pre.answers.cash, false);
  assert.equal(pre.answers.purpose, "vedenie účtovníctva");
  assert.equal(pre.answers.fundsType, "business");
  assert.equal(pre.answers.acting!.role, "statutory");
  assert.match(pre.answers.kuvNote!, /Ján Konateľ, nar\. 1980-02-03, podiel 100 %/);
  const fo = intakeToScreen({ ...done.submitted!.answer, clientType: "FO", name: "Eva Nová", dob: "1990-01-01", idDocument: "OP EA123", idValidUntil: "2030-01-01", actingRole: "client", actingName: "Eva Nová", pepDeclared: "family", pepDetail: "brat – poslanec", kuv: [] });
  assert.equal(fo.input.type, "FO");
  assert.equal(fo.answers.acting!.idDocument, "OP EA123");
  assert.match(fo.answers.sourceOfFunds!, /PEP: brat – poslanec/);

  // expirácia
  const old = await createIntake({ orgId: "orgA", by: "x" });
  await kv().set(`aml:intake:${old.token}`, { ...old, expiresAt: new Date(Date.now() - 1000).toISOString() });
  await rejects(submitIntake(old.token, PO, meta), /uplynula/);

  console.log("OK – dotazník klienta vopred: odkaz, povinné polia, jednorazové odoslanie, oddelenie firiem, pripojenie k záznamu, predvyplnenie");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
