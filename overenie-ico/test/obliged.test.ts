/** Test „Som povinná osoba?“ – posúdenie predmetov podnikania (lib/obliged.ts). Spustenie: npm test */
import assert from "node:assert/strict";
import { classifyActivities } from "../lib/obliged";

const ids = (a: string[]) => [...new Set(classifyActivities(a).matches.map((m) => m.id))].sort();

assert.deepEqual(ids(["Vedenie účtovníctva", "Poradenská činnosť v oblasti daní – daňové poradenstvo"]), ["uct"]);
assert.deepEqual(ids(["Sprostredkovanie predaja, prenájmu a kúpy nehnuteľností (realitná činnosť)"]), ["real"]);
assert.deepEqual(ids(["Poskytovanie úverov alebo pôžičiek z vlastných zdrojov", "Finančný prenájom (leasing)"]), ["fin"]);
assert.deepEqual(ids(["Prevádzkovanie záložne", "Kúpa a predaj starožitností"]), ["art"]);
assert.deepEqual(ids(["Kuriérske služby", "Zasielateľstvo"]), ["kur"]);
assert.deepEqual(ids(["Poštové služby"]), ["post"]);
// ďalšie písmená § 5 ods. 1 (nielen právne profesie)
assert.deepEqual(ids(["Finančné sprostredkovanie v sektore poistenia alebo zaistenia"]), ["finsp"]);
assert.deepEqual(ids(["Poskytovanie investičných služieb"]), ["invest"]);
assert.deepEqual(ids(["Dražby mimo exekúcie"]), ["fin"]);
assert.deepEqual(ids(["Správca v konkurze a reštrukturalizácii"]), ["exek"]);
// organizačné a ekonomické poradenstvo: povinnou osobou len pri skutočnom výkone (FSJ, 14. 10. 2026)
const porad = classifyActivities(["Organizačné a ekonomické poradenstvo"]).matches[0];
assert.equal(porad.id, "porad");
assert.equal(porad.byPerformance, true);
assert.equal(classifyActivities(["Vedenie účtovníctva"]).matches[0].byPerformance, undefined, "účtovníctvo – stačí zápis");
assert.deepEqual(ids(["Poskytovanie sídla – virtuálne sídlo", "Správa majetku iných osôb"]), ["tcsp"]);
assert.deepEqual(ids(["Prevádzkovanie kurzových stávok"]), ["gamb"]);
assert.deepEqual(ids(["Výroba a predaj nábytku", "Sprostredkovateľská činnosť v oblasti obchodu, služieb, výroby", "Reklamné a marketingové služby", "Prenájom nehnuteľností spojený s poskytovaním iných než základných služieb"]), [], "bežné činnosti nie sú povinné");
const c = classifyActivities(["Kúpa tovaru na účely jeho predaja konečnému spotrebiteľovi (maloobchod)", "Predaj motorových vozidiel"]);
assert.equal(c.matches.length, 0);
assert.equal(c.cash.length, 2, "upozornenie na hotovosť");
assert.equal(classifyActivities(["Vedenie účtovníctva"]).matches[0].ref, "§ 5 ods. 1 písm. h)");
// advokátska s.r.o. má často jediný predmet „poskytovanie právnych služieb“ (LEXNERA Legal, 12/2026)
assert.deepEqual(ids(["Poskytovanie právnych služieb"]), ["adv"]);
const byName = classifyActivities(["Prenájom nehnuteľností bez poskytovania iných než základných služieb"], "LEXNERA Legal s. r. o.");
assert.equal(byName.matches[0]?.id, "adv", "advokátska kancelária podľa obchodného mena");
assert.match(byName.matches[0].activity, /^obchodné meno/);
assert.equal(classifyActivities(["Výroba nábytku"], "Taxi Bratislava s.r.o.").matches.length, 0, "Taxi nie je daňový poradca");
console.log("OK – test povinnej osoby: predmety podnikania → § 5 zákona č. 297/2008 Z. z.");
