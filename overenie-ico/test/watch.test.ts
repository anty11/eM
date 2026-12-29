/** Testy Strážcu (lib/watch.ts) – opakovaná kontrola sledovaných partnerov. Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { createOrg } from "../lib/orgs";
import { hasWatch } from "../lib/plans";
import type { CheckResult } from "../lib/types";
import { addWatch, checkWatched, diffSnap, listEvents, listWatched, removeWatch, runWatch, setWatchRunner, snapFrom, WATCH_MAX } from "../lib/watch";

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

  await removeWatch(o, "36554211");
  assert.ok(!(await listWatched(o)).some((x) => x.ico === "36554211"));
  assert.ok(WATCH_MAX >= 100);
  setWatchRunner(null);
  console.log("OK – Strážca: východisková snímka, denné a mesačné zdroje, zmeny (dlh, konateľ, zánik), výpadok nie je zmena, denný beh");
  // nárok na Strážcu podľa balíka
  const at = "2026-12-01";
  assert.equal(hasWatch({ plan: { tier: "start10", activatedAt: at } }), false, "Štart bez doplnku");
  assert.equal(hasWatch({ plan: { tier: "start10", activatedAt: at }, addons: { watch: true } }), true, "Štart s dokúpeným Strážcom");
  assert.equal(hasWatch({ plan: { tier: "pro", activatedAt: at } }), true);
  assert.equal(hasWatch({ plan: { tier: "aml5", activatedAt: at } }), false, "AML balík");
  assert.equal(hasWatch({ oneOff: true }), false, "jednorazový účet");
  assert.equal(hasWatch({}), true, "staršia firma bez zmluvného balíka");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
