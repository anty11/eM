import type { CategoryId, CheckResult } from "../types";

/** Automatické zdroje v poradí zobrazenia (zdieľané so serverom aj prehliadačom). */
export const META: Record<string, { name: string; category: CategoryId; source: string; sourceUrl: string }> = {
  rpo: { name: "Obchodný register / Register právnických osôb", category: "register", source: "Štatistický úrad SR – RPO", sourceUrl: "https://rpo.statistics.sk" },
  sanctions: { name: "Sankčné zoznamy (EÚ, OSN, USA, UK)", category: "aml", source: "Vlastný denný index oficiálnych zoznamov – EÚ (FSF), OSN, OFAC SDN, UK FCDO", sourceUrl: "https://www.sanctionsmap.eu" },
  pep: { name: "Politicky exponované osoby (PEP)", category: "aml", source: "Vlastný denný zoznam z Wikidata (CC0) – funkcie podľa § 6 zákona 297/2008, SK, susedné krajiny, EÚ, hlavy štátov", sourceUrl: "https://www.wikidata.org" },
  ruz: { name: "Register účtovných závierok", category: "financials", source: "Ministerstvo financií SR – registeruz.sk", sourceUrl: "https://www.registeruz.sk" },
  "fs-debtors": { name: "Zoznam daňových dlžníkov", category: "tax", source: "Finančná správa SR – OpenData", sourceUrl: "https://opendata.financnasprava.sk" },
  "fs-vat": { name: "Registrácia DPH a dôvody na zrušenie", category: "tax", source: "Finančná správa SR – OpenData", sourceUrl: "https://opendata.financnasprava.sk" },
  "fs-ids": { name: "Index daňovej spoľahlivosti", category: "tax", source: "Finančná správa SR – OpenData", sourceUrl: "https://opendata.financnasprava.sk" },
  "fs-dppo": { name: "Daňové priznanie k dani z príjmov", category: "tax", source: "Finančná správa SR – OpenData, Register účtovných závierok", sourceUrl: "https://opendata.financnasprava.sk" },
  socpoist: { name: "Dlžníci Sociálnej poisťovne", category: "insurance", source: "Sociálna poisťovňa – zoznam dlžníkov", sourceUrl: "https://www.socpoist.sk/nastroje-sluzby/zoznam-dlznikov" },
  insolvency: { name: "Register úpadcov a likvidácií (konkurz, reštrukturalizácia, likvidácia)", category: "insolvency", source: "Ministerstvo spravodlivosti SR – REPLIK", sourceUrl: "https://replik.justice.sk/ru-verejnost-web/" },
  convicted: { name: "Odsúdené právnické osoby", category: "insolvency", source: "Generálna prokuratúra SR – zoznam právoplatne odsúdených (otvorené údaje)", sourceUrl: "https://esluzby.genpro.gov.sk/zoznam-odsudenych-pravnickych-osob" },
  rpvs: { name: "Register partnerov verejného sektora", category: "public", source: "Ministerstvo spravodlivosti SR – RPVS", sourceUrl: "https://rpvs.gov.sk/rpvs" },
  news: { name: "Médiá a internet (PR, správy)", category: "media", source: "Google News, Bing News a Bing web (SK)", sourceUrl: "https://news.google.com" },
};

export const AUTO_ORDER = Object.keys(META);

/**
 * Konkrétna stránka zoznamu pre „Overiť v zdroji“, keď výsledok nepochádza z registra (chyba, záloha FirmAPI). Úvodná stránka
 * OpenData nie je vyhľadávanie – klient by zoznam nenašiel.
 */
const FSZ = "https://www.financnasprava.sk/sk/elektronicke-sluzby/verejne-sluzby/zoznamy";
export const VERIFY_URL: Record<string, string> = {
  "fs-debtors": `${FSZ}/zoznam-danovych-dlznikov`,
  "fs-vat": `${FSZ}/detail/_b6188880-e315-47f0-895d-a275008afcf2`,
  "fs-ids": `${FSZ}/detail/_3ae2281c-3b96-40d9-86c3-af1d00cfb1df`,
  "fs-dppo": `${FSZ}/detail/_b8ef7dea-48c9-4dfd-880b-a90e00e611f0`,
};

/** Zástupný výsledok počas overovania. */
export function pendingCheck(id: string): CheckResult {
  return { id, ...META[id], status: "pending", summary: "Overuje sa…", findings: [], checkedAt: new Date().toISOString(), durationMs: 0, automated: true };
}
