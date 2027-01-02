/**
 * Jednorazové ceny overení (bez DPH) – zdieľané webom (cenník) a objednávkou. Návrh z 21. 12. 2026; predplatné a kredity
 * podľa dohody. Zmena ceny = zmena tu (a v obchodných podmienkach).
 */
export const ONE_OFF_PRICES = [
  { key: "aml", name: "AML overenie klienta", price: 9.9, note: "firma alebo fyzická osoba: sankčné zoznamy, politicky exponované osoby (PEP), koneční užívatelia výhod, hodnotenie rizika, záznam podľa § 10 a § 19 zákona č. 297/2008 Z. z." },
  { key: "partner", name: "Preverenie partnera", price: 14.9, note: "21 registrov a zdrojov, skóre, kľúčové otázky, protokol s pečaťou" },
  { key: "complete", name: "Preverenie partnera + AML", price: 19.9, note: "preverenie partnera aj AML overenie v jednom" },
] as const;

export const eur = (n: number) => `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Balíky na zmluvu – schválené 27. 12. 2026 (dokument „Obozretne – balíky, ceny a úhrady“). Ceny mesačne bez DPH. */
export interface Tier {
  key: "start" | "plus" | "pro" | "premium";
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
      "Voliteľne dokúpite: Strážca (+19 € mesačne, do 25 partnerov) a spätné preverenie (+9,90 € mesačne)",
    ],
  },
  {
    key: "plus",
    name: "Plus",
    lead: "Všetko z Balíka Štart a navyše sledovanie stálych partnerov:",
    variants: [{ checks: 75, price: 179, over: 2.7 }],
    users: 3,
    items: [
      "Strážca v cene – sleduje do 50 stálych partnerov, raz mesačne prehľad",
      "Spätné preverenie k dátumu začiatku spolupráce",
    ],
  },
  {
    key: "pro",
    name: "Pro",
    lead: "Všetko z Balíka Plus a navyše nástroje pre firmy s viacerými partnermi:",
    variants: [{ checks: 100, price: 249, over: 2.5 }],
    users: 5,
    items: [
      "Strážca pre všetkých stálych partnerov (do 200)",
      "Hromadné preverenie zoznamu partnerov z Excelu a export do Excelu",
      "Smernica o preverovaní partnerov v cene",
      "Zľava na školenia",
    ],
  },
  {
    key: "premium",
    name: "Premium",
    lead: "Všetko v jednom – Balík Pro, AML a školenie:",
    variants: [{ checks: "neobmedzene", price: 499 }],
    users: 10,
    items: [
      "Neobmedzený počet preverení (primerané používanie pre vlastnú firmu)",
      "AML overovanie klientov a AML podklady (program vlastnej činnosti) v cene",
      "Školenie raz ročne v cene – preverovanie partnerov, AML alebo obe témy spolu v jednom 90-minútovom školení; nič nedoplácate",
      "Prednostný kontakt na advokáta pri rizikovom náleze",
      "Prioritná podpora",
    ],
    note: "Konečnú cenu určíme podľa vašich požiadaviek (počet používateľov, objem, AML, školenie) – pripravíme ponuku. Objednáte aj na jeden mesiac. Ak vyčerpáte školenie v cene a balík zrušíte skôr ako po 6 mesiacoch, školenie doplatíte podľa cien pre Balík Pro.",
  },
];

/** AML – overovanie klientov mesačne; podklady jednorazovo. */
export const AML_PLANS: { key: string; name: string; price: string; text: string }[] = [
  { key: "aml-5", name: "Balík AML 5", price: "29 € mesačne", text: "5 AML overení mesačne, 2\u00a0používatelia" },
  { key: "aml-20", name: "Balík AML 20", price: "49 € mesačne", text: "20 AML overení mesačne, 2\u00a0používatelia" },
  { key: "aml-addon", name: "AML ako doplnok", price: "+39 € mesačne", text: "doplnok k Balíku Štart, Plus alebo Pro – k preverovaniu partnerov pridá 20 AML overení mesačne" },
  { key: "aml-docs", name: "AML podklady", price: "199 € jednorazovo", text: "program vlastnej činnosti vyplnený údajmi vašej firmy, hodnotenie rizík, určená osoba" },
];
export const AML_INCLUDES = "Identifikácia klienta, koneční užívatelia výhod, sankcie, politicky exponované osoby (PEP), hodnotenie rizika, záznam na 5 rokov, evidencia interných hlásení a školení. AML overenie nad limit 2,90 € za každé overenie. V prípade potreby program právne prispôsobia aj advokáti podľa svojej hodinovej sadzby.";

/** Školenia – vždy osoba s právnickým vzdelaním; Bratislavský kraj alebo online. */
export const TRAININGS: { name: string; length: string; alone: number; start: number; pro: number; premium: string }[] = [
  { name: "Preverovanie partnerov", length: "60 min", alone: 399, start: 299, pro: 199, premium: "v cene" },
  { name: "AML – povinnosti povinnej osoby", length: "60 min", alone: 399, start: 299, pro: 199, premium: "v cene" },
  { name: "Obe školenia", length: "90 min", alone: 599, start: 449, pro: 299, premium: "v cene" },
];

/** Doplnky k Balíku Štart a AML balíkom (v Balíku Plus, Pro, Premium a na mieru sú Strážca a spätné preverenie v cene, smernica od Balíka Pro). */
export const ADDONS: { name: string; price: string; text: string }[] = [
  { name: "Strážca", price: "+19 € mesačne", text: "sleduje do 25 stálych partnerov – dlžníci a sankcie denne, register, DPH a konkurzy mesačne; pri zmene e-mail, raz mesačne prehľad aj bez zmien" },
  { name: "Spätné preverenie", price: "+9,90 € mesačne", text: "stav partnera k dátumu začiatku spolupráce – napríklad pri daňovej kontrole spätne k dátumu faktúry" },
  { name: "AML ako doplnok", price: "+39 € mesačne", text: "k Balíku Štart, Plus alebo Pro – k preverovaniu partnerov pridá 20 AML overení mesačne" },
  { name: "Smernica pre firmu", price: "49 € jednorazovo", text: "interná smernica o preverovaní partnerov s rozhodnutím vedenia – vyplníte, vytlačíte a podpíšete; od Balíka Pro v cene" },
];
export const BILLING_NOTE = "Ceny sú bez DPH. Ak zaplatíte balík na rok vopred, platíte len 10 mesiacov a 2 mesiace máte zadarmo (napr. Balík Pro 2 490 € namiesto 2 988 €); zmluva potom trvá najmenej do konca zaplateného roka. Cenu jednorazového overenia odpočítame z prvej faktúry, ak do 30 dní objednáte balík.";

export const LAWYER_FEE_NOTE = "Komunikácia s advokátom nie je v cene balíka. Účtuje sa osobitne podľa hodinovej sadzby advokáta dohodnutej v zmluve.";
