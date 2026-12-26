import { eur, ONE_OFF_PRICES } from "./pricing";

/** Časté otázky – stránka /caste-otazky a výber na úvodnej stránke. Text pre klientov, bez interných detailov. */
export type Faq = { q: string; a: string; home?: boolean };
const price = (k: string) => eur(ONE_OFF_PRICES.find((p) => p.key === k)!.price);

export const FAQ_GROUPS: { title: string; items: Faq[] }[] = [
  {
    title: "Preverenie partnera",
    items: [
      {
        q: "Čo presne preveríte?",
        a: "Obchodný register a registre právnických osôb, daňových dlžníkov a registráciu DPH (aj zoznam platiteľov s dôvodmi na zrušenie registrácie), index daňovej spoľahlivosti, dlhy v Sociálnej poisťovni a zdravotných poisťovniach, účtovné závierky, konkurzy, reštrukturalizácie a likvidácie, Obchodný vestník, exekúcie, súdne konania, register diskvalifikácií, register partnerov verejného sektora, sankčné zoznamy a médiá. Výsledkom je skóre, kľúčové otázky a protokol.",
        home: true,
      },
      {
        q: "Ako dlho preverenie trvá?",
        a: "Zvyčajne 10 až 30 sekúnd. Ak niektorý štátny register práve neodpovedá, aplikácia použije posledný overený výsledok alebo vás požiada o jednoduché manuálne overenie s odkazom priamo do registra.",
        home: true,
      },
      {
        q: "Čo znamená skóre a ako sa počíta?",
        a: "Skóre začína na 100 bodoch. Každé zistenie (napríklad dlh alebo strata) body uberie, pozitívne údaje (napríklad dlhodobá registrácia DPH bez problémov) môžu pridať najviac 10 bodov. Od 85 bodov je výsledok „Bez rizikových zistení“, od 60 „S výhradou“, pod 60 „Rizikové zistenia“. Kritický nález, napríklad daňový dlh alebo konkurz, znamená „Rizikové zistenia“ vždy. Pri každom preverení vidíte presný rozpis bodov.",
        home: true,
      },
      {
        q: "Prečo mám niečo overiť manuálne?",
        a: "Niektoré registre nemajú verejné rozhranie alebo občas neodpovedajú. Vtedy vám aplikácia ukáže odkaz priamo do registra – stačí ho otvoriť, pozrieť sa a kliknúť „Bez záznamu“ alebo „Záznam nájdený“. Výsledok sa hneď započíta do skóre aj protokolu.",
      },
      {
        q: "Rozhodujete za mňa, či mám s partnerom obchodovať?",
        a: "Nie. Zhrnieme, čo o partnerovi uvádzajú verejné registre, a upozorníme na riziká. O spolupráci rozhodujete vy – protokol je doklad, že ste partnera pred obchodom preverili s náležitou starostlivosťou.",
      },
      {
        q: "Môžem uložiť protokol, aj keď vyšli rizikové zistenia?",
        a: "Áno, a odporúčame to vždy. Protokol je váš doklad o tom, čo ste o partnerovi vedeli v deň preverenia – bez ohľadu na výsledok.",
      },
      {
        q: "Čo ak nestihnem preverenie dokončiť?",
        a: "V klientskej sekcii (balíky na zmluvu) kliknite na „Uložiť koncept“. Rozpracované preverenie aj so všetkými zadanými údajmi nájdete v časti „Rozpracované koncepty“ a dokončíte ho neskôr – aj na inom počítači alebo kolega.",
      },
    ],
  },
  {
    title: "Protokol a dôkaz pre kontrolu",
    items: [
      {
        q: "Na čo mi je protokol pri daňovej kontrole?",
        a: "Pri ručení za DPH (§ 69 ods. 13 zákona o DPH) správca dane skúma, či ste vedeli alebo mohli vedieť, že partner daň nezaplatí. Protokol s dátumom a časom preverenia ukazuje, čo ste o partnerovi zistili ešte pred obchodom a že ste neprehliadli varovné signály.",
        home: true,
      },
      {
        q: "Ako niekto overí, že protokol je pravý?",
        a: "Každý protokol má pečať – odtlačok obsahu, čas zápisu a overovací kód s QR kódom. Na stránke Overiť protokol každý (napríklad správca dane) zistí, či protokol existuje a či sa od zapečatenia nezmenil.",
      },
      {
        q: "Ako dlho uchovávate protokoly a záznamy?",
        a: "Protokoly preverenia partnerov 5 rokov, AML záznamy 5 rokov od skončenia obchodného vzťahu, ako to vyžaduje zákon. Potom sa automaticky zmažú; pred zmazaním vás upozorníme a záznam môžete podržať (napríklad pri prebiehajúcej kontrole).",
      },
    ],
  },
  {
    title: "AML pre povinné osoby",
    items: [
      {
        q: "Som povinná osoba podľa AML zákona?",
        a: "Povinnými osobami sú napríklad účtovníci, daňoví poradcovia, audítori, realitné kancelárie, advokáti a notári pri vybraných činnostiach, ale aj predajcovia, ktorí prijímajú hotovosť od 10 000 €. Overte si to krátkym testom na stránke Som povinná osoba? – alebo zadajte IČO a podľa predmetu podnikania vám to vyhodnotíme.",
        home: true,
      },
      {
        q: "Čo obsahuje AML overenie klienta?",
        a: "Identifikáciu klienta, konečných užívateľov výhod, sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby, účel obchodu, pôvod prostriedkov a hodnotenie rizika. Výsledkom je záznam o vykonaní starostlivosti, ktorý uchováte 5 rokov.",
      },
      {
        q: "Môže klient vyplniť údaje vopred?",
        a: "Áno. Pošlete mu odkaz na dotazník – vyplní identifikáciu, konečných užívateľov výhod, pôvod prostriedkov a vyhlásenie o politickej exponovanosti. Vy potom preverenie len skontrolujete a dokončíte.",
      },
      {
        q: "Kto a kam hlási neobvyklú obchodnú operáciu?",
        a: "Zamestnanec ju nahlási určenej osobe vo vašej firme, tá rozhodne a podá hlásenie Finančnej spravodajskej jednotke elektronicky cez systém goAML bez zbytočného odkladu. Klientovi sa o hlásení nesmie povedať. Evidenciu interných hlásení, školení a program vlastnej činnosti ponúkame ako doplnok k balíku.",
      },
    ],
  },
  {
    title: "Cena, balíky a podpora",
    items: [
      {
        q: "Koľko to stojí?",
        a: `Jednorazovo bez zmluvy: AML overenie klienta ${price("aml")}, preverenie obchodného partnera ${price("partner")}, kompletné preverenie ${price("complete")} (bez DPH). Pri pravidelnom overovaní ponúkame základný alebo rozšírený balík na zmluvu – cenu pošleme na vyžiadanie podľa počtu overení a zamestnancov.`,
        home: true,
      },
      {
        q: "Aký je rozdiel medzi základným a rozšíreným balíkom?",
        a: "Základný balík obsahuje preverenie partnerov, AML overovanie klientov, protokoly a databázu preverení. Rozšírený navyše neverejné registre so zápisom do skóre, spätné preverenie k dátumu začiatku spolupráce, Strážcu (opakovaná kontrola partnerov), úvodné školenie a prednostný kontakt na advokáta. Za poplatok možno doplniť program vlastnej činnosti s AML agendou a k rozšírenému balíku prioritnú podporu.",
      },
      {
        q: "Je v cene aj právna rada?",
        a: "Nie. Pri rizikovom náleze vám v rozšírenom balíku sprostredkujeme kontakt na advokátsku kanceláriu; komunikácia s advokátom sa účtuje osobitne podľa hodinovej sadzby dohodnutej v zmluve.",
      },
      {
        q: "Môže s aplikáciou pracovať viac zamestnancov?",
        a: "Áno. Každý poverený zamestnanec má vlastné prihlásenie a rolu (správca, preverovateľ, len čítanie), voliteľne aj dvojstupňové overenie. Všetky preverenia a koncepty vidí celá firma.",
      },
    ],
  },
  {
    title: "Údaje a bezpečnosť",
    items: [
      {
        q: "Kde sú uložené údaje?",
        a: "Aplikácia beží na serveroch v Európskej únii (Frankfurt, Nemecko) a databáza je v Írsku (EÚ). Údaje každej firmy sú oddelené a vidia ich len jej používatelia.",
      },
      {
        q: "Odkiaľ beriete údaje?",
        a: "Z verejných registrov Slovenskej republiky (napríklad obchodný register, Finančná správa, Sociálna poisťovňa, Register účtovných závierok, Ministerstvo spravodlivosti), z medzinárodných sankčných zoznamov a zoznamov politicky exponovaných osôb a z verejných médií. Pri každom zistení je odkaz na zdroj.",
      },
      {
        q: "Viete preveriť aj českú firmu?",
        a: "Áno. Pri českom IČO preveríme obchodný register (ARES), spoľahlivosť platiteľa DPH a insolvenčný register.",
      },
    ],
  },
];

export const FAQ_ALL = FAQ_GROUPS.flatMap((g) => g.items);
export const FAQ_HOME = FAQ_ALL.filter((f) => f.home);
