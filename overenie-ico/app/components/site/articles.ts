/**
 * Poradňa – odborné články pre vyhľadávače a newsletter. Tvrdenia sú v súlade s Právnym základom (judikatúra, § 69 ods. 13 ZDPH,
 * zákon č. 297/2008 Z. z.); texty sú informatívne a pred spustením ich skontroluje advokát. Nový článok = nová položka tu.
 */
export interface Article {
  slug: string;
  title: string;
  lead: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  tag: "Preverenie partnera" | "DPH" | "AML";
  body: ({ h: string } | { p: string } | { ul: string[] })[];
  cta: { label: string; href: string };
}

export const ARTICLES: Article[] = [
  {
    slug: "ako-overit-dodavatela",
    title: "Ako overiť dodávateľa pred podpisom zmluvy",
    lead: "Osem krokov, ktoré zvládnete za pár minút – a záznam, ktorý pri kontrole ukáže, že ste postupovali obozretne.",
    date: "2026-12-28",
    minutes: 5,
    tag: "Preverenie partnera",
    body: [
      { p: "Pri daňovej kontrole sa správca dane nepýta len na faktúru. Pýta sa, čo ste o partnerovi vedeli v čase obchodu a či ste urobili, čo sa od podnikateľa rozumne očakáva. Odpoveďou je overenie vo verejných registroch pred obchodom a záznam o ňom." },
      { h: "1. Existuje firma a kto za ňou stojí?" },
      { p: "Obchodný register (RPO, ORSR): dátum vzniku, sídlo, konatelia a spoločníci, zmeny za posledné roky. Varovné signály sú veľmi mladá firma, časté zmeny sídla alebo konateľa a virtuálne sídlo pri veľkom obchode." },
      { h: "2. Je platiteľom DPH a nemá dôvody na zrušenie registrácie?" },
      { p: "Finančná správa zverejňuje zoznam platiteľov DPH aj zoznam platiteľov, u ktorých nastali dôvody na zrušenie registrácie. Druhý zoznam je jeden z najsilnejších signálov rizika pri ručení za DPH." },
      { h: "3. Platíte na zverejnený účet?" },
      { p: "Platba na účet, ktorý nie je v zozname účtov oznámených Finančnej správe, je podľa § 69 ods. 13 písm. c) zákona o DPH situácia, pri ktorej sa predpokladá, že ste o riziku vedieť mohli." },
      { h: "4. Dlhy na daniach a poistnom" },
      { p: "Zoznamy dlžníkov Finančnej správy, Sociálnej poisťovne a zdravotných poisťovní (VšZP, Dôvera, Union). Zdravotné poisťovne ich aktualizujú k 20. dňu v mesiaci." },
      { h: "5. Konkurz, reštrukturalizácia, likvidácia, exekúcie" },
      { p: "Register úpadcov a likvidácií, Obchodný vestník a zoznam poverení na vykonanie exekúcie. Pozor: zoznam poverení obsahuje len prebiehajúce konania s poverením od 1. 4. 2017." },
      { h: "6. Účtovná závierka" },
      { p: "Register účtovných závierok: tržby, zisk, vlastné imanie. Nepodaná závierka alebo záporné vlastné imanie pri veľkej zákazke sú dôvod pýtať sa ďalej." },
      { h: "7. Sankcie a médiá" },
      { p: "Sankčné zoznamy EÚ, OSN, USA a UK a správy v médiách o firme a jej štatutároch. Obchod so sankcionovanou osobou je zakázaný bez ohľadu na DPH." },
      { h: "8. Záznam s dátumom" },
      { p: "Overenie bez záznamu sa pri kontrole preukazuje ťažko. Uložte si výpis s časom overenia, zdrojmi a menom zamestnanca, ktorý overenie robil – ideálne v podobe, ktorú si kontrolór môže sám overiť." },
      { h: "Ako to urobiť za 20 sekúnd" },
      { p: "Obozretne prejde všetkých 21 registrov a zdrojov naraz, výsledok zhrnie do skóre a kľúčových otázok a vytvorí protokol s pečaťou SHA-256, ktorého pravosť si ktokoľvek overí na obozretne.sk/overit." },
    ],
    cta: { label: "Preveriť partnera za 14,90 €", href: "/objednat?druh=partner" },
  },
  {
    slug: "rucenie-za-dph",
    title: "Ručenie za DPH: kedy odberateľ zaplatí daň za dodávateľa",
    lead: "§ 69 ods. 13 zákona o DPH a judikatúra Súdneho dvora EÚ v skratke – a čo z toho plynie pre bežnú prax.",
    date: "2026-12-28",
    minutes: 6,
    tag: "DPH",
    body: [
      { p: "Platiteľ, ktorému je dodaný tovar alebo služba, ručí za daň z predchádzajúceho stupňa, ak ju dodávateľ nezaplatil a odberateľ v čase vzniku daňovej povinnosti vedel alebo na základe dostatočných dôvodov vedieť mal alebo vedieť mohol, že daň nebude zaplatená (§ 69 ods. 13 zákona č. 222/2004 Z. z.). Postup pri uplatnení ručenia upravuje § 69b." },
      { h: "Kedy zákon predpokladá, že ste vedieť mohli" },
      { ul: [
        "protihodnota je bez ekonomického opodstatnenia neprimerane vysoká alebo nízka (písm. a)),",
        "dodávateľ a odberateľ sú personálne prepojení cez štatutárny orgán alebo spoločníkov (písm. b)),",
        "platíte na bankový účet, ktorý nie je v zozname účtov zverejnených Finančnou správou (písm. c)).",
      ] },
      { h: "Čo hovorí Súdny dvor EÚ" },
      { p: "Od rozhodnutia Kittel a Recolta Recycling (C‑439/04 a C‑440/04) platí, že právo na odpočet stráca ten, kto vedel alebo mal vedieť, že sa zúčastňuje na podvode. Zároveň podnikateľ, ktorý prijme všetky opatrenia, ktoré od neho možno rozumne požadovať, sa môže spoľahnúť na zákonnosť plnenia (Mahagében a Dávid, C‑80/11 a C‑142/11). Od podnikateľa sa nečaká audit dodávateľa – ale áno primerané overenie." },
      { h: "Čo je primerané overenie" },
      { ul: [
        "overenie v registroch pred obchodom (obchodný register, DPH a zoznamy Finančnej správy, dlžníci, konkurzy, závierky),",
        "posúdenie okolností obchodu – cena, hotovosť, preprava, sprostredkovatelia, tlak na čas,",
        "platba na zverejnený účet,",
        "záznam o tom, čo ste zistili a kedy.",
      ] },
      { h: "Ako sa ručeniu vyhnúť" },
      { p: "Ak máte pochybnosti, zákon ponúka osobitný spôsob úhrady dane priamo správcovi dane (§ 69c). V bežnej praxi však stačí partnera preveriť, zaplatiť na zverejnený účet a uschovať si záznam." },
      { p: "Text je informatívny a nenahrádza posúdenie konkrétneho prípadu daňovým poradcom alebo advokátom. Podrobnejší prehľad judikatúry je na stránke Právny základ." },
    ],
    cta: { label: "Preveriť partnera s protokolom", href: "/objednat?druh=partner" },
  },
  {
    slug: "aml-povinnosti-uctovnika",
    title: "AML povinnosti účtovníka a daňového poradcu",
    lead: "Kto je povinná osoba, čo musí mať pripravené a ako zvládnuť starostlivosť o klienta bez hodín papierovania.",
    date: "2026-12-28",
    minutes: 6,
    tag: "AML",
    body: [
      { p: "Audítor, účtovník, daňový poradca a ďalšie osoby poskytujúce daňové poradenstvo sú povinnými osobami podľa § 5 ods. 1 písm. h) zákona č. 297/2008 Z. z. Podľa usmernenia Finančnej spravodajskej jednotky (FSJ) zo 14. 10. 2026 zakladá toto postavenie už samotné oprávnenie – zápis predmetu podnikania –, aj keď činnosť nevykonávate. Kto ju nerobí, môže predmet podnikania vymazať." },
      { h: "Čo musí povinná osoba mať" },
      { ul: [
        "registráciu v systéme goAML Finančnej spravodajskej jednotky,",
        "písomný program vlastnej činnosti a hodnotenie rizík (§ 20),",
        "starostlivosť vo vzťahu ku klientovi – identifikácia, overenie, koneční užívatelia výhod, účel vzťahu, sankcie a politicky exponované osoby – PEP (§ 10 – § 12),",
        "uchovávanie záznamov 5 rokov od skončenia vzťahu (§ 19),",
        "postup pri neobvyklej obchodnej operácii a jej hlásenie FSJ (§ 17),",
        "školenie zamestnancov a evidenciu školení.",
      ] },
      { h: "Starostlivosť o klienta v praxi" },
      { p: "Pri novom klientovi identifikujete osobu, ktorá za klienta koná, zistíte konečných užívateľov výhod, overíte, či klient ani jeho vlastníci nie sú na sankčných zoznamoch a či nejde o politicky exponovanú osobu, a zaznamenáte účel a povahu vzťahu. Podľa rizika určíte, kedy overenie zopakujete." },
      { h: "Čo kontroluje FSJ" },
      { p: "Či máte program vlastnej činnosti, či ho dodržiavate a či viete ku každému klientovi ukázať, kedy a ako ste ho overili. Chýbajúci záznam je pri kontrole rovnaký problém ako chýbajúce overenie." },
      { h: "Ako to zjednodušiť" },
      { p: "Obozretne pripraví overenie klienta za pár sekúnd – sankcie, politicky exponované osoby (PEP) a konečných užívateľov výhod z registrov –, vy doplníte údaje, ktoré ste od klienta získali a overili, a záznam s pečaťou sa uloží na 5 rokov. Program vlastnej činnosti vyplníme údajmi vašej kancelárie." },
      { p: "Text je informatívny a nenahrádza právne posúdenie. Usmernenia FSJ nie sú právne záväzné, kontrolná prax sa nimi však riadi." },
    ],
    cta: { label: "AML overenie klienta za 9,90 €", href: "/objednat?druh=aml" },
  },
  {
    slug: "aml-realitna-kancelaria",
    title: "Musí realitná kancelária overovať každého klienta?",
    lead: "Áno – pri predaji a kúpe nehnuteľnosti každého, s kým uzavrie obchodný vzťah, bez ohľadu na cenu. Kedy, koho a čo presne overiť, aby to obstálo pri kontrole FSJ.",
    date: "2026-12-30",
    minutes: 6,
    tag: "AML",
    body: [
      { p: "Realitná kancelária je povinnou osobou podľa § 5 ods. 1 písm. i) zákona č. 297/2008 Z. z., ak sprostredkúva predaj alebo kúpu nehnuteľností – bez ohľadu na kúpnu cenu. Pri prenájme je povinnou osobou len vtedy, keď mesačné nájomné dosahuje aspoň 10 000 €. Podľa usmernenia Finančnej spravodajskej jednotky (FSJ) z 14. 10. 2026 rozhoduje už oprávnenie na túto činnosť v živnostenskom alebo obchodnom registri, nie to, či ju kancelária práve vykonáva." },
      { h: "Krátka odpoveď: áno, každého klienta" },
      { p: "Hranica 10 000 € pre realitnú kanceláriu neznamená, že overuje len drahé obchody. Základnú starostlivosť vo vzťahu ku klientovi robí vždy (§ 10 ods. 2 zákona):" },
      { ul: [
        "pri uzavretí obchodného vzťahu – typicky pri podpise sprostredkovateľskej zmluvy, a to pri každom klientovi a pri akejkoľvek cene nehnuteľnosti,",
        "pri jednorazovom (príležitostnom) obchode mimo obchodného vzťahu v hodnote aspoň 15 000 €, v hotovosti aspoň 10 000 €,",
        "vždy, keď má podozrenie z neobvyklej obchodnej operácie – aj pri malej sume,",
        "keď pochybuje o pravdivosti alebo úplnosti údajov, ktoré už o klientovi má.",
      ] },
      { p: "Totožnosť klienta zisťuje a overuje aj pri obchode od 1 000 €, ak nejde o niektorý z prípadov vyššie (§ 10 ods. 3). Prenájom s nájomným pod 10 000 € mesačne pod AML zákon nespadá – ak však kancelária má oprávnenie aj na predaj a kúpu, povinnou osobou je a ostatné povinnosti (program, registrácia v goAML) platia." },
      { h: "Koho overiť – predávajúceho aj kupujúceho?" },
      { p: "Klientom je ten, s kým máte zmluvu – spravidla predávajúci, pri hľadaní nehnuteľnosti kupujúci. Ak cez vás prechádzajú peniaze druhej strany (napríklad rezervačná záloha kupujúceho), odporúčame overiť aj ju: FSJ v tematickom prieskume realitného sektora upozorňuje práve na zálohy z vlastných alebo tretích zdrojov kupujúceho, ktorých pôvod sa často nekontroluje. Od 10. 7. 2027 bude podľa nariadenia EÚ 2024/1624 (AMLR) realitný sprostredkovateľ overovať obe strany obchodu – predávajúceho aj kupujúceho, pri prenájme od 10 000 € mesačne prenajímateľa aj nájomcu." },
      { h: "Čo presne overiť" },
      { ul: [
        "identifikáciu klienta: pri fyzickej osobe meno, rodné číslo (pri cudzincovi dátum narodenia), pobyt, štátnu príslušnosť a doklad totožnosti; pri firme názov, sídlo, IČO, register, kto za ňu koná a členov štatutárneho orgánu,",
        "overenie totožnosti – osobne podľa dokladu, kvalifikovaným elektronickým podpisom alebo eID; kópia dokladu poslaná e-mailom nestačí,",
        "konečných užívateľov výhod pri firme – zo spoľahlivých zdrojov, nielen z registra,",
        "či klient alebo jeho konečný užívateľ výhod nie je politicky exponovaná osoba (PEP) alebo na sankčnom zozname,",
        "účel obchodu a pôvod peňazí – pri vyššom riziku aj doklady (zmluva o úvere, predaj inej nehnuteľnosti, dedičstvo),",
        "či klient koná vo vlastnom mene, alebo za niekoho iného.",
      ] },
      { p: "Rozsah overenia určujete podľa rizika (§ 10 ods. 4). Pri politicky exponovanej osobe alebo klientovi z vysokorizikovej krajiny je zvýšená starostlivosť povinná – so súhlasom štatutára a zistením pôvodu majetku." },
      { h: "Varovné signály v realitách" },
      { ul: [
        "rýchly ďalší predaj tej istej nehnuteľnosti, často za výrazne inú cenu,",
        "záloha alebo kúpna cena z účtu tretej osoby, v hotovosti alebo zo zahraničia bez zrejmého dôvodu,",
        "cena výrazne mimo trhu, nezvyčajná snaha urýchliť obchod,",
        "kupujúci, ktorý odmieta vysvetliť pôvod peňazí, alebo firma s nejasnou vlastníckou štruktúrou,",
        "predávajúci v konkurze alebo exekúcii, o ktorom sa zistí až dodatočne.",
      ] },
      { p: "Pri takom signáli kancelária obchod posúdi, a ak ide o neobvyklú obchodnú operáciu, ohlási ju FSJ cez goAML bez zbytočného odkladu – klientovi o tom nesmie povedať." },
      { h: "Čo musí kancelária mať okrem overovania" },
      { ul: [
        "registráciu v systéme goAML do 30 dní od vzniku povinnosti (§ 21 ods. 2),",
        "písomný program vlastnej činnosti schválený štatutárom a hodnotenie rizík (§ 20),",
        "záznam o každom overení uchovaný 5 rokov od skončenia vzťahu (§ 19),",
        "školenie zamestnancov a maklérov pred začatím práce a raz ročne.",
      ] },
      { h: "Ako to zvládnuť rýchlo" },
      { p: "V aplikácii Obozretne overíte predávajúceho aj kupujúceho – fyzickú osobu aj firmu – v sankčných zoznamoch, zozname politicky exponovaných osôb a registri konečných užívateľov výhod. Doplníte údaje z dokladu a účel obchodu a uložíte záznam s pečaťou na 5 rokov. Ak je kupujúcim firma, preverením partnera zistíte aj jej dlhy, konkurzy či exekúcie." },
      { p: "Text je informatívny a nenahrádza právne posúdenie. Usmernenia a prieskumy FSJ nie sú právne záväzné, kontrolná prax sa nimi však riadi." },
    ],
    cta: { label: "AML overenie klienta za 9,90 €", href: "/objednat?druh=aml" },
  },
  {
    slug: "amlr-2027",
    title: "AMLR od 10. 7. 2027: čo sa zmení pre povinné osoby",
    lead: "Nariadenie EÚ 2024/1624 bude platiť priamo vo všetkých štátoch. Čo zostáva, čo sa zjednotí a na čo sa pripraviť už teraz.",
    date: "2026-12-28",
    minutes: 4,
    tag: "AML",
    body: [
      { p: "Od 10. júla 2027 sa začne uplatňovať nariadenie Európskeho parlamentu a Rady (EÚ) 2024/1624 (AMLR). Na rozdiel od doterajších smerníc platí priamo – pravidlá starostlivosti o klienta budú v celej EÚ rovnaké a slovenský zákon č. 297/2008 Z. z. sa im prispôsobí." },
      { h: "Čo sa zjednotí" },
      { ul: [
        "rozsah a postup starostlivosti o klienta vrátane konečných užívateľov výhod,",
        "pravidlá pre politicky exponované osoby a krajiny s vysokým rizikom,",
        "limit hotovostných platieb pri predaji tovaru a služieb vo výške 10 000 € v celej EÚ,",
        "dohľad – vzniká európsky úrad AMLA, ktorý koordinuje národné orgány.",
      ] },
      { h: "Čo zostáva" },
      { p: "Povinné osoby, ako ich poznáme – banky, účtovníci, audítori, daňoví poradcovia, advokáti, notári, realitné kancelárie, obchodníci s vysokými hodnotami –, budú mať povinnosti aj podľa AMLR. Základ je rovnaký: poznať klienta, posúdiť riziko, zaznamenať a hlásiť neobvyklé operácie." },
      { h: "Na čo sa pripraviť" },
      { ul: [
        "aktualizovať program vlastnej činnosti a hodnotenie rizík podľa AMLR,",
        "mať ku každému klientovi úplný a datovaný záznam starostlivosti,",
        "zaviesť pravidelné opakované overenie podľa rizika klienta,",
        "preškoliť zamestnancov.",
      ] },
      { p: "Obozretne sleduje vývoj a aplikáciu prispôsobí, aby vaše záznamy zodpovedali AMLR od prvého dňa. Text je informatívny; podrobnosti prinesú vykonávacie predpisy a usmernenia AMLA a FSJ." },
    ],
    cta: { label: "Som povinná osoba? Test podľa IČO", href: "/som-povinna-osoba" },
  },
];

export const article = (slug: string) => ARTICLES.find((a) => a.slug === slug);
