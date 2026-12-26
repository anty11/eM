/** Testy preverenia českej firmy (lib/sources/cz.ts): ARES, MF ČR (spoľahlivosť platiteľa DPH), ISIR. Spustenie: npm test */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { computeVerdict } from "../lib/scoring";
import { checkCzAres, checkCzIsir, checkCzLinks, checkCzVat, czProfile, parseCzVat, parseIsir } from "../lib/sources/cz";

const VAT_OK = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><StatusNespolehlivyPlatceRozsirenyResponse xmlns="http://adis.mfcr.cz/rozhraniCRPDPH/"><status statusCode="0" statusText="OK"/><statusPlatceDPH dic="27074358" nespolehlivyPlatce="NE" cisloFu="451"><zverejneneUcty><ucet datumZverejneni="2015-01-01"><standardniUcet predcisli="19" cislo="2000145399" kodBanky="0800"/></ucet></zverejneneUcty></statusPlatceDPH></StatusNespolehlivyPlatceRozsirenyResponse></soapenv:Body></soapenv:Envelope>`;
const VAT_BAD = VAT_OK.replace('nespolehlivyPlatce="NE"', 'nespolehlivyPlatce="ANO"');
const VAT_NONE = `<soapenv:Envelope><soapenv:Body><r><statusPlatceDPH dic="1" nespolehlivyPlatce="NENALEZEN"/></r></soapenv:Body></soapenv:Envelope>`;
const ISIR_ONE = `<S:Envelope xmlns:S="http://schemas.xmlsoap.org/soap/envelope/"><S:Body><ns2:getIsirWsCuzkDataResponse xmlns:ns2="http://isirws.cca.cz/types/"><data><ic>12345678</ic><nazevOsoby>Firma s.r.o.</nazevOsoby><druhVec>INS</druhVec><bcVec>1234</bcVec><rocnik>2026</rocnik><nazevOrganizace>Krajský soud v Brně</nazevOrganizace><druhStavKonkursu>KONKURS</druhStavKonkursu><urlDetailRizeni>https://isir.justice.cz/x</urlDetailRizeni></data><data><druhVec>INS</druhVec><bcVec>99</bcVec><rocnik>2015</rocnik><druhStavKonkursu>VYŘÍZENÁ</druhStavKonkursu></data><stav><pocetVysledku>2</pocetVysledku></stav></ns2:getIsirWsCuzkDataResponse></S:Body></S:Envelope>`;
const ISIR_NONE = `<S:Envelope><S:Body><ns2:getIsirWsCuzkDataResponse><stav><kodChyby>WS2</kodChyby><textChyby>Nenalezen</textChyby></stav></ns2:getIsirWsCuzkDataResponse></S:Body></S:Envelope>`;

async function main() {
  // parsery
  assert.deepEqual(parseCzVat(VAT_OK), { found: true, unreliable: false, accounts: ["19-2000145399/0800"] });
  assert.equal(parseCzVat(VAT_BAD).unreliable, true);
  assert.equal(parseCzVat(VAT_NONE).found, false);
  const is = parseIsir(ISIR_ONE);
  assert.equal(is.items.length, 2);
  assert.deepEqual(is.items.map((i) => [i.mark, i.active]), [["INS 1234/2026", true], ["INS 99/2015", false]]);
  assert.deepEqual(parseIsir(ISIR_NONE).items, []);
  assert.ok(!parseIsir(ISIR_NONE).error, "WS2 = nenájdené, nie chyba");

  // lokálny server: ARES, MF ČR, ISIR
  let vat = VAT_OK, isir = ISIR_NONE;
  const srv = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => {
      const u = req.url || "";
      if (u.startsWith("/ares/ekonomicke-subjekty-vr/27074358")) return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ icoId: "27074358", zaznamy: [{ primarniZaznam: true, obchodniJmeno: [{ hodnota: "Asseco Central Europe, a.s." }], statutarniOrgany: [{ clenoveOrganu: [{ fyzickaOsoba: { jmeno: "JAN", prijmeni: "NOVÁK" }, funkce: "člen představenstva", clenstvi: {} }] }], spolecnici: [] }] }));
      if (u.startsWith("/ares/ekonomicke-subjekty/27074358")) return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ ico: "27074358", obchodniJmeno: "Asseco Central Europe, a.s.", sidlo: { textovaAdresa: "Budějovická 778/3a, Michle, 14000 Praha 4" }, datumVzniku: "2003-07-24", dic: "CZ27074358", pravniForma: "121" }));
      if (u.startsWith("/ares/")) return res.writeHead(404).end("{}");
      if (u === "/vat") {
        assert.match(b, /<roz:dic>27074358<\/roz:dic>/);
        return res.writeHead(200, { "Content-Type": "text/xml" }).end(vat);
      }
      if (u === "/isir") {
        assert.match(b, /<ic>27074358<\/ic>/);
        return res.writeHead(200, { "Content-Type": "text/xml" }).end(isir);
      }
      res.writeHead(500).end();
    });
  });
  await new Promise<void>((r) => srv.listen(0, r));
  const port = (srv.address() as any).port;
  process.env.ARES_BASE_URL = `http://127.0.0.1:${port}/ares`;
  process.env.CZ_VAT_URL = `http://127.0.0.1:${port}/vat`;
  process.env.CZ_ISIR_URL = `http://127.0.0.1:${port}/isir`;

  assert.equal(await czProfile("99999999"), null, "nie je v ARES");
  const f = (await czProfile("27074358"))!;
  assert.equal(f.profile.name, "Asseco Central Europe, a.s.");
  assert.equal(f.profile.address, "Budějovická 778/3a, Michle, 14000 Praha 4");
  assert.equal(f.profile.dic, "CZ27074358");
  assert.equal(f.inVr, true);

  const ares = checkCzAres(f.profile, f.inVr);
  assert.equal(ares.status, "ok");
  const v1 = await checkCzVat(f.profile);
  assert.equal(v1.status, "ok");
  assert.match(v1.summary, /19-2000145399\/0800/);
  vat = VAT_BAD;
  const v2 = await checkCzVat(f.profile);
  assert.equal(v2.status, "critical");
  const i1 = await checkCzIsir(f.profile);
  assert.equal(i1.status, "ok");
  isir = ISIR_ONE;
  const i2 = await checkCzIsir(f.profile);
  assert.equal(i2.status, "critical");
  assert.match(i2.summary, /INS 1234\/2026/);
  const links = checkCzLinks(f.profile);
  assert.equal(links.status, "info");
  const verdict = computeVerdict([ares, v2, i2, links]);
  assert.equal(verdict.level, "not_recommended");
  assert.equal(computeVerdict([ares, v1, i1, links]).level, "recommended");
  assert.equal(computeVerdict([ares, v1, i1, links]).pendingManual, 0, "odkazy bez vplyvu na skóre a bez „predbežného“ výsledku");

  // zaniknutá firma
  const gone = checkCzAres({ ...f.profile, terminated: "2025-01-31" }, true);
  assert.equal(gone.status, "critical");
  srv.close();
  console.log("OK – česká firma: ARES (základné údaje + OR), spoľahlivosť platiteľa DPH a účty (MF ČR), insolvenčný register (ISIR), odkazy");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
