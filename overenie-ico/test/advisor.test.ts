import assert from "node:assert/strict";
import { advise } from "../lib/advisor";

// odporúčanie balíka na stránke Cenník (lib/advisor.ts)
assert.equal(advise({ partners: 1, aml: 0, users: 1, watch: false }).plan, "jednorazove");
assert.equal(advise({ partners: 0, aml: 2, users: 1, watch: false }).href, "/objednat?druh=aml");
assert.equal(advise({ partners: 0, aml: 5, users: 2, watch: false }).title, "Balík AML 5");
assert.equal(advise({ partners: 0, aml: 20, users: 1, watch: false }).title, "Balík AML 20");
const s10 = advise({ partners: 10, aml: 0, users: 1, watch: false });
assert.deepEqual([s10.title, s10.monthly, s10.href], ["Balík Štart 10", 39, "/objednat?plan=start&variant=10"]);
assert.equal(advise({ partners: 25, aml: 0, users: 2, watch: false }).title, "Balík Štart 25");
assert.equal(advise({ partners: 50, aml: 0, users: 2, watch: false }).monthly, 129);
const sAml = advise({ partners: 10, aml: 5, users: 2, watch: false });
assert.deepEqual([sAml.title, sAml.monthly, sAml.href], ["Balík Štart 10 + AML", 78, "/objednat?plan=start&variant=10&aml=1"]);
assert.equal(advise({ partners: 10, aml: 0, users: 5, watch: false }).plan, "pro", "3–5 používateľov → Pro");
{ const w = advise({ partners: 5, aml: 0, users: 1, watch: true }); assert.deepEqual([w.plan, w.monthly], ["start", 58], "Strážca ako doplnok k Štartu (39 + 19)"); }
{ const wr = advise({ partners: 5, aml: 0, users: 1, watch: true, retro: true }); assert.equal(wr.monthly, 67.9, "Štart + Strážca + spätné"); assert.ok(wr.href.includes("strazca=1") && wr.href.includes("spatne=1")); }
assert.equal(advise({ partners: 5, aml: 0, users: 1, watch: false, bulk: true }).plan, "pro", "Excel → Pro");
assert.equal(advise({ partners: 0, aml: 5, users: 1, watch: true }).monthly, 48, "AML 5 + Strážca");
assert.equal(advise({ partners: 150, aml: 0, users: 2, watch: false }).plan, "premium");
assert.equal(advise({ partners: 25, aml: 40, users: 2, watch: false }).plan, "premium", "veľa AML pri Štarte → Premium");
{ const a25 = advise({ partners: 25, aml: 0, users: 2, watch: false }); assert.ok(a25.oneOffCost > a25.monthly && !a25.why.some((w) => /Jednorazovo/.test(w)), "porovnanie s jednorazovou cenou sa zobrazuje zvlášť"); }
console.log("OK – odporúčanie balíka: jednorazovo, AML, Štart, Pro, Premium, AML k balíku.");
