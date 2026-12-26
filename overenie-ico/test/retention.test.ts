/** Testy lehôt uchovávania a automatického mazania (lib/retention.ts). Spustenie: npm test */
import assert from "node:assert/strict";
import { listAudit } from "../lib/audit";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { setFileStore } from "../lib/aml/files";
import { createOrg } from "../lib/orgs";
import { retentionPlan, runRetention, setHold } from "../lib/retention";

const Y = 365.25 * 864e5;

async function main() {
  useMemoryKV();
  const deleted: string[] = [];
  setFileStore({ put: async () => {}, get: async () => null, del: async (p) => { deleted.push(p); } });
  const org = await createOrg({ name: "Kancelária s.r.o.", ico: "12345678", mode: "firma", seats: 3 }, "admin@x.sk");
  const o = org.id;
  const now = Date.parse("2032-06-15T10:00:00Z");

  // AML: A1 → A2 (aktualizácia), vzťah skončil 2027-06-01 → vymazať 2032-06-01; B bez skončenia; C skončí 2027-07-01 (do 30 dní)
  const rec = (id: string, previousId?: string, files: string[] = []) => ({ id, orgId: o, answers: { docs: files.length ? { id_doc: { status: "uploaded", files: files.map((p) => ({ pathname: p })) } } : {} } });
  await kv().set(`aml:rec:${o}:A1`, rec("A1", undefined, ["aml/x/A1/op.pdf"]));
  await kv().set(`aml:rec:${o}:A2`, rec("A2", "A1"));
  await kv().set(`aml:rec:${o}:B`, rec("B"));
  await kv().set(`aml:rec:${o}:C`, rec("C"));
  for (const r of [{ id: "A1", name: "Klient A", at: "2024-01-01" }, { id: "B", name: "Klient B", at: "2024-02-01" }, { id: "C", name: "Klient C", at: "2024-03-01" }, { id: "A2", name: "Klient A", at: "2025-01-01", previousId: "A1" }]) await kv().lpush(`aml:recs:${o}`, r, 5000);
  await kv().hset(`aml:ended:${o}`, { A2: "2027-06-01", C: "2027-07-10" });
  await kv().lpush(`aml:extra:${o}:A2`, { docKey: "funds", pathname: "aml/x/A2/vypis.pdf" }, 500);
  await kv().set(`aml:end:${o}:A2`, { date: "2027-06-01" });
  await kv().lpush(`aml:decls:${o}:A2`, "TOKENdecl000000000000000", 50);
  await kv().set(`aml:decl:TOKENdecl000000000000000`, { token: "x" });
  await kv().set(`aml:intake-of:${o}:A1`, "TOKENintake0000000000000");
  await kv().set(`aml:intake:TOKENintake0000000000000`, { recordId: "A1" });
  await kv().set(`aml:pub:A2`, { id: "A2" });

  // protokoly: P1 zapečatený 2027-06-10 (po lehote), P2 2027-07-01 (do 30 dní), P3 2030 (neskôr)
  for (const a of [{ scanId: "SK-1-1", seq: 1, sealedAt: "2027-06-10T09:00:00Z", ico: "1", company: "P1" }, { scanId: "SK-2-2", seq: 1, sealedAt: "2027-07-01T09:00:00Z", ico: "2", company: "P2" }, { scanId: "SK-3-3", seq: 1, sealedAt: "2030-01-01T09:00:00Z", ico: "3" }]) {
    await kv().lpush(`org:${o}:seals`, a, 10000);
    await kv().lpush(`seals:${a.scanId}`, { seq: 1 }, 50);
    await kv().set(`sealdoc:${a.scanId}:1`, "obsah");
    await kv().set(`sealcode:${a.scanId}`, "ABCDEFGHJK");
  }

  const plan = await retentionPlan(o, now);
  assert.deepEqual(plan.due.map((i) => `${i.kind}:${i.id}`).sort(), ["aml:A2", "protocol:SK-1-1"]);
  assert.deepEqual(plan.due.find((i) => i.id === "A2")!.versions, ["A2", "A1"], "všetky verzie jedného klienta spolu");
  assert.equal(plan.due.find((i) => i.id === "A2")!.deleteOn, "2032-06-01");
  assert.deepEqual(plan.soon.map((i) => i.id).sort(), ["C", "SK-2-2"], "upozornenie 30 dní vopred");
  assert.ok(!plan.due.concat(plan.soon).some((i) => i.id === "B"), "kým vzťah trvá, záznam sa nemaže");

  // ponechanie po lehote
  await assert.rejects(setHold(o, "protocol", "SK-1-1", { reason: "x", by: "jana" }), /dôvod/);
  await setHold(o, "protocol", "SK-1-1", { reason: "žiadosť FSJ č. 123/2032", by: "jana" });
  assert.equal((await retentionPlan(o, now)).due.find((i) => i.id === "SK-1-1")!.hold!.reason, "žiadosť FSJ č. 123/2032");

  // starý audit a nepoužitý dotazník
  await kv().lpush(`org:${o}:audit`, { at: "2026-01-01T00:00:00Z", type: "login", by: "x" }, 20000);
  await kv().lpush(`org:${o}:audit`, { at: "2031-01-01T00:00:00Z", type: "login", by: "y" }, 20000);
  await kv().set(`aml:intake:OLDintake000000000000000`, { createdAt: "2031-01-01T00:00:00Z" });
  await kv().set(`aml:intake:NEWintake000000000000000`, { createdAt: "2032-05-01T00:00:00Z" });
  await kv().lpush(`aml:intakes:${o}`, "OLDintake000000000000000", 200);
  await kv().lpush(`aml:intakes:${o}`, "NEWintake000000000000000", 200);

  const r = await runRetention(now);
  assert.deepEqual({ aml: r.aml, protocols: r.protocols, held: r.held, intakes: r.intakes }, { aml: 1, protocols: 0, held: 1, intakes: 1 });
  assert.equal(r.files, 2);
  assert.deepEqual(deleted.sort(), ["aml/x/A1/op.pdf", "aml/x/A2/vypis.pdf"]);
  for (const k of [`aml:rec:${o}:A1`, `aml:rec:${o}:A2`, `aml:end:${o}:A2`, `aml:decl:TOKENdecl000000000000000`, `aml:intake:TOKENintake0000000000000`, `aml:pub:A2`, `aml:extra:${o}:A2`]) assert.equal(await kv().get(k), null, `${k} má byť zmazaný`);
  assert.ok(await kv().get(`aml:rec:${o}:B`));
  assert.ok(await kv().get(`aml:rec:${o}:C`));
  assert.deepEqual((await kv().lrange<{ id: string }>(`aml:recs:${o}`, 0, 99)).map((x) => x.id), ["C", "B"], "zoznam bez vymazaných, poradie zachované");
  assert.equal((await kv().hgetall(`aml:ended:${o}`)).A2, undefined);
  assert.ok(await kv().get(`sealdoc:SK-1-1:1`), "ponechaný protokol ostáva");
  assert.equal(await kv().get(`aml:intake:OLDintake000000000000000`), null);
  assert.ok(await kv().get(`aml:intake:NEWintake000000000000000`));
  const log = await listAudit({ orgId: o, limit: 100 });
  assert.ok(!log.some((e) => e.at === "2026-01-01T00:00:00Z"), "audit starší ako 5 rokov sa vymaže");
  assert.ok(log.some((e) => e.at === "2031-01-01T00:00:00Z"));
  assert.ok(log.some((e) => e.type === "retention" && /vymazaný AML záznam A2 \(2 verzie\)/.test(e.detail || "")));

  // po zrušení ponechania sa protokol vymaže pri ďalšom behu
  await setHold(o, "protocol", "SK-1-1", null, "jana");
  const r2 = await runRetention(now);
  assert.equal(r2.protocols, 1);
  for (const k of ["sealdoc:SK-1-1:1", "seals:SK-1-1", "sealcode:SK-1-1"]) assert.equal(await kv().get(k), null);
  assert.deepEqual((await kv().lrange<{ scanId: string }>(`org:${o}:seals`, 0, 99)).map((x) => x.scanId).sort(), ["SK-2-2", "SK-3-3"]);
  assert.ok(Y > 0);
  console.log("OK – lehoty uchovávania: AML 5 rokov od skončenia vzťahu (všetky verzie, prílohy), protokoly 5 rokov, ponechanie s dôvodom, audit, dotazníky");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
