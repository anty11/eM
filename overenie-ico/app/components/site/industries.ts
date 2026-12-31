/**
 * Stránky pre odvetvia (/pre/[odvetvie]) – texty pre vyhľadávače a reklamu mierenú na odvetvie. Právne tvrdenia sú zhodné s
 * Právnym základom a testom povinnej osoby (§ 5 zákona č. 297/2008 Z. z. v znení od 1. 6. 2026); pred spustením ich skontroluje advokát.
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
      { title: "Kontrola FSJ sa pýta na záznamy", text: "Nestačí, že klienta poznáte. Kontrola chce vidieť, kedy a ako ste ho overili a čo ste urobili pri zhode." },
      { title: "Klienti sa pýtajú na dodávateľov", text: "Pri ručení za DPH je otázka, čo podnikateľ o partnerovi vedel. Protokol s dátumom a pečaťou zaznamená, čo sa o ňom dalo zistiť z registrov." },
    ],
    does: [
      "AML overenie klienta – sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby (PEP), koneční užívatelia výhod z RPVS a registrov",
      "Účel obchodu, pôvod prostriedkov a hodnotenie rizika podľa § 10 – § 12 v jednom zázname",
      "Záznam s pečaťou SHA-256 na 5 rokov, pripomienka opakovaného overenia podľa rizika",
      "Program vlastnej činnosti, evidencia školení a interných hlásení",
      "Preverenie partnerov pre vašich klientov s protokolom do spisu",
    ],
    plan: { name: "Balík AML 5 / AML 20 alebo Balík Štart + AML", text: "Malá kancelária vystačí s Balíkom AML 5 (29 € mesačne); ak preverujete aj obchodných partnerov – dodávateľov aj odberateľov –, Balík Štart s AML ako doplnkom.", href: "/objednavka#poradca" },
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
    plan: { name: "Balík AML 20 alebo Balík Premium", text: "Kancelária s pravidelnými prevodmi alebo zakladaním firiem – Balík AML 20 (49 € mesačne); väčšia kancelária s preverovaním protistrán – Balík Premium.", href: "/objednavka#poradca" },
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
    lead: "Kto má oprávnenie sprostredkovať predaj, kúpu alebo prenájom nehnuteľností, je povinná osoba podľa § 5 ods. 1 písm. i) – pri prenájme od 10 000 € mesačne. Overte obe strany obchodu ešte pred podpisom rezervačnej zmluvy.",
    meta: "AML pre realitné kancelárie: overenie predávajúceho aj kupujúceho, pôvod prostriedkov, sankcie, politicky exponované osoby (PEP), záznam na 5 rokov a preverenie partnera na druhej strane.",
    aml: "§ 5 ods. 1 písm. i)",
    pains: [
      { title: "Dve strany, jeden obchod", text: "Overiť treba predávajúceho aj kupujúceho, často aj firmu, ktorá kupuje – a zistiť, odkiaľ sú peniaze." },
      { title: "Rýchle obchody", text: "Rezervácia za pár dní. Overenie musí byť hotové skôr, ako klient zaplatí zálohu." },
      { title: "Hotovosť a zahraničie", text: "Platba v hotovosti, zahraničný kupujúci alebo politicky exponovaná osoba (PEP) – signály, pri ktorých zákon chce zvýšenú starostlivosť." },
    ],
    does: [
      "AML overenie fyzickej osoby aj firmy do 20 sekúnd – sankcie, politicky exponované osoby (PEP), koneční užívatelia výhod",
      "Pôvod prostriedkov a hotovostné platby od 10 000 € zapísané pri každom obchode",
      "Preverenie partnera – firmy kupujúceho (dlhy, konkurzy, exekúcie, účtovné závierky)",
      "Záznam s pečaťou na 5 rokov ku každému obchodu",
      "Program vlastnej činnosti a evidencia školení maklérov",
    ],
    plan: { name: "Balík AML 20 alebo Balík Štart + AML", text: "Pre maklérov s viacerými obchodmi mesačne Balík AML 20 (49 € mesačne); ak preverujete aj firmy, Balík Štart s AML ako doplnkom.", href: "/objednavka#poradca" },
    faq: [
      { q: "Musím overovať aj nájomcu?", a: "Pri sprostredkovaní prenájmu je realitná kancelária povinnou osobou len vtedy, ak mesačné nájomné dosahuje aspoň 10 000 € (§ 5 ods. 1 písm. i))." },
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
      { title: "Hotovosť od 10 000 €", text: "Kto prijme alebo zaplatí v hotovosti aspoň 10 000 €, má pri tom obchode AML povinnosti (§ 5 ods. 3)." },
    ],
    does: [
      "21 registrov a zdrojov naraz – dane, Sociálna poisťovňa, zdravotné poisťovne, exekúcie, konkurzy, závierky",
      "Skóre a kľúčové otázky – čo si s partnerom vyjasniť pred podpisom",
      "Strážca – denná kontrola dlžníkov a sankcií pri stálych partneroch, register mesačne",
      "Hromadné preverenie zoznamu subdodávateľov z Excelu",
      "Protokol s pečaťou SHA-256 k zmluve",
    ],
    plan: { name: "Balík Štart, Plus alebo Pro", text: "Pár nových subdodávateľov mesačne – Balík Štart od 39 €; stáli partneri na sledovanie – Balík Plus so Strážcom; zoznamy z Excelu – Balík Pro.", href: "/objednavka#poradca" },
    faq: [
      { q: "Ako často preverovať stálych subdodávateľov?", a: "Pri každej novej zmluve a priebežne – Strážca v Balíku Plus a Pro kontroluje zoznamy dlžníkov a sankcie denne a obchodný register mesačne a upozorní na zmenu." },
      { q: "Pomôže protokol pri daňovej kontrole?", a: "Protokol s časom preverenia a výsledkami ukazuje, čo ste o partnerovi vedeli pred obchodom – presne na to sa kontrola pri ručení za DPH pýta." },
    ],
  },
  {
    slug: "obchod-s-hotovostou",
    name: "Predaj áut, strojov a luxusného tovaru",
    title: "Hotovosť od 10 000 €",
    accent: "a AML povinnosti.",
    lead: "Kto pri predaji auta, stroja, šperkov alebo iného tovaru prijme alebo zaplatí v hotovosti aspoň 10 000 €, je pri tom obchode povinnou osobou podľa AML zákona. Klienta treba identifikovať, overiť a obchod zaznamenať – aj keď ste inak bežný obchodník.",
    meta: "AML pri obchode v hotovosti od 10 000 €: predajcovia áut, strojov, šperkov a luxusného tovaru. Identifikácia klienta, sankcie, politicky exponované osoby a záznam na 5 rokov.",
    aml: "§ 5 ods. 3 · hotovosť",
    pains: [
      { title: "Jeden obchod stačí", text: "Povinnosť vzniká pri každom obchode v hotovosti od 10 000 € (§ 5 ods. 3) – nie podľa toho, či máte zapísanú špeciálnu činnosť. Súvisiace platby posudzujte spolu." },
      { title: "Kupujúci z ulice", text: "Pri predaji fyzickej osobe treba overiť totožnosť podľa dokladu, sankčné zoznamy, politicky exponované osoby a pôvod peňazí pri vyššom riziku." },
      { title: "Umenie, drahé kovy, starožitnosti", text: "Pri týchto tovaroch môžu AML povinnosti vzniknúť pri obchode od 10 000 € aj bez hotovosti – overte si to testom podľa IČO." },
    ],
    does: [
      "AML overenie kupujúceho – fyzickej osoby aj firmy – v sankčných zoznamoch a zozname politicky exponovaných osôb",
      "Koneční užívatelia výhod pri firme z registrov",
      "Záznam o starostlivosti s pečaťou na 5 rokov – pre kontrolu FSJ",
      "Preverenie partnera pri firme: dlhy, konkurz, DPH, exekúcie",
      "Test podľa IČO: ste povinná osoba aj mimo hotovosti?",
    ],
    plan: { name: "Jednorazovo alebo Balík AML 5", text: "Pár obchodov v hotovosti ročne – AML overenie klienta jednorazovo za 9,90 €; pravidelne – Balík AML 5 za 29 € mesačne.", href: "/objednat?druh=aml" },
    faq: [
      { q: "Musím mať aj program vlastnej činnosti a registráciu v goAML?", a: "Rozsah ďalších povinností – program vlastnej činnosti, registrácia v goAML, školenie – si pri obchodoch v hotovosti overte testom podľa IČO alebo s advokátom; závisí aj od toho, ako často také obchody robíte." },
      { q: "Čo ak kupujúci platí časť v hotovosti a časť prevodom?", a: "Rozhoduje hotovostná časť obchodu. Ak dosiahne 10 000 €, starostlivosť vykonáte; platby, ktoré spolu zjavne súvisia, posudzujte spolu." },
    ],
  },
  {
    slug: "doprava-logistika",
    name: "Doprava, špedícia a logistika",
    title: "Prepravca aj odberateľ,",
    accent: "ktorému môžete veriť.",
    lead: "Nový prepravca z burzy, zahraničný odberateľ alebo subdodávateľ na trase – podvodné firmy, dlhy a konkurzy sa v doprave objavujú rýchlo. Preverte partnera pred prvou zákazkou a stálych nechajte sledovať Strážcom.",
    meta: "Preverenie prepravcov, špeditérov a odberateľov v doprave: obchodný register, DPH, dlhy, konkurzy, exekúcie, sankčné zoznamy, Strážca stálych partnerov a protokol.",
    pains: [
      { title: "Firma z dopravnej burzy", text: "Mladá firma, nedávna zmena konateľa či sídla na virtuálnej adrese bývajú signálom podvodného prepravcu. Obchodný register ukáže zmeny za posledné roky." },
      { title: "Odberateľ, ktorý neplatí", text: "Pri splatnosti 30 – 60 dní je dôležité vedieť, či odberateľ nie je v zozname dlžníkov, v konkurze alebo likvidácii." },
      { title: "Sankcie a zahraničie", text: "Preprava pre sankcionovanú osobu alebo s ňou súvisiacu firmu je zakázaná. Sankčné zoznamy EÚ, OSN, USA a UK overíme pri každom preverení." },
    ],
    does: [
      "21 registrov a zdrojov naraz – obchodný register, DPH, dlhy na daniach a poistnom, konkurzy, exekúcie",
      "Sankčné zoznamy EÚ, OSN, USA a UK pri firme aj jej štatutároch",
      "Overenie bankového účtu partnera v zozname Finančnej správy",
      "Strážca – denná kontrola dlžníkov a sankcií pri stálych partneroch",
      "Protokol s pečaťou SHA-256 k zmluve alebo objednávke",
    ],
    plan: { name: "Balík Štart alebo Balík Plus", text: "Pár nových partnerov mesačne – Balík Štart od 39 €; stáli prepravcovia a odberatelia na sledovanie – Balík Plus so Strážcom za 179 €.", href: "/objednavka#poradca" },
    faq: [
      { q: "Je špeditér povinná osoba podľa AML zákona?", a: "Závisí od činností zapísaných v živnostenskom alebo obchodnom registri. Overte si to bezplatným testom podľa IČO – ukáže, ktoré činnosti zakladajú povinnosti." },
      { q: "Ako rýchlo preverím nového prepravcu?", a: "Za približne 20 sekúnd podľa IČO. Výsledok so skóre a protokolom uložíte k objednávke prepravy." },
    ],
  },
  {
    slug: "velkoobchod-eshop",
    name: "Veľkoobchod a e-shopy",
    title: "Dodávateľ tovaru",
    accent: "preverený pred objednávkou.",
    lead: "Elektronika, telefóny, potraviny či palivá – pri tovaroch, kde sa často objavujú karuselové podvody s DPH, sa správca dane pýta, čo ste o dodávateľovi vedeli. Preverte ho pred prvou objednávkou a uložte si protokol.",
    meta: "Preverenie dodávateľov tovaru pre veľkoobchod a e-shopy: DPH a dôvody na zrušenie registrácie, zverejnený účet, dlhy, konkurzy, ručenie za DPH a protokol pre daňovú kontrolu.",
    pains: [
      { title: "Cena, ktorá je príliš dobrá", text: "Tovar výrazne pod trhovou cenou od nového dodávateľa je typický znak reťazca, v ktorom niekto neodvedie DPH. Zákon pri takej cene predpokladá, že ste o riziku vedieť mohli." },
      { title: "Platba na nezverejnený účet", text: "Úhrada na účet, ktorý nie je v zozname Finančnej správy, je ďalšia situácia, pri ktorej hrozí ručenie za DPH (§ 69 ods. 13)." },
      { title: "Odberateľ na faktúru", text: "Pri predaji na splatnosť overíte aj odberateľa – dlhy, konkurz, likvidáciu a účtovnú závierku." },
    ],
    does: [
      "Registrácia pre DPH a zoznam platiteľov s dôvodmi na zrušenie registrácie",
      "Overenie bankového účtu dodávateľa v zozname Finančnej správy",
      "Dlhy, konkurzy, exekúcie a účtovné závierky z 21 zdrojov",
      "Skóre a kľúčové otázky – čo si overiť pred objednávkou",
      "Hromadné preverenie zoznamu dodávateľov z Excelu (Balík Pro)",
    ],
    plan: { name: "Balík Štart, Plus alebo Pro", text: "Noví dodávatelia občas – Balík Štart od 39 €; stáli dodávatelia na sledovanie – Balík Plus; celý zoznam z Excelu – Balík Pro.", href: "/objednavka#poradca" },
    faq: [
      { q: "Stačí, že dodávateľ je platiteľ DPH?", a: "Nie. Dôležité je aj to, či nie je v zozname platiteľov s dôvodmi na zrušenie registrácie, či platíte na zverejnený účet a či cena zodpovedá trhu. Preverenie partnera to ukáže naraz." },
      { q: "Ako často preverovať stálych dodávateľov?", a: "Pri každej novej zmluve a priebežne – Strážca v Balíku Plus a Pro kontroluje zoznamy dlžníkov a sankcie denne a obchodný register mesačne." },
    ],
  },
];

export const industry = (slug: string) => INDUSTRIES.find((i) => i.slug === slug);
