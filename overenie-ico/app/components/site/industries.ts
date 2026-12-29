/**
 * Stránky pre odvetvia (/pre/[odvetvie]) – texty pre vyhľadávače a reklamu mierenú na odvetvie. Právne tvrdenia sú zhodné s
 * Právnym základom a testom povinnej osoby (§ 5 zákona č. 297/2008 Z. z. v znení od 1. 6. 2026); pred spustením ich skontroluje advokát.
 */
export interface Industry {
  slug: string;
  name: string;
  title: string;
  accent: string;
  lead: string;
  meta: string;
  aml?: string;
  pains: { title: string; text: string }[];
  does: string[];
  plan: { name: string; text: string; href: string };
  faq: { q: string; a: string }[];
}

export const INDUSTRIES: Industry[] = [
  {
    slug: "uctovnici",
    name: "Účtovníci a daňoví poradcovia",
    title: "AML aj preverenie partnerov",
    accent: "pre účtovnú kanceláriu.",
    lead: "Účtovník, audítor a daňový poradca sú povinné osoby podľa § 5 ods. 1 písm. h) AML zákona – podľa FSJ už tým, že činnosť majú zapísanú. Obozretne vám pripraví starostlivosť o klienta aj záznam pre kontrolu a vašim klientom pomôže preverovať ich dodávateľov.",
    meta: "AML pre účtovníkov a daňových poradcov: overenie klienta (sankcie, politicky exponované osoby – PEP, koneční užívatelia výhod), záznam na 5 rokov, program vlastnej činnosti a preverenie partnerov pre klientov.",
    aml: "§ 5 ods. 1 písm. h)",
    pains: [
      { title: "Každý nový klient je AML prípad", text: "Identifikácia, koneční užívatelia výhod, sankcie, politicky exponované osoby (PEP), účel vzťahu a hodnotenie rizika – a záznam, ktorý vydrží 5 rokov." },
      { title: "Kontrola FSJ chce dôkaz", text: "Nestačí, že klienta poznáte. Kontrola chce vidieť, kedy a ako ste ho overili a čo ste urobili pri zhode." },
      { title: "Klienti sa pýtajú na dodávateľov", text: "Pri ručení za DPH je otázka, čo podnikateľ o partnerovi vedel. Protokol s pečaťou je odpoveď, ktorú môžete klientom ponúknuť." },
    ],
    does: [
      "AML overenie klienta – sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby (PEP), koneční užívatelia výhod z RPVS a registrov",
      "Účel obchodu, pôvod prostriedkov a hodnotenie rizika podľa § 10 – § 12 v jednom zázname",
      "Záznam s pečaťou SHA-256 na 5 rokov, pripomienka opakovaného overenia podľa rizika",
      "Program vlastnej činnosti, evidencia školení a interných hlásení",
      "Preverenie partnerov pre vašich klientov s protokolom do spisu",
    ],
    plan: { name: "Balík AML 5 / AML 20 alebo Balík Štart + AML", text: "Malá kancelária vystačí s Balíkom AML 5 (29 € mesačne); ak preverujete aj dodávateľov klientov, Balík Štart s AML k balíku.", href: "/objednavka#poradca" },
    faq: [
      { q: "Som povinná osoba, aj keď účtovníctvo vediem len pár klientom?", a: "Podľa usmernenia FSJ zo 14. 10. 2026 zakladá postavenie povinnej osoby už oprávnenie (zápis predmetu podnikania), aj keď činnosť nevykonávate. Rozsah povinností sa však riadi rizikom – pri malej kancelárii je postup jednoduchší." },
      { q: "Musím mať program vlastnej činnosti?", a: "Áno, povinná osoba ho musí mať vypracovaný a aktualizovaný (§ 20 zákona č. 297/2008 Z. z.). Pripravíme ho z údajov vašej kancelárie v rámci AML podkladov." },
    ],
  },
  {
    slug: "advokati",
    name: "Advokáti a notári",
    title: "Starostlivosť o klienta",
    accent: "bez papierovania.",
    lead: "Advokát a notár sú povinné osoby podľa § 5 ods. 1 písm. j) pri službách týkajúcich sa nehnuteľností, správy majetku a účtov a zakladania alebo riadenia spoločností. Obozretne pripraví overenie klienta a záznam, vy sa venujete veci.",
    meta: "AML pre advokátov a notárov: overenie klienta pri prevode nehnuteľností, zakladaní spoločností a správe majetku – sankcie, politicky exponované osoby (PEP), koneční užívatelia výhod, záznam na 5 rokov.",
    aml: "§ 5 ods. 1 písm. j)",
    pains: [
      { title: "Prevody a zakladanie firiem", text: "Kúpa nehnuteľnosti, úschova, založenie s.r.o. – práve tieto služby zákon vymenúva a pri nich musíte klienta poznať." },
      { title: "Koneční užívatelia výhod", text: "Kto firmu naozaj ovláda, keď je spoločníkom iná firma alebo zahraničný subjekt? Aplikácia rozkreslí vlastnícku štruktúru." },
      { title: "Mlčanlivosť a hlásenie", text: "Interné hlásenie neobvyklej operácie a evidencia školení musia byť oddelené a preukázateľné." },
    ],
    does: [
      "Overenie klienta – fyzická osoba aj firma, sankcie, politicky exponované osoby (PEP), koneční užívatelia výhod",
      "Osoba konajúca v mene klienta (splnomocnenec, štatutár) preverená spolu s klientom",
      "Účel obchodu, pôvod prostriedkov a hodnotenie rizika podľa § 10 – § 12",
      "Záznam s pečaťou na 5 rokov, export všetkých údajov pre kanceláriu",
      "Preverenie protistrany zmluvy (dlhy, konkurzy, exekúcie, Obchodný vestník)",
    ],
    plan: { name: "Balík AML 20 alebo Balík Premium", text: "Kancelária s pravidelnými prevodmi alebo zakladaním firiem – Balík AML 20 (49 € mesačne); väčšia kancelária s preverovaním protistrán – Balík Premium.", href: "/objednavka#poradca" },
    faq: [
      { q: "Týka sa AML každej právnej služby?", a: "Nie. Zákon viaže povinnosti advokáta a notára na služby týkajúce sa finančných operácií – kúpa a predaj nehnuteľností alebo podniku, správa peňazí a majetku, účty, zakladanie a riadenie spoločností (§ 5 ods. 1 písm. j))." },
      { q: "Kde sú uložené údaje klientov?", a: "Na serveroch v EÚ, oddelene pre každú kanceláriu, prístup majú len vaši používatelia. Záznamy si môžete kedykoľvek stiahnuť." },
    ],
  },
  {
    slug: "realitky",
    name: "Realitné kancelárie",
    title: "AML pre realitné kancelárie:",
    accent: "predávajúci aj kupujúci.",
    lead: "Kto má oprávnenie sprostredkovať predaj, kúpu alebo prenájom nehnuteľností, je povinná osoba podľa § 5 ods. 1 písm. i) – pri prenájme od 10 000 € mesačne. Overte obe strany obchodu ešte pred podpisom rezervačnej zmluvy.",
    meta: "AML pre realitné kancelárie: overenie predávajúceho aj kupujúceho, pôvod prostriedkov, sankcie, politicky exponované osoby (PEP), záznam na 5 rokov a preverenie partnera na druhej strane.",
    aml: "§ 5 ods. 1 písm. i)",
    pains: [
      { title: "Dve strany, jeden obchod", text: "Overiť treba predávajúceho aj kupujúceho, často aj firmu, ktorá kupuje – a zistiť, odkiaľ sú peniaze." },
      { title: "Rýchle obchody", text: "Rezervácia za pár dní. Overenie musí byť hotové skôr, ako klient zaplatí zálohu." },
      { title: "Hotovosť a zahraničie", text: "Platba v hotovosti, zahraničný kupujúci alebo politicky exponovaná osoba (PEP) – signály, pri ktorých zákon chce zvýšenú starostlivosť." },
    ],
    does: [
      "AML overenie fyzickej osoby aj firmy do 20 sekúnd – sankcie, politicky exponované osoby (PEP), koneční užívatelia výhod",
      "Pôvod prostriedkov a hotovostné platby od 10 000 € zapísané pri každom obchode",
      "Preverenie partnera – firmy kupujúceho (dlhy, konkurzy, exekúcie, účtovné závierky)",
      "Záznam s pečaťou na 5 rokov ku každému obchodu",
      "Program vlastnej činnosti a evidencia školení maklérov",
    ],
    plan: { name: "Balík AML 20 alebo Balík Štart + AML", text: "Pre maklérov s viacerými obchodmi mesačne Balík AML 20 (49 € mesačne); ak preverujete aj firmy, Balík Štart s AML k balíku.", href: "/objednavka#poradca" },
    faq: [
      { q: "Musím overovať aj nájomcu?", a: "Pri sprostredkovaní prenájmu je realitná kancelária povinnou osobou len vtedy, ak mesačné nájomné dosahuje aspoň 10 000 € (§ 5 ods. 1 písm. i))." },
      { q: "Stačí kópia občianskeho preukazu?", a: "Nie. Identifikácia je len prvý krok – treba aj overenie v sankčných zoznamoch a v zozname politicky exponovaných osôb (PEP), účel obchodu, pri firme konečných užívateľov výhod a záznam o tom, čo ste zistili." },
    ],
  },
  {
    slug: "stavebnictvo",
    name: "Stavebníctvo a subdodávky",
    title: "Subdodávateľ, ktorý",
    accent: "dokončí zákazku.",
    lead: "Subdodávateľ v konkurze, s exekúciami alebo dlhmi voči poisťovniam je riziko pre termín aj pre peniaze. Preverte ho pred podpisom zmluvy o dielo a nechajte Strážcu sledovať stálych partnerov.",
    meta: "Preverenie subdodávateľov v stavebníctve: dlhy na daniach a poistnom, exekúcie, konkurzy, účtovné závierky, Strážca stálych partnerov a protokol pre kontrolu.",
    pains: [
      { title: "Zálohy a nedokončené diela", text: "Zaplatená záloha a subdodávateľ, ktorý zanikne alebo vstúpi do konkurzu. Signály bývajú v registroch mesiace vopred." },
      { title: "Reťazec subdodávok", text: "Pri viacerých úrovniach subdodávateľov rastie riziko, že niekto neodvádza dane a poistné." },
      { title: "Hotovosť od 10 000 €", text: "Kto prijme alebo zaplatí v hotovosti aspoň 10 000 €, má pri tom obchode AML povinnosti (§ 5 ods. 3)." },
    ],
    does: [
      "21 registrov a zdrojov naraz – dane, Sociálna poisťovňa, zdravotné poisťovne, exekúcie, konkurzy, závierky",
      "Skóre a kľúčové otázky – čo si s partnerom vyjasniť pred podpisom",
      "Strážca – denná kontrola dlžníkov a sankcií pri stálych partneroch, register mesačne",
      "Hromadné preverenie zoznamu subdodávateľov z Excelu",
      "Protokol s pečaťou SHA-256 k zmluve",
    ],
    plan: { name: "Balík Štart alebo Balík Pro", text: "Pár nových subdodávateľov mesačne – Balík Štart od 39 €; stáli partneri na sledovanie a zoznamy z Excelu – Balík Pro.", href: "/objednavka#poradca" },
    faq: [
      { q: "Ako často preverovať stálych subdodávateľov?", a: "Pri každej novej zmluve a priebežne – Strážca v balíku Pro kontroluje zoznamy dlžníkov a sankcie denne a obchodný register mesačne a upozorní na zmenu." },
      { q: "Pomôže protokol pri daňovej kontrole?", a: "Protokol s časom preverenia a výsledkami ukazuje, čo ste o partnerovi vedeli pred obchodom – presne na to sa kontrola pri ručení za DPH pýta." },
    ],
  },
];

export const industry = (slug: string) => INDUSTRIES.find((i) => i.slug === slug);
