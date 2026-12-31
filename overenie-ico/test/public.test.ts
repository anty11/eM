/** Testy registrov bez API (prísne rozpoznanie výsledku) a indexu Obchodného vestníka. Spustenie: npm test */
import assert from "node:assert/strict";
import { useMemoryKV } from "../lib/auth/kv";
import { checkOv, classifyNotice, importOvXml, parseOvXml } from "../lib/sources/ov";
import { failReason, judge, queryPublicRegister, searchFromOutcome } from "../lib/sources/public";
import { debtAmount } from "../lib/sources/fs";
import { describePoverenie, judgeExekJson } from "../lib/sources/exek";
import { verifyTerm } from "../app/components/VerifyLink";
import { ownerFirms, people, professionOf } from "../lib/sources/news";
import { judgeOv, judgeUnion } from "../lib/browser/flows";
import type { Ctx } from "../lib/types";

async function main() {
  useMemoryKV();
  // --- rozpoznanie odpovede registra
  const form = `<html><form><input name="ico" value=""></form><p>Zadajte IČO alebo meno.</p></html>`;
  assert.equal(judge(form, ["47244895"]).verdict, "unknown", "neprehľadaný formulár nie je „bez záznamu“");
  const empty = `<html><form><input name="ico" value="47244895"></form><div>Neboli nájdené žiadne záznamy.</div></html>`;
  assert.equal(judge(empty, ["47244895"]).verdict, "clean");
  const noEcho = `<html><div>Neboli nájdené žiadne záznamy.</div></html>`;
  assert.equal(judge(noEcho, ["47244895"]).verdict, "unknown", "bez ozveny dopytu sa prázdny výsledok neuzná");
  const hit = `<table><tr><th>IČO</th><th>Dlh</th></tr><tr><td>47244895</td><td>URBAN &amp; PARTNERS</td><td>1 250,00 €</td></tr></table>`;
  const j = judge(hit, ["47244895"]);
  assert.equal(j.verdict, "found");
  assert.match(j.rows[0], /1 250,00 €/);
  assert.equal(judge(`[]`, ["47244895"]).verdict, "clean");
  assert.equal(judge(`{"data":[],"total":0}`, ["47244895"]).verdict, "clean");
  assert.equal(judge(`[{"ico":"47244895","dlh":320.5}]`, ["47244895"]).verdict, "found");
  assert.equal(judge(`[{"ico":"11111111"}]`, ["47244895"]).verdict, "unknown", "cudzí riadok nie je ani nález, ani bez záznamu");
  // diskvalifikácie podľa mena štatutára
  assert.equal(judge(`<table><tr><td>Ing. Janko Mrkvička</td><td>zákaz do 2027</td></tr></table>`, ["47244895", "Ing. Janko Mrkvička"]).verdict, "found");

  // --- Obchodný vestník
  assert.equal(classifyNotice("Konkurzy a reštrukturalizácie").severity, "critical");
  assert.equal(classifyNotice("Oznámenie o vstupe do likvidácie").label, "likvidácia");
  assert.equal(classifyNotice("Zlúčenie spoločností").penalty, 0);
  // SUPERQUAD SLOVAKIA (14. 10. 2026): oznámenie súdu o zrušení a dodatočnej likvidácii = kritické; upovedomenie exekútora = upozornenie
  assert.equal(classifyNotice("Oznámenie súdu súvisiace so zrušením spoločnosti (družstva) a dodatočnou likvidáciou").severity, "critical");
  assert.equal(classifyNotice("Upovedomenia a výzvy exekútorov").label, "exekúcia (upovedomenie / výzva exekútora)");
  assert.equal(classifyNotice("Upovedomenia a výzvy exekútorov").severity, "warning");
  const xml = `<?xml version="1.0"?><vydanie><cisloVydania>190/2026</cisloVydania><datumVydania>2026-10-02</datumVydania>
    <oznamenie><typ>Konkurzy a reštrukturalizácie</typ><znacka>K012345</znacka><obchodneMeno>Zlá firma s.r.o.</obchodneMeno><ico>12345678</ico><text>Uznesenie o vyhlásení konkurzu.</text></oznamenie>
    <oznamenie><typ>Účtovné závierky</typ><znacka>Z999</znacka><obchodneMeno>Dobrá firma a.s.</obchodneMeno><ico>47244895</ico><datumZverejnenia>2026-10-02</datumZverejnenia></oznamenie>
    <oznamenie><typ>Dražby</typ><ico>12345678</ico><text>Oznámenie o dobrovoľnej dražbe 20261002.</text></oznamenie>
  </vydanie>`;
  const parsed = parseOvXml(xml);
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed.map((p) => p.ico), ["12345678", "47244895", "12345678"], "dátum 20261002 sa nepovažuje za IČO");
  assert.equal(parsed[0].notice.issue, "190/2026");
  assert.equal(parsed[0].notice.date, "2026-10-02");
  const r = await importOvXml(xml, "test");
  assert.equal(r.added, 3);
  assert.equal((await importOvXml(xml, "test")).added, 0, "opakovaný import nič nepridá");
  const ctx = (ico: string): Ctx => ({ ico, profile: { ico } as any, rpoDone: Promise.resolve(), dicReady: Promise.resolve(), resolveDic: () => undefined });
  const bad = await checkOv(ctx("12345678"));
  assert.equal(bad!.status, "critical");
  assert.ok(bad!.findings.some((f) => /konkurz/.test(f.text)));
  assert.equal(bad!.findings.filter((f) => f.penalty > 0).length, 2, "konkurz + dražba");
  const good = await checkOv(ctx("47244895"));
  assert.equal(good!.status, "ok", "závierka v OV nie je negatívny nález");
  const none = await checkOv(ctx("99999999"));
  assert.equal(none!.status, "ok");
  assert.match(none!.summary, /Bez oznámenia/);

  console.log("OK – testy registrov bez API a Obchodného vestníka prešli.");
}
main().catch((e) => { console.error(e); process.exit(1); });

// VšZP: výsledková tabuľka bez IČO – vyhodnotenie podľa dátových riadkov / hlásenia
{
  const { judgeFor } = require("../lib/sources/public");
  const page = (body: string) => `<html><form><input name="nazov" value="31322832"></form><h3>Zamestnávatelia a SZČO</h3>${body}</html>`;
  const empty = page(`<table><tr><th>Obchodné meno</th><th>Obec</th><th>Ulica</th><th>PSČ</th><th>Pohľadávka</th><th>Typ platiteľa</th></tr></table><p>Nenašli sa žiadne záznamy.</p>`);
  assert.equal(judgeFor("vszp", empty, ["31322832"]).verdict, "clean");
  const hit = page(`<table><tr><th>Obchodné meno</th><th>Obec</th><th>Ulica</th><th>PSČ</th><th>Pohľadávka</th><th>Typ platiteľa</th></tr><tr><td>Zlá firma s.r.o.</td><td>Košice</td><td>Hlavná 1</td><td>04001</td><td>1 250,30 €</td><td>Zamestnávateľ</td></tr></table>`);
  const j = judgeFor("vszp", hit, ["31322832"]);
  assert.equal(j.verdict, "found");
  assert.match(j.rows[0], /1 250,30/);
  const noEcho = `<html><table><tr><th>Obchodné meno</th><th>Pohľadávka</th></tr></table><p>Nenašli sa žiadne záznamy.</p></html>`;
  assert.equal(judgeFor("vszp", noEcho, ["31322832"]).verdict, "unknown", "bez ozveny dopytu nie je výsledok platný");
  console.log("OK – VšZP tabuľka.");
}

// Union (JSON API) a ÚVO (globálne vyhľadávanie)
{
  const { judgeFor } = require("../lib/sources/public");
  assert.equal(judgeFor("union", JSON.stringify({ data: [], totalPages: 0, totalRows: 0 }), ["31322832"]).verdict, "clean");
  const hit = judgeFor("union", JSON.stringify({ data: [{ rplNazov: "Zlá firma s.r.o.", rplIco: "31322832", suma: 812.4, typZs: "N", obec: "Nitra" }], totalRows: 1 }), ["31322832"]);
  assert.equal(hit.verdict, "found");
  assert.match(hit.rows[0], /812.4/);
  assert.equal(judgeFor("union", JSON.stringify({ data: [{ rplNazov: "Iná", rplIco: "11111111" }], totalRows: 5000 }), ["31322832"]).verdict, "unknown", "nefunkčný filter nie je bez záznamu");
  const uvoPage = (body: string) => `<html><input name="globalSearch" value="31322832"><main><h1>Globálne vyhľadávanie</h1>${body}</main></html>`;
  assert.equal(judgeFor("uvo", uvoPage(`<p>0 záznamov</p>`), ["31322832"]).verdict, "clean");
  // meno osoby len zakódované v adrese stránky = potvrdený dopyt; hlásenie bez potvrdenia hľadaného mena sa nepočíta ako „bez záznamu“
  assert.equal(judgeFor("uvo", uvoPage(`<a href="?globalSearch=J%C3%A1n%20Nov%C3%A1k">x</a><p>Zadaný výraz nebol nájdený.</p>`), ["Ján Novák"]).verdict, "clean");
  assert.equal(judgeFor("uvo", uvoPage(`<p>Zadaný výraz nebol nájdený.</p>`), ["Ján Novák"]).verdict, "unknown");
  // dôvod neúspechu ukazuje dopyt podľa IČO, nie doplnkový dopyt podľa mena osoby
  assert.match(failReason([{ url: "u", ms: 14000, error: "timeout", excerpt: "", verdict: "unknown" }, { url: "p", ms: 900, status: 200, excerpt: "", verdict: "unknown", person: "Ján Novák", info: "podľa mena osoby: Ján Novák" }] as any), /^podľa IČO: timeout/);
  // ÚVO 10/2026: prázdny výsledok = „Zadaný výraz nebol nájdený.“ (bez počtu záznamov)
  assert.equal(judgeFor("uvo", uvoPage(`<form><input name="globalSearch" value="31322832"></form><p>Zadaný výraz nebol nájdený.</p>`), ["31322832"]).verdict, "clean");
  assert.equal(judgeFor("uvo", `<html><body><input name="globalSearch" value="SLOVNAFT, a.s."><main><p>Zadaný výraz nebol nájdený.</p></main><footer>IČO: 31797903</footer></body></html>`, ["31322832"]).verdict, "unknown", "hľadanie podľa názvu bez IČO v odpovedi sa nepočíta – pokračuje sa podľa IČO");
  assert.equal(judgeFor("uvo", uvoPage(`<p>1 záznamov</p><div>Zlá firma s.r.o. Osoba so zákazom IČO 31322832 Zákaz účasti do 12.05.2027</div>`), ["31322832"]).verdict, "found");
  assert.equal(judgeFor("uvo", uvoPage(`<p>3 záznamov</p><div>SLOVNAFT, a.s. Hospodársky subjekt IČO 31322832 Platnosť zápisu</div>`), ["31322832"]).verdict, "unknown", "zápis v inom registri nie je zákaz");
  console.log("OK – Union API a ÚVO.");

  // Union cez prehliadač (skript): vyhodnotenie snímky portálu podľa tabuľky s IČO
  const head = ["Priezvisko a meno / Názov", "IČO", "Pohľadávka", "Nárok na ZS", "Adresa", "Námietka"];
  const snapBase = { url: "https://portal.unionzp.sk/pub/dlznici", title: "Union", elements: [], truncated: false };
  const found = judgeUnion({ ...snapBase, text: "… 1–1 z 1", tables: [[head, ["Dlžník s.r.o.", "12345678", "3881.68", "Neodkladná", "Trnava", "Námietka"]]] }, "12345678");
  assert.equal(found.verdict, "found");
  assert.ok(found.rows[0].includes("3881.68"));
  const clean = judgeUnion({ ...snapBase, text: "Zoznam dlžníkov … Žiadne záznamy 0 z 0", tables: [[head]] }, "31322832");
  assert.equal(clean.verdict, "clean");
  // nezmenený úvodný zoznam (81934 záznamov) sa za „bez záznamu“ nepovažuje
  const initial = judgeUnion({ ...snapBase, text: "Zadajte priezvisko, IČO … 1–10 z 81934", tables: [[head, ["GUMAN KRISTIÁN", "", "408.91", "Neodkladná", "Sačurov", "Námietka"]]] }, "31322832");
  assert.equal(initial.verdict, "unknown");
  console.log("OK – Union cez prehliadač (skript).");

  // Obchodný vestník cez prehliadač: tabuľka zverejnených formulárov → triedenie oznámení
  const ovHead = ["#", "Typ podania", "Dátum", "Kapitola", "Subjekt", "Číslo OV"];
  const ovBase = { url: "https://obchodnyvestnik.justice.gov.sk/x", title: "OV", elements: [], truncated: false, text: "Dátum zverejnenia: od 04.10.2023 do 04.10.2026; IČO: 31322832" };
  const ovClean = judgeOv({ ...ovBase, tables: [[ovHead, ["1", "Podanie Obchodného registra", "13.07.2026", "Obchodný register", "SLOVNAFT, a.s.", "133/2026"], ["2", "Účtovná závierka", "24.06.2024", "Účtovné závierky", "SLOVNAFT, a.s.", "121/2024"]]] }, "31322832");
  assert.equal(ovClean.verdict, "clean");
  const ovFound = judgeOv({ ...ovBase, tables: [[ovHead, ["1", "Oznámenie o vstupe do likvidácie", "01.02.2025", "Likvidácie", "Firma s.r.o.", "22/2025"], ["2", "Podanie Obchodného registra", "13.07.2026", "Obchodný register", "Firma s.r.o.", "133/2026"]]] }, "11111111");
  assert.equal(ovFound.verdict, "found");
  assert.ok(ovFound.rows[0].startsWith("likvidácia:"));
  // všetky negatívne oznámenia, nie len prvé (SUPERQUAD: exekútor + súd o zrušení)
  const ovMulti = judgeOv({ ...ovBase, tables: [[ovHead, ["1", "Upovedomenia a výzvy exekútorov", "11.09.2026", "Upovedomenia a výzvy exekútorov", "JUDr. Peter Kuna (SUPERQUAD SLOVAKIA s.r.o.)", "177/2026"], ["2", "Podanie Obchodného registra", "16.01.2026", "Obchodný register", "SUPERQUAD SLOVAKIA s.r.o.", "10/2026"], ["3", "Oznámenie súdu súvisiace so zrušením spoločnosti (družstva) a dodatočnou likvidáciou", "26.09.2025", "Oznámenia súdov súvisiace so zrušením spoločnosti (družstva) a dodatočnou likvidáciou", "SUPERQUAD SLOVAKIA s.r.o.", "185/2025"]]] }, "50565516");
  assert.equal(ovMulti.verdict, "found");
  assert.equal(ovMulti.rows.length, 2);
  assert.match(ovMulti.rows[0], /^exekúcia .*11\.09\.2026/);
  assert.match(ovMulti.rows[1], /^likvidácia: Oznámenie súdu .*26\.09\.2025/);
  const ovEmpty = judgeOv({ ...ovBase, text: "IČO: 31322832 – Neboli nájdené žiadne záznamy.", tables: [] }, "31322832");
  assert.equal(ovEmpty.verdict, "clean");
  assert.equal(judgeOv({ ...ovBase, text: "úvodná stránka", tables: [] }, "31322832").verdict, "unknown");
  console.log("OK – Obchodný vestník cez prehliadač (triedenie oznámení).");

  // Dôkaz „bez záznamu“ začína hlásením registra (VšZP: hlavička tabuľky pred hlásením sa nezobrazuje namiesto neho)
  const vszpHtml = `<form><input value="31322832"></form><p>Čo robiť, ak ste dlžníkom</p><table><tr><th>Obchodné meno</th><th>Obec</th><th>Ulica</th><th>PSČ</th><th>Pohľadávka</th><th>Typ platiteľa</th><th>Rozsah poskytovanej ZS</th></tr></table><p>Nenašli sa žiadne záznamy.</p>`;
  const vz = judge(vszpHtml, ["31322832"]);
  assert.equal(vz.verdict, "clean");
  assert.match(vz.evidence || "", /^.{0,40}nenasli sa ziadne zaznamy/);

  // Union: osem pokusov API s 401 sa v zázname vyhľadávania zlúči do jedného riadku; prehliadač ostáva samostatne
  const ctx = { ico: "31322832", profile: { ico: "31322832", name: "Firma s.r.o." } } as any;
  const attempts = ["searchText", "text", "hladanyText"].map((k) => ({ url: "https://portal.unionzp.sk/api/x?y=1", status: 401, ms: 10, excerpt: "", verdict: "unknown" as const, info: `pole ${k}` }));
  const log = searchFromOutcome("union", ctx, { result: "clean", rows: [], attempts: [...attempts, { url: "https://portal.unionzp.sk/pub/dlznici", ms: 5000, excerpt: "", verdict: "clean" as const, info: "prehliadač na serveri (skript)", searched: { query: "31322832", returned: 0, matched: 0, note: "portál hlási „0–0 z 0“" } }] });
  assert.equal(log[0].queries.length, 2);
  assert.match(log[0].queries[0].note || "", /3 polia: searchText, text, hladanyText.*HTTP 401/);
  assert.equal(log[0].queries[1].returned, 0);

  // Výška nedoplatku zo záznamu FS – podľa názvu stĺpca alebo jediná suma s desatinami (PSČ sa nepočíta)
  assert.equal(debtAmount({ nazov_subjektu: "HZ Stavby s.r.o.", obec: "Ivanka pri Nitre", psc: "95112", ulica: "Gergeľova 423/11", dan: "206971.18" }), "206 971,18");
  assert.equal(debtAmount({ nazov_subjektu: "X", psc: "95112", nedoplatok_eur: 1500 }), "1 500,00");
  assert.equal(debtAmount({ nazov_subjektu: "X", psc: "95112", obec: "Y", hodnota: "12 345,67 €" }), "12 345,67");
  assert.equal(debtAmount({ nazov_subjektu: "X", psc: "95112", obec: "Y", x1: "206971.18" }), "206 971,18", "jediná číselná hodnota s desatinami");
  assert.equal(debtAmount({ nazov_subjektu: "X", psc: "95112", obec: "Y" }), undefined);

  // Médiá: osoby z RPO bez právnických osôb; materská firma ako firma; kontext „advokát“ len pri advokátskej kancelárii
  const prof = { ico: "1", name: "HZ Stavby s.r.o.", mainActivity: "Výstavba budov", statutory: [{ name: "Martin Otáhal", role: "konateľ" }], owners: [{ name: "MAOTA s.r.o.", role: "spoločník" }, { name: "Ing. Peter Sas", role: "spoločník" }] } as any;
  assert.deepEqual(people(prof), ["Martin Otáhal", "Peter Sas"]);
  assert.deepEqual(ownerFirms(prof), ["MAOTA"]);
  assert.equal(professionOf(prof), "konateľ");
  assert.equal(professionOf({ ico: "1", name: "URBAN & PARTNERS s.r.o., advokátska kancelária" } as any), "advokát");
  console.log("OK – dôkaz hlásenia, zlúčenie pokusov Union, výška nedoplatku, osoby pre médiá.");

  // „Overiť v zdroji“: čo sa skopíruje do schránky a kam to vložiť
  const base = { category: "tax", name: "", source: "", sourceUrl: "", status: "ok", summary: "", findings: [], checkedAt: "", durationMs: 0, automated: true } as any;
  assert.deepEqual(verifyTerm({ ...base, id: "fs-debtors" }, "50790030", "HZ Stavby s.r.o."), { term: "HZ Stavby s.r.o.", where: "Finančná správa – Zoznam daňových dlžníkov: pole „Názov subjektu“ (zoznam nemá IČO)" });
  const dq = verifyTerm({ ...base, id: "diskv", search: [{ dataset: "d", rule: "", queries: [{ by: "IČO", value: "50790030", returned: 0, matched: 0 }, { by: "priezviska štatutára", value: "Otáhal", returned: 0, matched: 0 }, { by: "priezviska bývalého štatutára", value: "Novák", returned: 0, matched: 0 }] }] }, "50790030");
  assert.equal(dq?.term, "Otáhal");
  assert.match(dq!.where, /postupne: Otáhal, Novák/);
  assert.equal(verifyTerm({ ...base, id: "vszp" }, "50790030")?.term, "50790030");
  assert.equal(verifyTerm({ ...base, id: "news" }, "50790030"), null);
  console.log("OK – Overiť v zdroji: výraz do schránky a pokyn.");

  // Exekúcie – odpoveď aplikácie poverení (JSON): počet + záznamy s IČO; prázdny výsledok; neúplný zoznam bez IČO
  const exFound = judgeExekJson(JSON.stringify({ numFound: 1, povereniaList: [{ povinny: "SUPERQUAD SLOVAKIA s.r.o.", ico: "50565516", exekutor: "JUDr. Peter Kuna", spisovaZnacka: "6Er/123/2025" }] }), "50565516")!;
  assert.equal(exFound.verdict, "found");
  assert.equal(exFound.rows[0], "Poverenie – sp. zn. 6Er/123/2025 – exekútor JUDr. Peter Kuna – povinný SUPERQUAD SLOVAKIA s.r.o.");
  assert.equal(judgeExekJson(JSON.stringify({ numFound: 0, povereniaList: [] }), "50565516")!.verdict, "clean");
  assert.equal(judgeExekJson(JSON.stringify({ totalElements: 3, content: [{ ico: "11111111" }, { ico: "22222222" }, { ico: "33333333" }] }), "50565516")!.verdict, "clean", "celý zoznam prečítaný, bez IČO");
  assert.equal(judgeExekJson(JSON.stringify({ numFound: 500, povereniaList: [{ ico: "11111111" }] }), "50565516")!.verdict, "unknown", "neúplný zoznam bez IČO nie je „bez záznamu“");
  assert.equal(judgeExekJson("<html>…</html>", "50565516"), null);
  assert.equal(describePoverenie({ datumPoverenia: "2025-09-11T00:00:00", datumZverejnenia: "2025-09-21T00:00:00", ecli: "ECLI:SK:OSBB:2025:6125379141.1", typ: "PRAVNICKA_OSOBA", nazov: "SUPERQUAD SLOVAKIA s.r.o.", ulica: "Agátová 3406/7A", mesto: "Bratislava - mestská časť Dúbravka", psc: "84101", ico: "50565516" }), "Poverenie z 11. 9. 2025 (zverejnené 21. 9. 2025) – ECLI:SK:OSBB:2025:6125379141.1 – povinný SUPERQUAD SLOVAKIA s.r.o., Agátová 3406/7A, 84101 Bratislava - mestská časť Dúbravka");
  console.log("OK – exekúcie: vyhodnotenie odpovede aplikácie poverení.");

  // ÚVO: popri IČO aj mená osôb (štatutári, spoločníci – FO); zhoda mena = možná zhoda (upozornenie, strop S výhradou), nie nález
  (async () => {
    const real = globalThis.fetch;
    const page = (q: string, body: string) => new Response(`<html><input name="globalSearch" value="${q}"><main><h1>Globálne vyhľadávanie</h1>${body}</main></html>`, { headers: { "content-type": "text/html" } });
    globalThis.fetch = (async (input: any) => {
      const u = new URL(String(input));
      if (u.host !== "www.uvo.gov.sk") return new Response("x", { status: 404 });
      const q = u.searchParams.get("globalSearch") || "";
      if (q === "31322832") return page(q, "<p>Zadaný výraz nebol nájdený.</p>");
      if (q === "Ján Novák") return page(q, "<p>1 záznamov</p><div>Ján Novák Osoba so zákazom IČO 40000001 Zákaz účasti do 12.05.2027</div>");
      return page(q, "<p>Zadaný výraz nebol nájdený.</p>");
    }) as typeof fetch;
    const uctx = { ico: "31322832", profile: { ico: "31322832", name: "Firma s.r.o.", statutory: [{ name: "Ing. Ján Novák", role: "konateľ" }, { name: "Mária Kováčová", role: "konateľ" }], owners: [{ name: "MAOTA s.r.o.", role: "spoločník" }] } } as any;
    const u = await queryPublicRegister("uvo", uctx);
    globalThis.fetch = real;
    assert.ok(u.check, "ÚVO rozhodlo");
    assert.equal(u.check!.status, "warning");
    assert.match(u.check!.summary, /^Subjekt v zozname nie je \(vyhľadané podľa IČO\).*Podľa mien osôb \(Ján Novák, Mária Kováčová\): možná zhoda – Ján Novák/);
    assert.equal(u.check!.findings[0].cap, "caution");
    assert.ok(u.check!.findings[0].ask);
    const byPerson = u.check!.search![0].queries.filter((q) => q.by === "mena osoby");
    assert.equal(byPerson.length, 2, "dve osoby (firma-vlastník sa nehľadá)");
    assert.equal(byPerson[0].matched, 1);
    assert.equal(byPerson[1].returned, 0);
    console.log("OK – ÚVO podľa mien osôb (možná zhoda).");
  })().catch((e) => { console.error(e); process.exit(1); });
}
