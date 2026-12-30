import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { bump, sumMetric } from "../lib/metrics";
import { createOrder } from "../lib/orders";
import { createOrg, updateOrg } from "../lib/orgs";
import { countUsage } from "../lib/usage";
import { weeklyReport, weeklyText } from "../lib/weekly";

// týždenný prehľad prevádzkovateľa (lib/weekly.ts) a denné počítadlá (lib/metrics.ts)
async function main() {
  useMemoryKV();
  const now = new Date();
  await bump("order_start", now);
  await bump("order_start", now);
  await bump("order_start", new Date(+now - 3 * 864e5));
  await bump("order_start", new Date(+now - 10 * 864e5));
  assert.equal(await sumMetric("order_start", 7, now), 3, "len posledných 7 dní");
  await bump("preview", now);

  await createOrder({ company: "Vzorová s.r.o.", ico: "12345678", contactName: "Ján Vzorový", email: "jan@vzor.sk", plan: "plus", consent: true, users: "3" }, "1.2.3.4");
  await createOrder({ company: "Druhá s.r.o.", ico: "87654321", contactName: "Eva Vzorová", email: "eva@vzor.sk", plan: "jednorazove", oneOff: "partner", target: "11111111", consent: true }, "1.2.3.5");

  const org = await createOrg({ name: "Limitná s.r.o.", ico: "22222222", mode: "firma", seats: 2 }, "admin@x.sk");
  await updateOrg(org.id, { plan: { tier: "start10", activatedAt: now.toISOString().slice(0, 10) } });
  for (let i = 0; i < 9; i++) await countUsage(org.id, "check", now);

  const r = await weeklyReport(now);
  assert.equal(r.orders.total, 2);
  assert.equal(r.orders.byPlan.plus, 1);
  assert.equal(r.started, 3);
  assert.equal(r.previews, 1);
  assert.equal(r.checks, 9, "preverenia z countUsage");
  assert.deepEqual(r.nearLimit.map((x) => [x.org, x.used, x.limit]), [["Limitná s.r.o.", 9, 10]], "firma nad 80 % limitu");
  const t = weeklyText(r, "https://x");
  assert.match(t.subject, /2 objednávok, 9 preverení/);
  assert.match(t.text, /začaté \(vyplnený formulár\): 3 · dokončených 67 %/);
  assert.match(t.text, /Limitná s\.r\.o\. – Štart 10: preverenia 9 z 10/);
  console.log("OK – týždenný prehľad: objednávky, začaté vs. odoslané, náhľady, preverenia, firmy blízko limitu; počítadlá za 7 dní");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
