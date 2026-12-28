/* Záloha posledného úspešného výsledku registra (lib/backup.ts). */
import assert from "node:assert/strict";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { backupMaxHours, isGood, loadBackup, saveGood } from "../lib/backup";
import type { CheckResult } from "../lib/types";
import { monthKey, paidFallback } from "../lib/sources/firmapiFallback";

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
  assert.equal(backupMaxHours("fs-dppo"), 365 * 24, "daňové priznanie a závierky – 12 mesiacov");
  assert.equal(backupMaxHours("vszp"), 35 * 24, "dlžníci zdravotných poisťovní – do ďalšieho mesačného zverejnenia");
  assert.equal(backupMaxHours("uvo"), 30 * 24, "zriedka sa meniace registre – 30 dní");

  // uloženie a použitie
  const now = new Date().toISOString();
  await saveGood("fs-debtors", "47244895", base({ checkedAt: now }));
  assert.equal(await loadBackup("fs-debtors", "11111111", "x"), null, "iné IČO zálohu nemá");
  const b = (await loadBackup("fs-debtors", "47244895", "fetch failed (ECONNRESET)"))!;
  assert.equal(b.status, "ok", "hodnotenie ostáva");
  assert.equal(b.backup?.at, now);
  assert.match(b.summary, /^Subjekt nie je/, "klientovi len výsledok – záloha a dôvod sú v „Ako sme hľadali“");
  assert.match(b.backup?.reason || "", /ECONNRESET/);
  assert.match(b.search?.[0].rule || "", /ECONNRESET/);
  assert.equal(b.findings.length, 1);
  assert.match(b.search?.[0].dataset || "", /^ZÁLOHA/);

  // profil: RPO doplní len chýbajúce údaje
  await saveGood("rpo", "47244895", base({ id: "rpo", name: "Register právnických osôb", checkedAt: now }), { name: "URBAN & PARTNERS s.r.o.", address: "Červeňova 15" });
  const prof: any = { ico: "47244895", address: "iná adresa" };
  await loadBackup("rpo", "47244895", "timeout", prof);
  assert.deepEqual([prof.name, prof.address], ["URBAN & PARTNERS s.r.o.", "iná adresa"]);

  // príliš stará záloha sa nepoužije; sankcie a PEP nikdy
  const old = new Date(Date.now() - 8 * 86400_000).toISOString();
  await saveGood("insolvency", "47244895", base({ id: "insolvency", checkedAt: old }));
  assert.equal(await loadBackup("insolvency", "47244895", "x"), null, "staršia ako 7 dní");
  process.env.BACKUP_MAX_HOURS = String(10 * 24);
  assert.ok(await loadBackup("insolvency", "47244895", "x"), "BACKUP_MAX_HOURS predĺži vek");
  delete process.env.BACKUP_MAX_HOURS;
  await saveGood("sanctions", "47244895", base({ id: "sanctions", checkedAt: now }));
  assert.equal(await kv().get("lastgood:sanctions:47244895"), null, "sankcie sa nezálohujú");
  process.env.BACKUP_DISABLED = "1";
  assert.equal(await loadBackup("fs-debtors", "47244895", "x"), null, "vypnuté");
  delete process.env.BACKUP_DISABLED;

  // 3. úroveň: platená databáza FirmAPI – jedno volanie na preverenie, mesačný strop, 403 → len stav dlžníka
  const realFetch = globalThis.fetch;
  const urls: string[] = [];
  let forbid = false;
  globalThis.fetch = (async (u: any) => {
    const url = String(u);
    urls.push(url);
    if (forbid && /scope=debtor_status%2Ctax/.test(url)) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
    return new Response(JSON.stringify({ data: { ico: "47244895", name: "URBAN & PARTNERS s.r.o.", address: { street: "Červeňova 15", postal_code: "811 03", city: "Bratislava" }, debtor_status: { is_debtor: true, sources: [{ source: "vszp", debt_amount: "120.50", listed_since: "2026-11-01" }] }, tax: { dic: "2023674466", ic_dph: "SK2023674466", is_vat_payer: true }, tax_reliability: { index: "menej spoľahlivý", is_reliable: false }, execution_authorizations: { has_active_authorizations: true, total_count: 2, authorizations: [{}, {}] }, insolvency: { has_active_proceedings: false, proceedings: [] }, erased_vat: { is_erased: false, entries: [] }, vat_registration: { type: "§4", vat_payer_since: "2015-03-01" } }, meta: { enriched_at: "2026-12-20T08:00:00Z", stale: true } }), { status: 200 });
  }) as typeof fetch;
  delete process.env.FIRMAPI_KEY;
  const ctx: any = { ico: "47244895", profile: { ico: "47244895", name: "URBAN & PARTNERS s.r.o." } };
  assert.equal(await paidFallback("vszp", ctx, "x"), null, "bez kľúča nič");
  process.env.FIRMAPI_KEY = "fa_test";
  const ctx2: any = { ico: "47244895", profile: { ico: "47244895" } };
  const v = (await paidFallback("vszp", ctx2, "HTTP 500"))!;
  assert.equal(v.status, "critical");
  assert.equal(v.backup?.source, "firmapi");
  assert.match(v.summary, /JE dlžníkom – 120,50 €/);
  assert.doesNotMatch(v.summary, /FirmAPI|neodpovedal/, "v texte pre klienta nič o zálohe");
  assert.match(v.search?.[0].rule || "", /aktualizované 20\. 12\. 2026.*HTTP 500/);
  assert.equal(v.backup?.reason, "HTTP 500");
  assert.equal(isGood(v), false, "výsledok FirmAPI sa neukladá ako naša záloha");
  const u = (await paidFallback("union", ctx2, "x"))!;
  assert.equal(u.status, "ok");
  assert.equal((await paidFallback("fs-ids", ctx2, "x"))!.status, "warning");
  assert.equal((await paidFallback("fs-vat", ctx2, "x"))!.status, "manual", "DPH bez zoznamu dôvodov na zrušenie");
  const rp = (await paidFallback("rpo", ctx2, "x"))!;
  assert.equal(ctx2.profile.name, "URBAN & PARTNERS s.r.o.", "RPO doplní profil");
  assert.equal(ctx2.profile.address, "Červeňova 15, 811 03 Bratislava");
  assert.equal(rp.status, "ok");
  assert.match(urls[0], /scope=debtor_status%2Ctax%2Cexecution_authorizations%2Cinsolvency%2Cerased_vat%2Ctax_reliability%2Corsr/, "bez mena z RPO aj rozsah orsr");
  const ex = (await paidFallback("exek", ctx2, "x"))!;
  assert.deepEqual([ex.status, ex.findings[0].penalty], ["warning", 25], "exekúcie z FirmAPI");
  assert.match(ex.search?.[0].rule || "", /staršie/, "FirmAPI označilo údaje ako staršie – v „Ako sme hľadali“");
  assert.equal((await paidFallback("insolvency", ctx2, "x"))!.status, "ok");
  assert.match((await paidFallback("fs-vat", ctx2, "x"))!.summary, /od 1\. 3\. 2015 \(§4\)/);
  assert.equal(urls.length, 1, "stále jedno volanie");
  assert.equal(await paidFallback("diskv", ctx2, "x"), null, "diskvalifikácie FirmAPI v zálohe nepokrýva");
  assert.equal(await paidFallback("sanctions", ctx2, "x"), null);
  assert.equal(await paidFallback("vszp", { ...ctx2, paidFallback: undefined, asOf: "2024-01-01" }, "x"), null, "spätné preverenie bez zálohy");
  // 403 (rozsah mimo plánu) → druhý pokus len so stavom dlžníka
  forbid = true;
  urls.length = 0;
  const ctx3: any = { ico: "47244895", profile: { ico: "47244895", name: "X" } };
  assert.equal((await paidFallback("vszp", ctx3, "x"))!.status, "critical");
  assert.equal(urls.length, 3, "plný rozsah → overený rozsah → len stav dlžníka");
  assert.equal(await paidFallback("fs-ids", ctx3, "x"), null, "index spoľahlivosti mimo plánu");
  // mesačný strop
  await kv().set(monthKey(), 300);
  assert.equal(await paidFallback("vszp", { ico: "47244895", profile: { ico: "47244895" } } as any, "x"), null, "strop vyčerpaný");
  process.env.FIRMAPI_FALLBACK = "0";
  await kv().set(monthKey(), 0);
  assert.equal(await paidFallback("vszp", { ico: "47244895", profile: { ico: "47244895" } } as any, "x"), null, "vypnuté");
  delete process.env.FIRMAPI_FALLBACK;
  delete process.env.FIRMAPI_KEY;
  globalThis.fetch = realFetch;
  console.log("OK – záloha posledného úspešného výsledku registra: uloženie, vek, profil, výnimky; platená databáza FirmAPI (1 volanie, strop, 403).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
