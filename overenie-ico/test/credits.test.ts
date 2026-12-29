/** Testy jednorazových overení (lib/credits.ts) a sprístupnenia po zaplatení (lib/oneoff.ts). Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { addCredit, creditSummary, extendCredit, draftAllowance, releaseCredit, subjectKey, upsell, useCredit } from "../lib/credits";
import { createOrder, getOrder } from "../lib/orders";
import { fulfillOneOff } from "../lib/oneoff";
import { getUser } from "../lib/auth/users";
import { getOrg, createOrg } from "../lib/orgs";

async function main() {
  useMemoryKV();
  const t0 = new Date("2027-01-10T10:00:00Z");
  const org = (await createOrg({ name: "Účtovníctvo Vzor s.r.o.", ico: "47244895", oneOff: true, seats: 1 }, "test")).id;

  // subjekty: IČO bez medzier, osoba bez diakritiky a veľkých písmen
  assert.equal(subjectKey({ ico: "47 244 895" }), "ico:47244895");
  assert.equal(subjectKey({ name: "Ján  Vzorový", dob: "1985-04-12" }), "fo:jan vzorovy|1985-04-12");

  // bez overenia nič
  assert.equal(await useCredit(org, "check", "ico:1", undefined, t0), null);
  const a = await addCredit(org, "aml", "OBJ-1", t0);
  const p = await addCredit(org, "partner", "OBJ-2", t0);
  assert.equal((await creditSummary(org, t0)).left.check, 1);
  assert.equal((await creditSummary(org, t0)).left.aml, 1);
  // koncepty: jeden na každé platné overenie daného druhu
  assert.equal(await draftAllowance(org, "scan", t0), 1);
  assert.equal(await draftAllowance(org, "aml", t0), 1);

  // prvé spustenie priradí overenie, opakované k tomu istému IČO je zadarmo, iné IČO už nie
  const u1 = await useCredit(org, "check", "ico:111", "111", t0);
  assert.equal(u1?.id, p.id);
  assert.equal((await useCredit(org, "check", "ico:111", "111", t0))?.id, p.id);
  assert.equal(await useCredit(org, "check", "ico:222", "222", t0), null);
  // IČO neexistuje → overenie sa vráti
  await releaseCredit(org, p.id, "check", "ico:111");
  assert.equal((await creditSummary(org, t0)).left.check, 1);
  assert.equal((await useCredit(org, "check", "ico:222", "222", t0))?.id, p.id);
  // koncept zostáva povolený aj po spustení, kým overenie platí
  assert.equal(await draftAllowance(org, "scan", t0), 1);

  // AML osoba
  assert.equal((await useCredit(org, "aml", "fo:jan vzorovy|1985-04-12", "Ján Vzorový", t0))?.id, a.id);

  // Preverenie partnera + AML: obe časti k tomu istému subjektu
  const c = await addCredit(org, "complete", "OBJ-3", t0);
  assert.equal((await useCredit(org, "check", "ico:333", "333", t0))?.id, c.id);
  assert.equal(await useCredit(org, "aml", "ico:444", "444", t0), null);
  assert.equal((await useCredit(org, "aml", "ico:333", "333", t0))?.id, c.id);

  // po 30 dňoch prepadá
  const later = new Date(+t0 + 31 * 864e5);
  await addCredit(org, "partner", "OBJ-4", t0);
  assert.equal(await useCredit(org, "check", "ico:555", "555", later), null);
  assert.equal(await draftAllowance(org, "scan", later), 0);
  assert.equal((await creditSummary(org, later)).left.check, 0);

  // ponuka balíka od 3 nákupov za 30 dní
  const s = await creditSummary(org, t0);
  assert.equal(s.recent, 4);
  const up = upsell(s);
  assert.equal(up.show, true);
  assert.match(up.text, /4 jednorazové overenia/);

  // sprístupnenie po zaplatení: nový účet + kód, ďalší nákup do toho istého účtu, cudzie IČO sa nespojí
  const base = { company: "Realitka Vzor s.r.o.", ico: "36421928", contactName: "Eva Vzorová", email: "eva@realitka.sk", consent: true, plan: "jednorazove" };
  const o1 = await createOrder({ ...base, oneOff: "aml" }, "1.1.1.1");
  const r1 = await fulfillOneOff(o1.id, "admin@obozretne.sk", undefined, t0);
  assert.equal(r1.created, "org");
  assert.ok(r1.code && r1.code.length >= 6);
  assert.equal(r1.org.oneOff, true);
  assert.equal(r1.org.ico, "36421928");
  assert.equal((await getUser("eva@realitka.sk"))?.orgRole, "spravca");
  assert.equal((await getOrder(o1.id))?.status, "done");
  await assert.rejects(fulfillOneOff(o1.id, "admin", undefined, t0), /už bol aktivovaný/);

  const o2 = await createOrder({ ...base, oneOff: "partner" }, "1.1.1.1");
  const r2 = await fulfillOneOff(o2.id, "admin", undefined, t0);
  assert.equal(r2.created, "none");
  assert.equal(r2.org.id, r1.org.id);
  assert.equal(r2.code, undefined);
  const sum = await creditSummary(r1.org.id, t0);
  assert.equal(sum.left.aml, 1);
  assert.equal(sum.left.check, 1);

  // kolega z tej istej firmy s iným e-mailom → ďalší používateľ v tom istom účte
  const o3 = await createOrder({ ...base, email: "jan@realitka.sk", oneOff: "aml" }, "1.1.1.1");
  const r3 = await fulfillOneOff(o3.id, "admin", undefined, t0);
  assert.equal(r3.created, "user");
  assert.equal(r3.org.id, r1.org.id);
  assert.equal((await getOrg(r1.org.id))?.seats, 2);

  // ten istý e-mail pre inú firmu → ručne
  const o4 = await createOrder({ ...base, ico: "31322832", oneOff: "aml" }, "1.1.1.1");
  await assert.rejects(fulfillOneOff(o4.id, "admin", undefined, t0), /patrí firme/);

  // predĺženie správcom: aj prepadnuté nevyužité, od dnes; celé spustené nie
  const e0 = new Date("2026-01-01T10:00:00Z");
  const ce = await addCredit("orgext1", "aml", undefined, e0);
  const tLate = new Date("2026-03-01T10:00:00Z");
  assert.equal(await useCredit("orgext1", "aml", "ico:1", "x", tLate), null, "po 30 dňoch prepadlo");
  await assert.rejects(extendCredit("orgext1", ce.id, 0, "admin"), /1 až 90/);
  const ex = await extendCredit("orgext1", ce.id, 30, "admin", "žiadosť e-mailom", tLate);
  assert.equal(ex.expiresAt.slice(0, 10), "2026-03-31", "počíta sa od dnes, keď už prepadlo");
  assert.equal(ex.extended?.[0].note, "žiadosť e-mailom");
  assert.ok(await useCredit("orgext1", "aml", "ico:1", "x", tLate), "po predĺžení sa dá použiť");
  await assert.rejects(extendCredit("orgext1", ce.id, 30, "admin", "", tLate), /celé spustené/);

  console.log("OK – jednorazové overenia: platnosť 30 dní, priradenie k subjektu, koncepty, Preverenie partnera + AML, ponuka balíka, sprístupnenie účtu.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
