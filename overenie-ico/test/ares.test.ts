/** ARES (obchodný register ČR): parser odpovede VR, česká materská spoločnosť vo vlastníckej štruktúre, AML klient – česká PO. Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { aresCompany, isCzech, parseAresVr } from "../lib/sources/ares";
import { ownershipOf } from "../lib/aml/record";

const zapis = { datumZapisu: "2015-01-01" };
// odpoveď v tvare z technickej dokumentácie ARES (Katalog veřejných služeb, ZaznamVr)
const VR = {
  icoId: "27082440",
  zaznamy: [
    {
      primarniZaznam: true,
      obchodniJmeno: [{ ...zapis, hodnota: "Stará Firma s.r.o.", datumVymazu: "2018-01-01" }, { ...zapis, hodnota: "Matka CZ s.r.o." }],
      statutarniOrgany: [
        {
          ...zapis,
          nazevOrganu: "Jednatel",
          clenoveOrganu: [
            { ...zapis, typAngazma: "STATUTARNI_ORGAN_CLEN", clenstvi: { funkce: { nazev: "jednatel" } }, fyzickaOsoba: { jmeno: "Jan", prijmeni: "Novák", datumNarozeni: "1970-05-05", adresa: { kodStatu: "CZE" } } },
            { ...zapis, typAngazma: "STATUTARNI_ORGAN_CLEN", clenstvi: { clenstvi: { zanikClenstvi: "2020-01-01" } }, fyzickaOsoba: { jmeno: "Petr", prijmeni: "Bývalý" } },
            { ...zapis, datumVymazu: "2019-01-01", fyzickaOsoba: { jmeno: "Eva", prijmeni: "Vymazaná" } },
          ],
        },
      ],
      spolecnici: [
        {
          ...zapis,
          spolecnik: [
            { ...zapis, osoba: { fyzickaOsoba: { jmeno: "Jan", prijmeni: "Novák", adresa: { kodStatu: "CZE" } } }, podil: [{ ...zapis, velikostPodilu: { typObnos: "PROCENTA", hodnota: "60" } }] },
            { ...zapis, Osoba: { pravnickaOsoba: { obchodniJmeno: "Holding a.s.", ico: "11111111", adresa: { kodStatu: "CZE" } } }, podil: [{ ...zapis, velikostPodilu: { typObnos: "ZLOMEK", hodnota: "2/5" } }] },
            { ...zapis, datumVymazu: "2017-01-01", osoba: { fyzickaOsoba: { jmeno: "Starý", prijmeni: "Spoločník" } } },
          ],
        },
      ],
    },
  ],
};

async function main() {
  useMemoryKV();
  process.env.ARES_BASE_URL = "https://ares.test/rest";
  const c = parseAresVr("27082440", VR)!;
  assert.equal(c.name, "Matka CZ s.r.o.", "platné (nevymazané) obchodné meno");
  assert.deepEqual(c.statutory.map((x) => x.name), ["Jan Novák"], "bez zaniknutého členstva a vymazaných členov");
  assert.equal(c.statutory[0].role, "jednatel");
  assert.equal(c.statutory[0].dob, "1970-05-05");
  assert.deepEqual(c.owners.map((x) => [x.name, x.share, x.entity, x.ico]), [["Jan Novák", 60, false, undefined], ["Holding a.s.", 40, true, "11111111"]], "percentá aj zlomok; vymazaný spoločník nie");
  assert.equal(parseAresVr("1", { zaznamy: [] }), null);
  assert.ok(isCzech("Česká republika") && isCzech("CZE") && isCzech("CZ") && !isCzech("Slovenská republika") && !isCzech("SK"));

  const urls: string[] = [];
  globalThis.fetch = (async (input: any) => {
    const u = String(input);
    urls.push(u);
    if (u.endsWith("/ekonomicke-subjekty-vr/27082440")) return new Response(JSON.stringify(VR), { status: 200, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ kod: "NENALEZENO", subKod: "VYSTUP_SUBJEKT_NENALEZEN" }), { status: 404 });
  }) as typeof fetch;

  const ok = await aresCompany("27082440");
  assert.equal(ok.status, 200);
  assert.equal(ok.company?.name, "Matka CZ s.r.o.");
  assert.ok(urls[0].startsWith("https://ares.test/rest/ekonomicke-subjekty-vr/"), urls[0]);
  const nf = await aresCompany("12345679");
  assert.equal(nf.status, 404);
  assert.equal(nf.company, null);

  // slovenská s.r.o. so 100 % českou matkou → nepriami spoločníci z ARES a návrh KUV (Jan Novák 60 % nepriamo)
  const own = await ownershipOf({ ico: "47244895", name: "SK s.r.o.", owners: [{ name: "Matka CZ s.r.o.", role: "spoločník", entity: true, ico: "27082440", country: "Česká republika", share: 100 } as any] });
  assert.deepEqual(own.indirect.map((x) => [x.name, x.effective, x.source]), [["Jan Novák", 60, "ARES"], ["Holding a.s.", 40, "ARES"]]);
  assert.deepEqual(own.kuvProposal.map((x) => [x.name, x.share]), [["Jan Novák", 60]]);
  assert.equal(own.unresolved.length, 0, own.unresolved.join("; "));

  // česká matka, ktorú ARES nepozná → úloha na doklady
  const own2 = await ownershipOf({ ico: "47244895", name: "SK s.r.o.", owners: [{ name: "Neznáma CZ", role: "spoločník", entity: true, ico: "12345679", country: "CZ", share: 100 } as any] });
  assert.ok(own2.unresolved.some((x) => /Neznáma CZ \(Česko\) – ARES subjekt v obchodnom registri ČR nenašiel/.test(x)), own2.unresolved.join("; "));

  console.log("OK – ARES: parser VR, česká matka vo vlastníckej štruktúre, nenájdený subjekt.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
