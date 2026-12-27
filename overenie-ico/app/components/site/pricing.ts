/**
 * Jednorazové ceny overení (bez DPH) – zdieľané webom (cenník) a objednávkou. Návrh z 21. 12. 2026; predplatné a kredity
 * podľa dohody. Zmena ceny = zmena tu (a v obchodných podmienkach).
 */
export const ONE_OFF_PRICES = [
  { key: "aml", name: "AML overenie klienta", price: 9.9, note: "firma alebo fyzická osoba: sankčné zoznamy, PEP, koneční užívatelia výhod, hodnotenie rizika, záznam podľa § 10 a § 19 zákona č. 297/2008 Z. z." },
  { key: "partner", name: "Preverenie obchodného partnera", price: 14.9, note: "21 registrov a zdrojov, skóre, kľúčové otázky, protokol s pečaťou" },
  { key: "complete", name: "Kompletné preverenie", price: 19.9, note: "preverenie partnera aj AML overenie v jednom" },
] as const;

export const eur = (n: number) => `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Balíky na zmluvu – schválené 27. 12. 2026 (dokument „Obozretne – balíky, ceny a úhrady“). Ceny mesačne bez DPH. */
export interface Tier {
  key: "start" | "pro" | "premium";
  name: string;
  lead: string;
  /** cena za mesiac; pri Štarte podľa počtu preverení */
  variants: { checks: number | "neobmedzene"; price: number; over?: number }[];
  users: number;
  items: string[];
  note?: string;
}
export const TIERS: Tier[] = [
  {
    key: "start",
    name: "Štart",
    lead: "Pravidelné preverovanie partnerov s klientskou sekciou.",
    variants: [
      { checks: 10, price: 39, over: 4.9 },
      { checks: 25, price: 79, over: 3.9 },
      { checks: 50, price: 129, over: 2.9 },
    ],
    users: 2,
    items: [
      "21 registrov a zdrojov, skóre, kľúčové otázky a protokol s pečaťou",
      "Klientska sekcia, koncepty a databáza preverení",
      "Pripomienka opätovného preverenia po 180 dňoch",
      "Overenie IBAN partnera a indikátory rizika obchodu",
    ],
  },
  {
    key: "pro",
    name: "Pro",
    lead: "Štart a navyše nástroje pre firmy s viacerými partnermi:",
    variants: [{ checks: 100, price: 249, over: 2.5 }],
    users: 5,
    items: [
      "Strážca – opakovaná kontrola partnerov (dlžníci a sankcie denne, register mesačne)",
      "Spätné preverenie k dátumu začiatku spolupráce",
      "Hromadné preverenie zoznamu partnerov z Excelu a export do Excelu (pripravujeme)",
      "Zľava na školenia",
    ],
  },
  {
    key: "premium",
    name: "Premium",
    lead: "Všetko v jednom – Pro, AML a školenie:",
    variants: [{ checks: "neobmedzene", price: 449 }],
    users: 10,
    items: [
      "Neobmedzený počet preverení (primerané používanie pre vlastnú firmu)",
      "AML overovanie klientov a AML podklady (program vlastnej činnosti) v cene",
      "Jedno školenie ročne v cene – Obozretne, AML alebo oboje",
      "Prednostný kontakt na advokáta pri rizikovom náleze",
      "Prioritná podpora",
    ],
    note: "Viazanosť 6 mesiacov. Pri skoršom zrušení sa školenie doplatí podľa cien pre Pro.",
  },
];

/** AML – overovanie klientov mesačne; podklady jednorazovo. */
export const AML_PLANS: { key: string; name: string; price: string; text: string }[] = [
  { key: "aml-5", name: "AML 5", price: "29 € mesačne", text: "5 AML overení mesačne, 2 používatelia – pre menšie kancelárie" },
  { key: "aml-20", name: "AML 20", price: "49 € mesačne", text: "20 AML overení mesačne, 2 používatelia" },
  { key: "aml-addon", name: "AML k balíku Štart alebo Pro", price: "+39 € mesačne", text: "20 AML overení mesačne" },
  { key: "aml-docs", name: "AML podklady", price: "199 € jednorazovo", text: "program vlastnej činnosti vyplnený údajmi vašej firmy, hodnotenie rizík, určená osoba" },
];
export const AML_INCLUDES = "Identifikácia klienta, koneční užívatelia výhod, sankcie, PEP, hodnotenie rizika, dotazník klienta, záznam na 5 rokov, evidencia interných hlásení a školení. AML overenie nad limit 1,90 €. Program vlastnej činnosti aktualizujeme pri zmene zákona v rámci predplatného; v prípade potreby ho právne prispôsobia aj advokáti podľa svojej hodinovej sadzby.";

/** Školenia – vždy osoba s právnickým vzdelaním; Bratislavský kraj alebo online. */
export const TRAININGS: { name: string; length: string; alone: number; start: number; pro: number; premium: string }[] = [
  { name: "Obozretne – preverovanie partnerov", length: "60 min", alone: 399, start: 299, pro: 199, premium: "jedno ročne v cene" },
  { name: "AML – povinnosti povinnej osoby", length: "60 min", alone: 399, start: 299, pro: 199, premium: "jedno ročne v cene" },
  { name: "Oboje", length: "90 min", alone: 599, start: 449, pro: 299, premium: "v cene namiesto jedného" },
];

export const BILLING_NOTE = "Ceny sú bez DPH. Pri ročnej platbe vopred 2 mesiace zadarmo. Cenu jednorazového overenia odpočítame z prvej faktúry, ak do 30 dní objednáte balík.";

export const LAWYER_FEE_NOTE = "Komunikácia s advokátom nie je v cene balíka. Účtuje sa osobitne podľa hodinovej sadzby advokáta dohodnutej v zmluve.";
