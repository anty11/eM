/**
 * Odvetvia povinných osôb pre program vlastnej činnosti (§ 20 ods. 2 písm. a) – príklady neobvyklých obchodných operácií (NOO) typické
 * pre činnosť – a § 20a – rizikové faktory). Zákon vyžaduje, aby program zodpovedal predmetu činnosti; všeobecný vzor bez úprav nestačí.
 * Texty sú návrh na posúdenie advokátom; firma ich v programe môže doplniť vlastným textom.
 */
export type SectorKey = "uct" | "real" | "adv" | "tcsp" | "fin" | "porad" | "art" | "cash" | "ine";
export type Level = "low" | "medium" | "high";

export interface RiskFactor { area: "klient" | "služba" | "krajina" | "kanál" | "obchod"; text: string; level: Level }
export interface Sector {
  label: string;
  ref: string;
  noo: string[];
  risks: RiskFactor[];
}

export const SECTORS: Record<SectorKey, Sector> = {
  uct: {
    label: "Účtovníctvo, audit, daňové poradenstvo",
    ref: "§ 5 ods. 1 písm. h)",
    noo: [
      "doklady klienta nezodpovedajú jeho skutočnej činnosti (fiktívne faktúry, služby bez reálneho plnenia, nezvyčajne okrúhle sumy)",
      "opakované pôžičky od spoločníka alebo tretích osôb bez zjavného zdroja, vklady v hotovosti bez vysvetlenia",
      "platby cez viacero účtov alebo spoločností v reťazci bez ekonomického dôvodu, rýchle prevody ďalej",
      "klient žiada „upraviť“ účtovníctvo spätne alebo odmieta predložiť zmluvy k veľkým platbám",
      "obchodní partneri klienta sú v daňovom raji alebo vo vysokorizikovej krajine bez zjavného dôvodu",
      "náhly nárast obratu, ktorý nezodpovedá veľkosti firmy, počtu zamestnancov ani prevádzke",
    ],
    risks: [
      { area: "klient", text: "noví klienti so zložitou vlastníckou štruktúrou alebo zahraničným konečným užívateľom výhod", level: "medium" },
      { area: "služba", text: "vedenie účtovníctva a daňové poradenstvo s prístupom k celému toku peňazí klienta", level: "medium" },
      { area: "obchod", text: "klienti s vysokým podielom hotovostných tržieb (gastro, stavebníctvo, obchod)", level: "medium" },
      { area: "kanál", text: "klient len na diaľku, bez osobného stretnutia", level: "medium" },
    ],
  },
  real: {
    label: "Sprostredkovanie predaja, kúpy alebo prenájmu nehnuteľností",
    ref: "§ 5 ods. 1 písm. i)",
    noo: [
      "kúpa za cenu výrazne nad alebo pod trhovou hodnotou bez zjavného dôvodu",
      "platba v hotovosti alebo z účtu tretej osoby, prípadne zo zahraničia bez vzťahu ku kupujúcemu",
      "kupujúci nemá zjavný zdroj prostriedkov zodpovedajúci cene, odmieta vysvetliť pôvod",
      "rýchly opakovaný predaj tej istej nehnuteľnosti (v priebehu mesiacov) so zmenou ceny",
      "kupujúci koná cez splnomocnenca alebo novozaloženú spoločnosť a odmieta uviesť konečného užívateľa výhod",
      "nájomca platí nájom roky vopred alebo vo vysokej hotovosti",
    ],
    risks: [
      { area: "obchod", text: "vysoká hodnota jednotlivých obchodov s nehnuteľnosťami", level: "high" },
      { area: "klient", text: "kupujúci – právnické osoby so zahraničným vlastníkom, splnomocnenci", level: "medium" },
      { area: "krajina", text: "zdroj prostriedkov z krajín mimo EÚ", level: "medium" },
      { area: "kanál", text: "komunikácia len e-mailom, podpis zmlúv na diaľku", level: "medium" },
    ],
  },
  adv: {
    label: "Advokát, notár (vymedzené právne služby)",
    ref: "§ 5 ods. 1 písm. j)",
    noo: [
      "zakladanie a prevody spoločností alebo podielov bez zjavného podnikateľského zámeru, časté zmeny konateľov",
      "úschova peňazí bez vzťahu k obchodu alebo s neskorším „zrušením“ obchodu a vrátením na iný účet",
      "prevod nehnuteľnosti alebo podielu za neobvyklú cenu, platba tretej osoby",
      "klient trvá na anonymite, koná cez nastrčené osoby alebo odmieta identifikovať konečného užívateľa výhod",
      "zložitá štruktúra s trustami alebo spoločnosťami v daňových rajoch bez zjavného dôvodu",
    ],
    risks: [
      { area: "služba", text: "úschova peňazí, prevody nehnuteľností a obchodných podielov, zakladanie spoločností", level: "high" },
      { area: "klient", text: "klienti so zahraničným vlastníkom alebo politicky exponované osoby", level: "medium" },
      { area: "krajina", text: "transakcie s krajinami zo zoznamu vysokorizikových tretích krajín", level: "high" },
    ],
  },
  tcsp: {
    label: "Služby pre obchodné spoločnosti a správa majetku (sídlo, zakladanie, nominee)",
    ref: "§ 5 ods. 1 písm. k)",
    noo: [
      "klient žiada len virtuálne sídlo bez reálnej činnosti a viacero spoločností naraz",
      "nominee konateľ alebo spoločník bez reálneho vplyvu, skutočný vlastník sa nechce uviesť",
      "korešpondencia na sídle naznačuje inú činnosť, než je deklarovaná (exekúcie, výzvy úradov)",
      "časté zmeny vlastníkov, sídla a názvu krátko po založení",
    ],
    risks: [
      { area: "služba", text: "poskytovanie sídla a zakladanie spoločností pre tretie osoby", level: "high" },
      { area: "klient", text: "zahraniční klienti bez väzby na Slovensko", level: "high" },
      { area: "kanál", text: "objednávka a komunikácia výlučne na diaľku", level: "medium" },
    ],
  },
  fin: {
    label: "Úvery, leasing, faktoring, zmenárne a ďalšie finančné činnosti",
    ref: "§ 5 ods. 1 písm. a) až e)",
    noo: [
      "predčasné splatenie úveru alebo leasingu v hotovosti alebo od tretej osoby",
      "žiadateľ predkladá nekonzistentné alebo upravené doklady o príjme",
      "faktúry na postúpenie sú voči spriazneným osobám alebo bez reálneho plnenia",
      "opakované transakcie tesne pod hranicami povinnej identifikácie",
    ],
    risks: [
      { area: "služba", text: "financovanie a pohyb peňazí v prospech klienta", level: "high" },
      { area: "obchod", text: "hotovostné splátky a platby tretích osôb", level: "high" },
      { area: "kanál", text: "uzatváranie zmlúv online", level: "medium" },
    ],
  },
  porad: {
    label: "Organizačné a ekonomické poradenstvo (pri činnostiach podľa zákona)",
    ref: "§ 5 ods. 1 písm. l)",
    noo: [
      "poradenstvo k štruktúre, ktorej hlavným účelom je zakryť vlastníka alebo pôvod peňazí",
      "klient žiada pomoc s presunom prostriedkov cez viacero spoločností bez ekonomického dôvodu",
      "odmena za poradenstvo nezodpovedá rozsahu služby alebo ju platí tretia osoba",
    ],
    risks: [
      { area: "služba", text: "poradenstvo k štruktúre podnikania, prevodom a financovaniu", level: "medium" },
      { area: "klient", text: "klienti so zložitou alebo zahraničnou vlastníckou štruktúrou", level: "medium" },
    ],
  },
  art: {
    label: "Umenie, starožitnosti, drahé kovy a kamene, záložne (od 10 000 €)",
    ref: "§ 5 ods. 1 písm. m)",
    noo: [
      "nákup za hotovosť alebo rozdelený na viac platieb tesne pod 10 000 €",
      "kupujúci sa nezaujíma o cenu ani pôvod predmetu, žiada rýchly predaj alebo spätný odkup",
      "predmet bez dokladov o pôvode, predaj za cenu výrazne pod hodnotou",
      "platba z účtu tretej osoby alebo zo zahraničia bez vzťahu ku kupujúcemu",
    ],
    risks: [
      { area: "obchod", text: "vysoká hodnota a ľahká prenosnosť tovaru, hotovosť", level: "high" },
      { area: "klient", text: "príležitostní zákazníci bez trvalého vzťahu", level: "medium" },
    ],
  },
  cash: {
    label: "Podnikateľ prijímajúci alebo platiaci hotovosť od 10 000 €",
    ref: "§ 5 ods. 3",
    noo: [
      "klient trvá na platbe v hotovosti nad 10 000 € alebo ju delí na viac menších platieb",
      "hotovosť v nezvyčajných nominálnych hodnotách alebo v cudzej mene bez vysvetlenia",
      "za klienta platí tretia osoba alebo spoločnosť bez vzťahu k obchodu",
    ],
    risks: [
      { area: "obchod", text: "hotovostné obchody od 10 000 €", level: "high" },
      { area: "klient", text: "noví a príležitostní zákazníci", level: "medium" },
    ],
  },
  ine: {
    label: "Iná činnosť podľa § 5 (doplňte vlastné príklady)",
    ref: "§ 5",
    noo: [],
    risks: [],
  },
};

export const SECTOR_KEYS = Object.keys(SECTORS) as SectorKey[];
export const LEVEL_LABEL: Record<Level, string> = { low: "nízke", medium: "stredné", high: "vysoké" };

/** Spoločné rizikové faktory (Príloha č. 2 zákona) – platia pre každú povinnú osobu. */
export const COMMON_RISKS: RiskFactor[] = [
  { area: "klient", text: "politicky exponovaná osoba alebo jej blízka osoba, osoba pod medzinárodnými sankciami", level: "high" },
  { area: "krajina", text: "klient alebo obchod s väzbou na vysokorizikovú tretiu krajinu (zoznam Európskej komisie, FATF)", level: "high" },
  { area: "klient", text: "klient so zložitou vlastníckou štruktúrou, ktorá nemá zjavný ekonomický dôvod", level: "medium" },
  { area: "kanál", text: "klient, ktorý nie je fyzicky prítomný a nepodpisuje kvalifikovaným elektronickým podpisom", level: "medium" },
  { area: "klient", text: "dlhodobý domáci klient so známou činnosťou a transparentnou štruktúrou", level: "low" },
];

/** Čo v nastaveniach programu ešte chýba, aby bol program úplný a prispôsobený činnosti (zobrazí sa pred tlačou). */
export function programGaps(p: { statutory?: string; activity?: string; sectors?: string[]; designated?: { name?: string }; riskLevel?: string; riskNote?: string; approvedBy?: string; approvedAt?: string; effectiveFrom?: string; trainer?: string; goamlRegistered?: string; address?: string; ico?: string }): string[] {
  const g: string[] = [];
  if (!p.ico || !p.address) g.push("IČO a sídlo");
  if (!p.statutory) g.push("štatutárny orgán");
  if (!p.activity) g.push("opis činnosti podľa § 5");
  if (!p.sectors?.length) g.push("odvetvie (typické neobvyklé operácie a riziká)");
  if (!p.designated?.name) g.push("určená osoba");
  if (!p.riskLevel || !p.riskNote) g.push("celkové riziko a jeho odôvodnenie");
  if (!p.trainer) g.push("lektor odbornej prípravy");
  if (!p.goamlRegistered) g.push("dátum registrácie v goAML");
  if (!p.approvedBy || !p.approvedAt || !p.effectiveFrom) g.push("schválenie štatutárom a účinnosť");
  return g;
}
