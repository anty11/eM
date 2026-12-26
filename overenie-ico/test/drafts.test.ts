/** Koncepty (`lib/drafts.ts`): uloženie, prepis, zoznam podľa druhu a firmy, obsah, limit veľkosti, zmazanie, staré koncepty. Spustenie: npm test */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { kv, useMemoryKV } from "../lib/auth/kv";
import { deleteDraft, DraftError, getDraft, listDrafts, saveDraft } from "../lib/drafts";

async function main() {
  useMemoryKV();
  const by = { email: "a@firma.sk", name: "Anna" };
  const h1 = await saveDraft("o1", { kind: "scan", ico: "47 244 895", name: "URBAN & PARTNERS", data: { report: { ico: "47244895" }, note: "x" } }, by);
  assert.match(h1.id, /^[a-f0-9]{16}$/);
  assert.equal(h1.ico, "47244895");
  const h2 = await saveDraft("o1", { id: h1.id, kind: "scan", ico: "47244895", name: "URBAN & PARTNERS", data: { report: { ico: "47244895" }, note: "y" } }, { email: "b@firma.sk" });
  assert.equal(h2.id, h1.id, "prepis existujúceho konceptu");
  assert.equal(h2.createdAt, h1.createdAt);
  assert.equal(h2.by, "b@firma.sk");
  await saveDraft("o1", { kind: "aml", ico: "12345678", data: { sc: {} } }, by);
  await saveDraft("o2", { kind: "scan", data: { a: 1 } }, by);
  assert.equal((await listDrafts("o1")).length, 2);
  assert.equal((await listDrafts("o1", "scan")).length, 1);
  assert.equal((await listDrafts("o2")).length, 1, "koncepty sú oddelené podľa firmy");
  const d = await getDraft("o1", h1.id);
  assert.deepEqual((d!.data as any).note, "y");
  assert.equal(await getDraft("o2", h1.id), null, "iná firma koncept neotvorí");
  // limit veľkosti (gzip – náhodné dáta sa nezmenšia)
  await assert.rejects(saveDraft("o1", { kind: "scan", data: { big: randomBytes(800_000).toString("base64") } }, by), (e) => e instanceof DraftError && e.status === 413);
  await assert.rejects(saveDraft("o1", { kind: "x" as any, data: {} }, by), /Neznámy druh/);
  // starý koncept (bez úpravy 30 dní) sa zo zoznamu dočistí
  const old = await saveDraft("o1", { kind: "aml", data: { a: 1 } }, by);
  await kv().hset("org:o1:drafts", { [old.id]: JSON.stringify({ ...old, updatedAt: new Date(Date.now() - 31 * 864e5).toISOString() }) });
  assert.ok(!(await listDrafts("o1")).some((x) => x.id === old.id));
  assert.equal(await kv().hget("org:o1:drafts", old.id), null);
  // zmazanie
  assert.equal(await deleteDraft("o1", h1.id), true);
  assert.equal(await getDraft("o1", h1.id), null);
  assert.equal((await listDrafts("o1", "scan")).length, 0);
  console.log("OK – koncepty: uloženie, prepis, oddelenie firiem, limit veľkosti, dočistenie starých, zmazanie.");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
