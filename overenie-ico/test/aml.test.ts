/** AML: porovnávanie mien, odpoveď dilisense, vyhodnotenie zhôd (sankcie, PEP, menovci) a zostavenie kontroly. Spustenie: npm test */
import assert from "node:assert/strict";
import { dilisense, parseDilisense } from "../lib/aml/dilisense";
import { dobCompare, foldName, nameScore, normDob } from "../lib/aml/match";
import type { AmlHit, AmlProvider } from "../lib/aml/provider";
import { amlSubjects, classifyHits, screenSubjects } from "../lib/sources/aml";
import { computeVerdict } from "../lib/scoring";
import { scan } from "../lib/scan";
import { GOOD, installMock } from "./mock";
import { amlUsage, withBudget } from "../lib/aml/budget";
import { runOne } from "../lib/scan";
import type { CheckResult } from "../lib/types";

const hit = (o: Partial<AmlHit>): AmlHit => ({ name: "", aliases: [], sourceType: "SANCTION", sourceId: "eu_consolidated_financial_sanctions", entityType: "INDIVIDUAL", ...o });

async function main() {
  // normalizácia a skóre mien
  assert.equal(foldName("Ján Ďurčo-Šťastný"), "jan durco stastny");
  assert.ok(nameScore("Ing. Ján Novák, PhD.", "NOVAK, Jan", "P") >= 0.95, "tituly, poradie, diakritika");
  assert.ok(nameScore("Jevgenij Prigožin", "Yevgeniy PRIGOZHIN", "P") >= 0.9, "prepis z cyriliky");
  assert.equal(nameScore("Ján Novák", "Ján Kováč", "P"), 0, "iné priezvisko");
  assert.equal(nameScore("Novák", "Ján Novák", "P"), 0, "osoba potrebuje meno aj priezvisko");
  assert.equal(nameScore("Ján Novák", "Jana Nováková", "P"), 0, "ženský tvar priezviska je iná osoba");
  assert.equal(nameScore("Vladimir Putin", "Marija Vladimirovna PUTINA", "P"), 0, "otčestvo nie je krstné meno");
  assert.ok(nameScore("Vladimir Putin", "Vladimir Vladimirovich PUTIN", "P") >= 0.95);
  assert.ok(nameScore("Ján Novák", "Jan Novak Al Rashid Hussein", "P") < 0.95, "veľa slov naviac nie je silná zhoda");
  assert.equal(nameScore("ALFA TRADE s.r.o.", "Alfa Trade LLC", "E"), 1, "právna forma sa ignoruje");
  assert.ok(nameScore("ALFA TRADE s.r.o.", "Alfa Trading Group Holdings", "E") < 0.97);
  assert.equal(normDob("19/06/1964".split("/").reverse().join("-")), "1964-06-19");
  assert.equal(normDob("12 Feb 1964"), "1964-02-12");
  assert.equal(dobCompare("1964-06-19", ["1964"]), "same");
  assert.equal(dobCompare("1964-06-19", ["1970-01-01"]), "differ");
  assert.equal(dobCompare(undefined, ["1970"]), "unknown");

  // odpoveď dilisense (tvar podľa dokumentácie developers.dilisense.com)
  const p = parseDilisense({
    timestamp: "2026-12-21T10:00:00Z",
    total_hits: 2,
    found_records: [
      { id: "a1", entity_type: "INDIVIDUAL", name: "Jan Novak", alias_names: ["Novak Jan"], date_of_birth: ["19/06/1964"], citizenship: ["SK"], source_id: "dilisense_pep", source_type: "PEP", pep_type: "POLITICIAN", positions: ["Member of Parliament"], list_date: "0" },
      { id: "b2", entity_type: "ENTITY", name: "ALFA TRADE LLC", alias_names: [], sanction_details: ["Subject to Secondary Sanctions"], source_id: "us_department_of_treasury_sdn", source_type: "SANCTION", list_date: "1615935600000" },
    ],
  });
  assert.equal(p.total, 2);
  assert.deepEqual(p.hits[0].dob, ["1964-06-19"]);
  assert.equal(p.hits[0].listedOn, undefined, "list_date 0 = neuvedené");
  assert.equal(p.hits[1].listedOn, "2021-03-16");
  assert.equal(p.hits[1].sourceType, "SANCTION");

  // klient: hlavička, parametre, kľúč nie je v adrese
  process.env.DILISENSE_API_KEY = "test-key";
  let seen: { url: string; key: string | null } | null = null;
  globalThis.fetch = (async (u: any, init: any) => {
    seen = { url: String(u), key: new Headers(init?.headers).get("x-api-key") };
    return new Response(JSON.stringify({ total_hits: 0, found_records: [] }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const r = await dilisense.screen({ name: "Ján Novák", kind: "P", dob: "1964-06-19" });
  assert.equal(r.total, 0);
  assert.ok(seen!.url.startsWith("https://api.dilisense.com/v1/checkIndividual?"));
  assert.ok(seen!.url.includes("dob=19%2F06%2F1964") && seen!.url.includes("fuzzy_search=1"));
  assert.equal(seen!.key, "test-key");
  assert.ok(!seen!.url.includes("test-key"));
  await dilisense.screen({ name: "ALFA TRADE s.r.o.", kind: "E" });
  assert.ok(seen!.url.includes("/checkEntity?"));
  globalThis.fetch = (async () => new Response("{}", { status: 429 })) as typeof fetch;
  await assert.rejects(dilisense.screen({ name: "X Y", kind: "P" }), /kvóta/);

  // zoznam mien: subjekt, štatutári, spoločníci, KUV bez duplicít
  const subs = amlSubjects(
    { ico: "12345678", name: "ALFA TRADE s.r.o.", statutory: [{ name: "Ing. Ján Novák", role: "konateľ" }], owners: [{ name: "Ján Novák", role: "spoločník" }, { name: "Beta Holding a.s.", role: "spoločník", entity: true }] },
    ["Ján Novák", "Peter Malý"],
  );
  assert.deepEqual(subs.map((s) => [s.name, s.kind]), [["ALFA TRADE s.r.o.", "E"], ["Ing. Ján Novák", "P"], ["Beta Holding a.s.", "E"], ["Peter Malý", "P"]]);
  assert.deepEqual(subs[1].roles, ["konateľ", "spoločník", "konečný užívateľ výhod (RPVS)"], "titul nerobí inú osobu");

  // vyhodnotenie: osoba bez dátumu narodenia = možná zhoda; s dátumom = zhoda; iný dátum = vylúčené
  const jan = { name: "Ján Novák", kind: "P" as const, roles: ["konateľ"] };
  assert.equal(classifyHits(jan, [hit({ name: "NOVAK, Jan", dob: ["1964-06-19"] })]).matches[0].strength, "possible");
  assert.equal(classifyHits({ ...jan, dob: "1964-06-19" }, [hit({ name: "NOVAK, Jan", dob: ["1964-06-19"] })]).matches[0].strength, "strong");
  assert.equal(classifyHits({ ...jan, dob: "1980-01-01" }, [hit({ name: "NOVAK, Jan", dob: ["1964-06-19"] })]).excluded, 1);
  assert.equal(classifyHits(jan, [hit({ name: "Jana Nováková" })]).excluded, 1, "voľná zhoda poskytovateľa sa vylúči");
  assert.equal(classifyHits(jan, [hit({ name: "Jan Novak Shipping", entityType: "ENTITY" })]).excluded, 1, "osoba ≠ subjekt");

  // zostavenie kontroly
  const prov = (byName: Record<string, AmlHit[]>, fail: string[] = []): AmlProvider => ({
    id: "mock",
    label: "test",
    url: "",
    async screen(q) {
      if (fail.includes(q.name)) throw new Error("HTTP 500");
      const hits = byName[q.name] || [];
      return { hits, total: hits.length, url: "" };
    },
  });
  const wrap = (b: Awaited<ReturnType<typeof screenSubjects>>): CheckResult => ({ id: "aml", category: "aml", name: "AML", source: "", sourceUrl: "", checkedAt: "", durationMs: 0, automated: true, ...b });

  const clean = await screenSubjects(subs, prov({}));
  assert.equal(clean.status, "ok");
  assert.equal(clean.search![0].queries.length, 4);

  const company = await screenSubjects(subs, prov({ "ALFA TRADE s.r.o.": [hit({ name: "ALFA TRADE LLC", entityType: "ENTITY", sourceId: "us_department_of_treasury_sdn" })] }));
  assert.equal(company.status, "critical");
  assert.equal(computeVerdict([wrap(company)]).level, "not_recommended");
  assert.match(company.findings[0].text, /Sankčný zoznam – ALFA TRADE s\.r\.o\..*OFAC SDN/);

  const namesake = await screenSubjects(subs, prov({ "Peter Malý": [hit({ name: "MALY, Peter", dob: ["1955"] })] }));
  assert.equal(namesake.status, "manual", "menovec bez dátumu narodenia → manuálne posúdenie");
  assert.equal((namesake.data as any).penaltyIfFound, 100);
  assert.equal(computeVerdict([wrap(namesake)]).preliminary, true);

  const pep = await screenSubjects(subs, prov({ "Peter Malý": [hit({ name: "Peter Maly", sourceType: "PEP", sourceId: "dilisense_pep", pepType: "POLITICIAN" })] }));
  assert.equal(pep.status, "warning");
  assert.equal(pep.findings[0].penalty, 0, "PEP nie je negatívny záznam");
  assert.equal(computeVerdict([wrap(pep)]).score, 100);

  const partial = await screenSubjects(subs, prov({}, ["Peter Malý"]));
  assert.equal(partial.status, "error");
  await assert.rejects(screenSubjects(subs, prov({}, subs.map((s) => s.name))), /neodpovedal/);

  // celé preverenie s kľúčom: kontrola `aml` je v protokole, mená z RPO, kľúčová otázka; bez kľúča sa nespúšťa
  installMock();
  const reg = globalThis.fetch;
  const asked: string[] = [];
  globalThis.fetch = (async (u: any, init: any) => {
    const url = new URL(String(u));
    if (url.host !== "api.dilisense.com") return reg(u, init);
    asked.push(url.searchParams.get("names") || "");
    return new Response(JSON.stringify({ total_hits: 0, found_records: [] }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  process.env.MANUAL_DEADLINE_MS = "3000";
  process.env.DILISENSE_API_KEY = "test-key";
  // predvolene na požiadanie: položka bez vplyvu na hodnotenie, žiadne spoplatnené volanie
  const rep0 = await scan(GOOD);
  const a0 = rep0.checks.find((c) => c.id === "aml")!;
  assert.equal(a0.status, "info");
  assert.equal((a0.data as any).onDemand, true);
  assert.match(a0.summary, /Spustiť AML preverenie/);
  assert.equal(asked.length, 0, "bez spustenia sa API nevolá");
  // tlačidlo = runOne("aml") s profilom z preverenia
  const one = await runOne(GOOD, "aml", rep0.profile);
  assert.equal(one!.check.status, "ok", one!.check.summary);
  const calls1 = asked.length;
  assert.ok(calls1 >= 2 && asked.includes(rep0.profile.name!), "preveruje sa obchodné meno aj osoby");
  assert.ok((rep0.profile.statutory || []).filter((p) => !p.entity).every((p) => asked.includes(p.name)), "aj štatutári");
  await runOne(GOOD, "aml", rep0.profile);
  assert.equal(asked.length, calls1, "opakované preverenie do 24 h kredit nemíňa (pamäť výsledkov)");
  assert.equal((await amlUsage()).used, calls1);
  // automaticky v každom preverení len s AML_AUTO=1
  process.env.AML_AUTO = "1";
  const rep = await scan(GOOD);
  const a = rep.checks.find((c) => c.id === "aml")!;
  assert.equal(a.category, "aml");
  assert.equal(a.status, "ok", a.summary);
  assert.match(rep.keyFacts.find((k) => k.id === "aml")?.question || "", /politicky/, "po spustení PEP je v kľúčovej otázke");
  delete process.env.AML_AUTO;
  // mesačný strop volaní
  process.env.AML_MONTHLY_LIMIT = String(calls1 + 1);
  const guarded = withBudget({ id: "cnt", label: "", url: "", screen: async () => ({ hits: [], total: 0, url: "" }) });
  await guarded.screen({ name: "Nové Meno", kind: "P" });
  await assert.rejects(guarded.screen({ name: "Iné Meno", kind: "P" }), /mesačný limit/);
  delete process.env.AML_MONTHLY_LIMIT;
  delete process.env.DILISENSE_API_KEY;
  const rep2 = await scan(GOOD);
  assert.equal(rep2.checks.find((c) => c.id === "aml"), undefined, "bez kľúča sa AML nespúšťa");
  console.log("OK – AML: mená, dilisense, zhody (sankcie, menovci, PEP), kontrola.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
