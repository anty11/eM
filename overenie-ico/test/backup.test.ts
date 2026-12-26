/* Záloha posledného úspešného výsledku registra (lib/backup.ts). */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { backupMaxHours, isGood, loadBackup, saveGood } from "../lib/backup";
import type { CheckResult } from "../lib/types";

const base = (over: Partial<CheckResult> = {}): CheckResult => ({
  id: "fs-debtors",
  category: "tax",
  name: "Zoznam daňových dlžníkov",
  source: "Finančná správa",
  sourceUrl: "https://opendata.financnasprava.sk",
  status: "ok",
  summary: "Subjekt nie je v zozname daňových dlžníkov.",
  findings: [{ severity: "positive", text: "Bez daňových nedoplatkov", penalty: -2 }],
  checkedAt: "2026-12-26T08:00:00.000Z",
  durationMs: 900,
  automated: true,
  ...over,
} as CheckResult);

async function main() {
  useMemoryKV();
  delete process.env.BACKUP_MAX_HOURS;
  delete process.env.BACKUP_DISABLED;
  // čo sa ukladá
  assert.equal(isGood(base()), true);
  assert.equal(isGood(base({ status: "error" })), false);
  assert.equal(isGood(base({ status: "manual" })), false);
  assert.equal(isGood(base({ status: "info" })), false, "nejednoznačná informácia nie");
  assert.equal(isGood(base({ status: "info", data: { definitive: true } })), true);
  assert.equal(isGood(base({ cachedAt: "x" })), false, "výsledok z pamäte nie");
  assert.equal(isGood(base({ backup: { at: "x", reason: "y" } })), false, "záloha sa neukladá znova");
  assert.equal(backupMaxHours("fs-debtors"), 168);
  assert.equal(backupMaxHours("fs-dppo"), 720, "daňové priznanie 30 dní");

  // uloženie a použitie
  const now = new Date().toISOString();
  await saveGood("fs-debtors", "47244895", base({ checkedAt: now }));
  assert.equal(await loadBackup("fs-debtors", "11111111", "x"), null, "iné IČO zálohu nemá");
  const b = (await loadBackup("fs-debtors", "47244895", "fetch failed (ECONNRESET)"))!;
  assert.equal(b.status, "ok", "hodnotenie ostáva");
  assert.equal(b.backup?.at, now);
  assert.match(b.summary, /^ZÁLOHA z .* – register teraz neodpovedal \(fetch failed \(ECONNRESET\)\)\. Posledný úspešný výsledok: Subjekt nie je/);
  assert.equal(b.findings.length, 2);
  assert.equal(b.findings[1].severity, "info");
  assert.equal(b.findings[1].penalty, 0);
  assert.match(b.search?.[0].dataset || "", /^ZÁLOHA/);

  // profil: RPO doplní len chýbajúce údaje
  await saveGood("rpo", "47244895", base({ id: "rpo", name: "Register právnických osôb", checkedAt: now }), { name: "URBAN & PARTNERS s.r.o.", address: "Červeňova 15" });
  const prof: any = { ico: "47244895", address: "iná adresa" };
  await loadBackup("rpo", "47244895", "timeout", prof);
  assert.deepEqual([prof.name, prof.address], ["URBAN & PARTNERS s.r.o.", "iná adresa"]);

  // príliš stará záloha sa nepoužije; sankcie a PEP nikdy
  const old = new Date(Date.now() - 8 * 86400_000).toISOString();
  await saveGood("diskv", "47244895", base({ id: "diskv", checkedAt: old }));
  assert.equal(await loadBackup("diskv", "47244895", "x"), null, "staršia ako 7 dní");
  process.env.BACKUP_MAX_HOURS = String(10 * 24);
  assert.ok(await loadBackup("diskv", "47244895", "x"), "BACKUP_MAX_HOURS predĺži vek");
  delete process.env.BACKUP_MAX_HOURS;
  await saveGood("sanctions", "47244895", base({ id: "sanctions", checkedAt: now }));
  assert.equal(await kv().get("lastgood:sanctions:47244895"), null, "sankcie sa nezálohujú");
  process.env.BACKUP_DISABLED = "1";
  assert.equal(await loadBackup("fs-debtors", "47244895", "x"), null, "vypnuté");
  delete process.env.BACKUP_DISABLED;
  console.log("OK – záloha posledného úspešného výsledku registra: uloženie, vek, profil, výnimky.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
