/** Smernica o preverovaní partnerov: znenie podľa právnej formy, nárok podľa balíka, ukladanie, potvrdenie pred tlačou, objednávka. Spustenie: npm test */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { POLICY_HELP } from "../app/app/smernica/help";
import { firmFromRegister, isSole } from "../lib/aml/firm";
import { useMemoryKV } from "../lib/auth/kv";
import { createOrder } from "../lib/orders";
import { createOrg, updateOrg } from "../lib/orgs";
import { hasPolicy } from "../lib/plans";
import { confirmPolicy, getPolicy, policyConfirmed, savePolicy } from "../lib/policy";
import { policyDoc, policyGaps, type PolicySettings } from "../lib/policy-text";

const all = (p: PolicySettings) => { const d = policyDoc(p); return [d.decision.title, d.decision.intro, ...d.decision.items, d.decision.place, d.decision.signing || "", ...d.decision.signers, ...d.articles.flatMap((a) => [a.title, ...a.items]), d.annex?.text || ""].join("\n").replace(/\u00a0/g, " "); };

async function main() {
  useMemoryKV();
  const firm: PolicySettings = { orgName: "Vzor s.r.o.", ico: "36000001", address: "Ulica 1, Bratislava", statutory: "Jana Nová, konateľ; Peter Starý, konateľ", form: "company", checkers: "asistentka", deciders: "vedúci nákupu", responsible: "Jana Nová", minAmount: 12500, repeatMonths: 6, effectiveFrom: "2027-02-01", signedAt: "2027-01-15", city: "Nitra" };
  const t = all(firm);
  assert.equal(policyDoc(firm).articles.length, 8);
  assert.match(t, /aspoň 12 500 € bez DPH/);
  assert.match(t, /každých 6 mesiacov/);
  assert.match(t, /účinnosť dňa 1\. 2\. 2027/);
  assert.match(t, /v rozsahu interných nariadení Spoločnosti/);
  assert.match(t, /nie je možné delegovať/);
  assert.match(t, /O uzavretí obchodov rozhodujú: vedúci nákupu/);
  assert.deepEqual(policyDoc(firm).decision.signers, ["Jana Nová, konateľ", "Peter Starý, konateľ"]);
  assert.ok(!/____/.test(t), "vyplnená smernica nemá prázdne miesta");
  assert.deepEqual(policyGaps(firm), []);
  // v samotnej smernici nie je upozornenie ani zmienka o advokátovi, ktorý by ju posúdil; žiadne sľuby výsledku
  assert.ok(!/vlastné riziko|právna služba|posúdil/.test(t));
  // živnostník: bez „spoločnosti“ a štatutárneho orgánu, príloha len so zamestnancami
  const sole = { ...firm, form: "sole" as const, statutory: undefined };
  const z = all(sole);
  assert.ok(!/Spoločnos|spoločnos|štatutárny orgán(?!ov)/.test(z.replace(/členoch ich štatutárnych orgánov/, "")), z.match(/.{20}(Spoločnos|spoločnos|štatutárny orgán).{20}/)?.[0]);
  assert.equal(policyDoc(sole).annex, undefined);
  assert.ok(!/prílohe/.test(z));
  assert.ok(policyDoc({ ...sole, employees: true }).annex);
  assert.match(all({ ...firm, minAmount: 0 }), /bez ohľadu na hodnotu obchodu/);
  assert.match(all({ ...firm, repeatMonths: 3 }), /každé 3 mesiace/);
  assert.ok(policyGaps({ ...firm, effectiveFrom: "2027-01-01" }).some((g) => /skôr ako podpis/.test(g)));
  assert.ok(policyGaps({}).length >= 6);

  // nárok: Pro, Premium a na mieru v cene, inak doplnok (aj k účtu bez balíka)
  const plan = (tier: any) => ({ plan: { tier, activatedAt: "2027-01-01" } });
  assert.deepEqual(["start10", "plus", "aml20", "pro", "premium", "namieru"].map((x) => hasPolicy(plan(x))), [false, false, false, true, true, true]);
  assert.equal(hasPolicy({ ...plan("start10"), addons: { policy: true } }), true);
  assert.equal(hasPolicy({ oneOff: true, mode: "advokat" }), false);
  assert.equal(hasPolicy({ oneOff: true, addons: { policy: true } }), true);
  assert.equal(hasPolicy(null), false);
  const org = await createOrg({ name: "Vzor s.r.o.", oneOff: true }, "admin");
  assert.equal(hasPolicy(await updateOrg(org.id, { addons: { policy: true } })), true);

  // ukladanie: kto rozhoduje je povinné, suma ako číslo, iná firma nevidí
  await assert.rejects(savePolicy("o1", { ...firm, deciders: " " }, "Jana"), /rozhoduje/);
  await assert.rejects(savePolicy("o1", { ...firm, minAmount: "veľa" }, "Jana"), /číslo/);
  const s = await savePolicy("o1", { ...firm, minAmount: "1 500,40", repeatMonths: "7" }, "Jana");
  assert.deepEqual([s.minAmount, s.repeatMonths, s.updatedBy], [1500, undefined, "Jana"]);
  assert.equal((await savePolicy("o1", { ...firm, minAmount: "" }, "Jana")).minAmount, undefined);
  assert.deepEqual(await getPolicy("o2"), {});

  // potvrdenie pred stiahnutím
  await assert.rejects(confirmPolicy("o1", {}, { email: "a@b.sk" }), /vlastné riziko/);
  await confirmPolicy("o1", { agree: true }, { email: "A@b.sk" });
  assert.deepEqual([await policyConfirmed("o1", "a@B.sk"), await policyConfirmed("o1", "c@b.sk"), await policyConfirmed("o2", "a@b.sk")], [true, false, false]);

  // register: právna forma a spôsob konania len na vyžiadanie
  assert.deepEqual([isSole("Podnikateľ-fyzická osoba-nezapísaný v obchodnom registri"), isSole("Spoločnosť s ručením obmedzeným"), isSole(undefined)], [true, false, false]);
  let asked = 0;
  const deps = (legalForm: string) => ({ suggest: async () => ({ items: [] }), rpo: async () => ({ check: { status: "ok" } as any, profile: { ico: "36000001", name: "X", legalForm } as any }), acting: async () => { asked++; return "Konatelia konajú spoločne."; } });
  assert.equal((await firmFromRegister({ ico: "36000001", details: true }, deps("Spoločnosť s ručením obmedzeným"))).firm?.acting, "Konatelia konajú spoločne.");
  assert.deepEqual((await firmFromRegister({ ico: "36000001", details: true }, deps("Podnikateľ-fyzická osoba"))).firm, { sole: true, acting: undefined, ico: "36000001", name: "X", address: undefined, statutory: undefined, terminated: undefined, by: "ico" });
  await firmFromRegister({ ico: "36000001" }, deps("Spoločnosť s ručením obmedzeným"));
  assert.equal(asked, 1);

  // objednávka: samostatne aj ako doplnok; k Pro sa doplnok neúčtuje
  const base = { company: "Vzorová firma", ico: "36000001", contactName: "Jana Nová", email: "j@f.sk", consent: true };
  assert.equal((await createOrder({ ...base, plan: "smernica" }, "9.9.9.9")).plan, "smernica");
  assert.equal((await createOrder({ ...base, plan: "plus", policyAddon: true }, "9.9.9.9")).policyAddon, true);
  assert.equal((await createOrder({ ...base, plan: "pro", policyAddon: true }, "9.9.9.9")).policyAddon, undefined);

  // každé políčko má vysvetlivku
  const page = readFileSync(join(__dirname, "../app/app/smernica/page.tsx"), "utf8");
  const used = [...page.matchAll(/<L t="([^"]+)"/g), ...page.matchAll(/\{(?:text|date)\("([^"]+)"/g), ...page.match(/labels=\{\{([^}]+)\}\}/)![1].matchAll(/: "([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(used, Object.keys(POLICY_HELP).sort());
  console.log("OK – smernica o preverovaní partnerov (znenie, nárok, ukladanie, potvrdenie, objednávka).");
}
main().catch((e) => { console.error(e); process.exit(1); });
