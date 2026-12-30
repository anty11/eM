/** Testy Strážcu (lib/watch.ts) – opakovaná kontrola sledovaných partnerov. Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { createOrg } from "../lib/orgs";
import { hasRetro, hasWatch, limitsOf, watchLimitOf } from "../lib/plans";
import type { CheckResult } from "../lib/types";
import { watchMonthlyText } from "../lib/notify";
import { addWatch, checkWatched, diffSnap, listEvents, listWatched, markReported, monthlyReport, removeWatch, runWatch, setWatchRunner, snapFrom, WATCH_MAX } from "../lib/watch";

const chk = (id: string, status: CheckResult["status"], summary: string, findings: CheckResult["findings"] = []): CheckResult =>
  ({ id, status, summary, findings, category: "registry", name: id, source: "", sourceUrl: "", checkedAt: "", durationMs: 0, automated: true }) as unknown as CheckResult;

async function main() {
  useMemoryKV();
  const org = await createOrg({ name: "Firma s.r.o.", ico: "12345678", mode: "firma", seats: 3 }, "admin@x.sk");
  const o = org.id;

  // stav zdrojov, ktorý budeme meniť
  let state: Record<string, CheckResult> = {
    rpo: chk("rpo", "ok", "Aktívna spoločnosť"),
    "fs-vat": chk("fs-vat", "ok", "Platiteľ DPH"),
    insolvency: chk("insolvency", "ok", "Bez konkurzu"),
    "fs-debtors": chk("fs-debtors", "ok", "Nie je v zozname dlžníkov"),
    socpoist: chk("socpoist", "ok", "Nie je dlžník"),
    sanctions: chk("sanctions", "ok", "Bez zhody"),
  };
  let profile: any = { ico: "36554211", name: "Partner s.r.o.", address: "Hlavná 1, Bratislava", statutory: [{ name: "Ján Starý", role: "konateľ" }], owners: [{ name: "Ján Starý", role: "spoločník" }] };
  const calls: string[] = [];
  setWatchRunner(async (ico, id) => { calls.push(id); return { check: state[id], profile: { ...profile } }; });

  const w = await addWatch(o, "36 554 211", "jana@x.sk");
  assert.equal(w.ico, "36554211");
  assert.equal((await addWatch(o, "36554211", "iny@x.sk")).addedBy, "jana@x.sk", "druhé pridanie nič nezmení");
  await assert.rejects(addWatch(o, "12", "x"), /platné IČO/);

  const t0 = Date.parse("2027-01-10T06:20:00Z");
  assert.deepEqual(await checkWatched(o, w, t0, true), [], "prvá kontrola = východisková snímka, bez zmien");
  assert.deepEqual(calls.sort(), ["fs-debtors", "fs-vat", "insolvency", "rpo", "sanctions", "socpoist"]);
  let cur = (await listWatched(o))[0];
  assert.equal(cur.name, "Partner s.r.o.");

  // o deň: len denné zdroje; nový dlh Sociálnej poisťovni
  calls.length = 0;
  state = { ...state, socpoist: chk("socpoist", "critical", "Dlh 1 200 €") };
  const ch1 = await checkWatched(o, cur, t0 + 864e5);
  assert.deepEqual(calls.sort(), ["fs-debtors", "sanctions", "socpoist"], "register sa denne nekontroluje");
  assert.equal(ch1.length, 1);
  assert.equal(ch1[0].severity, "critical");
  assert.equal(ch1[0].after, "Dlh 1 200 €");

  // výpadok zdroja nie je zmena
  cur = (await listWatched(o))[0];
  state = { ...state, "fs-debtors": chk("fs-debtors", "error", "Finančná správa neodpovedá") };
  assert.deepEqual(await checkWatched(o, cur, t0 + 2 * 864e5), []);

  // po 30 dňoch aj register: nový konateľ, spoločník, zánik
  cur = (await listWatched(o))[0];
  profile = { ...profile, statutory: [{ name: "Peter Nový", role: "konateľ" }], terminated: "2027-02-01" };
  state = { ...state, "fs-debtors": chk("fs-debtors", "ok", "Nie je v zozname dlžníkov") };
  const ch2 = await checkWatched(o, cur, t0 + 31 * 864e5);
  const f = ch2.map((c) => c.field).sort();
  assert.deepEqual(f, ["statutory", "terminated"]);
  assert.equal(ch2.find((c) => c.field === "statutory")!.after, "Peter Nový");
  const ev = await listEvents(o);
  assert.equal(ev.length, 2);
  assert.equal(ev[0].changes.length, 2, "najnovšia zmena prvá");

  // diff: zlepšenie stavu = info, nové právne skutočnosti = kritické
  const a = snapFrom(undefined, [{ id: "rpo", check: chk("rpo", "ok", "x"), profile: { name: "A" } }, { id: "socpoist", check: chk("socpoist", "critical", "dlh") }]);
  const b = snapFrom(a, [{ id: "rpo", check: chk("rpo", "warning", "x", [{ severity: "critical", text: "Konanie o zrušení spoločnosti", penalty: 30 }]), profile: { name: "A" } }, { id: "socpoist", check: chk("socpoist", "ok", "bez dlhu") }]);
  const d = diffSnap(a, b);
  assert.equal(d.find((c) => c.field === "socpoist")!.severity, "info");
  assert.equal(d.find((c) => c.field === "facts")!.severity, "critical");

  // denný beh: preskočí dnes skontrolovaných, rešpektuje limit
  await addWatch(o, "11111111", "x");
  await addWatch(o, "22222222", "x");
  const r = await runWatch(t0 + 31 * 864e5 + 3600e3, { limit: 1 });
  assert.equal(r.checked, 1);
  assert.equal(r.left, 1);

  // mesačný prehľad: prvý 30 dní po pridaní partnera, aj bez zmien; po odoslaní ďalší až o 30 dní
  const now0 = Date.now();
  assert.equal(await monthlyReport(o, now0), null, "pred uplynutím 30 dní sa neposiela");
  const rep = await monthlyReport(o, now0 + 31 * 864e5);
  assert.ok(rep && rep.partners.length >= 3, "prehľad obsahuje všetkých sledovaných");
  const quiet = watchMonthlyText({ ...rep!, events: [] }, "https://x");
  assert.match(quiet.subject, /bez zmien/);
  assert.match(quiet.text, /nezistili žiadnu zmenu/);
  assert.match(quiet.text, /Sledujete \d+ partnerov/);
  const loud = watchMonthlyText({ ...rep!, events: [{ at: rep!.to, ico: "36554211", name: "Test", changes: [{ field: "statutory", label: "Zmena konateľa", before: "a", after: "b", severity: "warning" }] }] }, "https://x");
  assert.match(loud.subject, /zmeny u 1 partnera/);
  assert.match(loud.text, /Test \(IČO 36554211\): Zmena konateľa/);
  await markReported(o, now0 + 31 * 864e5);
  assert.equal(await monthlyReport(o, now0 + 45 * 864e5), null, "ďalší až o 30 dní");
  assert.ok(await monthlyReport(o, now0 + 62 * 864e5));

  await removeWatch(o, "36554211");
  assert.ok(!(await listWatched(o)).some((x) => x.ico === "36554211"));
  assert.ok(WATCH_MAX >= 100);
  setWatchRunner(null);
  console.log("OK – Strážca: východisková snímka, denné a mesačné zdroje, zmeny (dlh, konateľ, zánik), výpadok nie je zmena, denný beh, mesačný prehľad");
  // nárok na Strážcu podľa balíka
  const at = "2026-12-01";
  assert.equal(hasWatch({ plan: { tier: "start10", activatedAt: at } }), false, "Štart bez doplnku");
  assert.equal(hasWatch({ plan: { tier: "start10", activatedAt: at }, addons: { watch: true } }), true, "Štart s dokúpeným Strážcom");
  assert.equal(hasWatch({ plan: { tier: "pro", activatedAt: at } }), true);
  assert.equal(hasWatch({ plan: { tier: "aml5", activatedAt: at } }), false, "AML balík");
  assert.equal(hasWatch({ oneOff: true }), false, "jednorazový účet");
  assert.equal(hasWatch({}), true, "staršia firma bez zmluvného balíka");
  // Balík Plus: Strážca (do 50 partnerov) a spätné preverenie v cene, 75 preverení, AML k balíku
  const plus = { plan: { tier: "plus" as const, activatedAt: at } };
  assert.equal(hasWatch(plus), true);
  assert.equal(watchLimitOf(plus), 50);
  assert.equal(watchLimitOf({ plan: { tier: "start10", activatedAt: at }, addons: { watch: true } }), 25);
  assert.equal(watchLimitOf({ plan: { tier: "pro", activatedAt: at } }), null);
  assert.equal(hasRetro(plus), true);
  assert.equal(hasRetro({ plan: { tier: "start25", activatedAt: at } }), false);
  assert.equal(hasRetro({ plan: { tier: "start25", activatedAt: at }, addons: { retro: true } }), true);
  assert.equal(hasRetro({ oneOff: true }, false), false);
  assert.equal(hasRetro({ oneOff: true }, true), true, "rozsah Rozšírené");
  assert.deepEqual(limitsOf({ tier: "plus", activatedAt: at, amlAddon: true }), { checks: 75, aml: 20, overCheck: 2.7, overAml: 2.9 });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
