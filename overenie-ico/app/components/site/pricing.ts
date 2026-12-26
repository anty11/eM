/**
 * Jednorazové ceny overení (bez DPH) – zdieľané webom (cenník) a objednávkou. Návrh z 21. 12. 2026; predplatné a kredity
 * podľa dohody. Zmena ceny = zmena tu (a v obchodných podmienkach).
 */
export const ONE_OFF_PRICES = [
  { key: "aml", name: "AML overenie klienta", price: 9.9, note: "firma alebo fyzická osoba: sankčné zoznamy, PEP, koneční užívatelia výhod, hodnotenie rizika, záznam podľa § 10 a § 19 zákona č. 297/2008 Z. z." },
  { key: "partner", name: "Preverenie obchodného partnera", price: 14.9, note: "17 registrov a zdrojov, skóre, kľúčové otázky, protokol s pečaťou" },
  { key: "complete", name: "Kompletné preverenie", price: 19.9, note: "preverenie partnera aj AML overenie v jednom" },
] as const;

export const eur = (n: number) => `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Balíky na zmluvu (cena po dohode podľa rozsahu). Komunikácia s advokátom nie je v cene – účtuje sa podľa hodinovej sadzby advokáta. */
export const PACKAGES = {
  zakladny: {
    name: "Základný",
    lead: "Pravidelné preverovanie dodávateľov a odberateľov s protokolom.",
    items: [
      "Preverenie partnerov – 10 automatických zdrojov, skóre a kľúčové otázky",
      "AML overovanie klientov – sankcie, PEP, KUV, riziko",
      "Indikátory rizika a overenie IBAN v zozname Finančnej správy",
      "Dvojstranový PDF protokol s pečaťou a overovacou stránkou",
      "Databáza preverení s pripomienkou po 180 dňoch",
      "Poverení zamestnanci s vlastným prihlásením",
    ],
  },
  rozsirene: {
    name: "Rozšírený",
    lead: "Všetko zo základného balíka a navyše:",
    items: [
      "Neverejné registre so zápisom výsledku do skóre",
      "Spätné preverenie k dátumu začiatku spolupráce",
      "Úvodné školenie poverených zamestnancov",
      "Strážca – opakovaná kontrola partnerov (dlžníci a sankcie denne, register mesačne)",
      "Prednostný kontakt na advokáta pri rizikovom náleze – podľa hodinovej sadzby",
    ],
  },
} as const;

/** Doplnky k balíkom za osobitný poplatok (cena na vyžiadanie). */
export const ADDONS: { name: string; text: string; only?: string }[] = [
  { name: "Program vlastnej činnosti a AML agenda", text: "Program vlastnej činnosti podľa šablóny, určená osoba, evidencia školení a interné hlásenia neobvyklých operácií v aplikácii." },
  { name: "Prioritná podpora", text: "Odpoveď prednostne v pracovný deň, telefonický kontakt a pomoc pri nastavení postupov.", only: "k rozšírenému balíku" },
];

export const LAWYER_FEE_NOTE = "Komunikácia s advokátom nie je v cene balíka. Účtuje sa osobitne podľa hodinovej sadzby advokáta dohodnutej v zmluve.";
