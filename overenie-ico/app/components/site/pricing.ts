/**
 * Jednorazové ceny overení (bez DPH) – zdieľané webom (cenník) a objednávkou. Návrh z 21. 12. 2026; predplatné a kredity
 * podľa dohody. Zmena ceny = zmena tu (a v obchodných podmienkach).
 */
export const ONE_OFF_PRICES = [
  { key: "aml", name: "AML overenie klienta", price: 9.9, note: "firma alebo fyzická osoba: sankčné zoznamy, PEP, koneční užívatelia výhod, hodnotenie rizika, záznam podľa § 10 a § 19" },
  { key: "partner", name: "Preverenie obchodného partnera", price: 14.9, note: "17 registrov a zdrojov, skóre, kľúčové otázky, protokol s pečaťou" },
  { key: "complete", name: "Kompletné preverenie", price: 19.9, note: "preverenie partnera aj AML overenie v jednom" },
] as const;

export const eur = (n: number) => `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
