/** Balíky a využitie (`lib/plans.ts`, `lib/usage.ts`): fakturačné obdobie od dňa aktivácie, limity s doplnkom AML, počítanie a nad limit. Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { createOrg, updateOrg } from "../lib/orgs";
import { limitsOf, periodStart } from "../lib/plans";
import { countUsage, usageStatus } from "../lib/usage";
import { icosFrom } from "../app/components/BulkCheck";

async function main() {
  // obdobie: rovnaký deň v mesiaci ako aktivácia, v kratšom mesiaci posledný deň, nikdy pred aktiváciou
  assert.equal(periodStart("2026-11-15", new Date("2026-12-27T10:00:00Z")), "2026-12-15");
  assert.equal(periodStart("2026-11-15", new Date("2026-12-10T10:00:00Z")), "2026-11-15");
  assert.equal(periodStart("2026-01-31", new Date("2026-02-28T10:00:00Z")), "2026-02-28");
  assert.equal(periodStart("2026-01-31", new Date("2026-03-05T10:00:00Z")), "2026-02-28");
  assert.equal(periodStart("2026-12-20", new Date("2026-12-27T10:00:00Z")), "2026-12-20");
  assert.equal(periodStart("2026-12-05", new Date("2027-01-04T10:00:00Z")), "2026-12-05");

  // limity
  assert.deepEqual(limitsOf({ tier: "start25", activatedAt: "2026-12-01" }).checks, 25);
  assert.equal(limitsOf({ tier: "start25", activatedAt: "2026-12-01", amlAddon: true }).aml, 20);
  assert.equal(limitsOf({ tier: "premium", activatedAt: "2026-12-01" }).checks, null);
  assert.equal(limitsOf({ tier: "namieru", activatedAt: "2026-12-01", checks: 300, aml: null }).checks, 300);

  // počítanie využitia firmy
  useMemoryKV();
  const o = await createOrg({ name: "Testovacia s.r.o.", seats: 2 }, "admin@obozretne.sk");
  await updateOrg(o.id, { plan: { tier: "start10", activatedAt: new Date().toISOString().slice(0, 10) } as any });
  for (let i = 0; i < 12; i++) await countUsage(o.id, "check");
  await countUsage(o.id, "aml");
  const u = await usageStatus(o.id);
  assert.equal(u.plan?.name, "Štart 10");
  assert.equal(u.checks.used, 12);
  assert.equal(u.checks.over, 2);
  assert.equal(u.checks.overPrice, 4.9);
  assert.equal(u.aml.used, 1);
  assert.equal(u.aml.limit, 0);
  await assert.rejects(updateOrg(o.id, { plan: { tier: "zlaty", activatedAt: "2026-01-01" } as any }), /Neznámy balík/);
  await updateOrg(o.id, { plan: null as any });
  assert.equal((await usageStatus(o.id)).plan, null);

  // IČO zo súboru: prvé 6 – 8 ciferné číslo v riadku, doplnenie núl, bez duplicít a hlavičky
  assert.deepEqual(icosFrom([["Názov", "IČO"], ["Firma a.s.", "35 763 469"], ["B", 123456], ["C", "35763469"], ["D", "nie"]]), ["35763469", "00123456"]);

  console.log("OK – balíky a využitie");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
