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
        a: "Zvyčajne 10 až 30 sekúnd. Ak niektorý štátny register práve neodpovedá, aplikácia ukáže posledný záznam z našej zálohy s dátumom, kedy bol zistený.",
        home: true,
      },
      {
        q: "Čo znamená skóre a ako sa počíta?",
        a: "Skóre začína na 100 bodoch. Každé zistenie (napríklad dlh alebo strata) body uberie, pozitívne údaje (napríklad dlhodobá registrácia DPH bez problémov) môžu pridať najviac 10 bodov. Od 85 bodov je výsledok „Bez rizikových zistení“, od 60 „S výhradou“, pod 60 „Rizikové zistenia“. Kritický nález, napríklad daňový dlh alebo konkurz, znamená „Rizikové zistenia“ vždy. Pri každom preverení vidíte presný rozpis bodov.",
        home: true,
      },
      {
        q: "Čo ak niektorý register práve neodpovedá?",
        a: "Aplikácia použije posledný záznam z našej zálohy a pri zdroji uvedie, z akého dňa je („Posledný záznam z …“). Keď register znova odpovedá, stačí kliknúť „Skúsiť znova“ – výsledok sa hneď započíta do skóre aj protokolu.",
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
    title: "Protokol a kontrola",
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
        a: "Povinnými osobami sú napríklad účtovníci, daňoví poradcovia, audítori, realitné kancelárie, advokáti a notári pri vybraných činnostiach, ale aj predajcovia, ktorí prijímajú hotovosť od 10 000 €. Podľa Finančnej spravodajskej jednotky stačí, že máte činnosť zapísanú v predmete podnikania, aj keď ju nevykonávate (výnimkou je organizačné a ekonomické poradenstvo). Overte si to krátkym testom na stránke Som povinná osoba? – alebo zadajte IČO a podľa predmetu podnikania vám to vyhodnotíme.",
        home: true,
      },
      {
        q: "Čo obsahuje AML overenie klienta?",
        a: "Identifikáciu klienta, konečných užívateľov výhod, sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby, účel obchodu, pôvod prostriedkov a hodnotenie rizika. Výsledkom je záznam o vykonaní starostlivosti, ktorý uchováte 5 rokov.",
      },
      {
        q: "Čo znamená PEP a konečný užívateľ výhod?",
        a: "PEP je politicky exponovaná osoba – človek vo významnej verejnej funkcii (napríklad člen vlády, poslanec, sudca vyššieho súdu, veľvyslanec, člen vedenia štátnej firmy alebo politickej strany), ktorý ju vykonáva alebo vykonával za posledných 12 mesiacov, a jeho rodina a blízki spolupracovníci. Pri PEP zákon vyžaduje zvýšenú starostlivosť. Konečný užívateľ výhod (KUV) je človek, ktorý firmu skutočne vlastní alebo ovláda – spravidla má aspoň 25 % podielu alebo hlasov, alebo ju riadi inak.",
      },
      {
        q: "Kto zodpovedá za AML, keď používam Obozretne?",
        a: "Vždy povinná osoba – zodpovednosť sa podľa zákona nedá preniesť na aplikáciu ani na klienta. Obozretne urobí preverenie v sankčných zoznamoch, v zozname politicky exponovaných osôb (PEP), v registri konečných užívateľov výhod a v médiách, pripraví záznam a uchová ho 5 rokov. Totožnosť klienta overujete vy, rovnako ako konečné posúdenie rizika a rozhodnutie o obchode.",
      },
      {
        q: "Môžem cez Obozretne overiť akúkoľvek fyzickú osobu?",
        a: "Nie. Fyzickú osobu overíte len v súvislosti s obchodným vzťahom alebo obchodom – pri overení vyberiete dôvod (napríklad nový klient alebo konečný užívateľ výhod) a potvrdíte ho. Dôvod sa zapíše do záznamu a do protokolu činností. Jednorazové overenie fyzickej osoby môže objednať len podnikateľ s IČO.",
      },
      {
        q: "Kto a kam hlási neobvyklú obchodnú operáciu?",
        a: "Zamestnanec ju nahlási určenej osobe vo vašej firme, tá rozhodne a podá hlásenie Finančnej spravodajskej jednotke elektronicky cez systém goAML bez zbytočného odkladu. Klientovi sa o hlásení nesmie povedať. Evidencia interných hlásení a školení je súčasťou AML predplatného, program vlastnej činnosti pripravíme jednorazovo.",
      },
    ],
  },
  {
    title: "Cena, balíky a podpora",
    items: [
      {
        q: "Koľko to stojí?",
        a: `Jednorazovo bez zmluvy: AML overenie klienta ${price("aml")}, preverenie partnera ${price("partner")}, preverenie partnera + AML ${price("complete")}. Balíky na zmluvu: Balík Štart od 39 € mesačne (10, 25 alebo 50 preverení), Balík Plus 179 € mesačne (75 preverení, Strážca), Balík Pro 249 € mesačne, Balík Premium od 499 € mesačne (konečná cena podľa vašich požiadaviek). AML od 29 € mesačne, program vlastnej činnosti 199 € jednorazovo, smernica o preverovaní partnerov 49 € jednorazovo (od Balíka Pro v cene). Všetky ceny sú bez DPH. Ak zaplatíte balík na rok vopred, platíte len 10 mesiacov – 2 mesiace máte zadarmo.`,
        home: true,
      },
      {
        q: "Ako prebieha jednorazové overenie?",
        a: "Objednáte ho na webe s údajmi svojej firmy (IČO). Po zaplatení vám e-mailom príde jednorazový kód do klientskej sekcie – tam zadáte firmu alebo osobu, rozpracované si môžete uložiť ako koncept a výsledok uvidíte hneď po spustení kontrol. Overenie platí 30 dní; opakované spustenie k tomu istému subjektu sa nepočíta znova. Ďalšie jednorazové overenia s tým istým e-mailom sa pripíšu do toho istého účtu a protokoly aj záznamy v ňom zostávajú. Strážca a hromadné preverenie sú len v balíkoch.",
      },
      {
        q: "Ako funguje „2 mesiace zadarmo“ pri ročnej platbe?",
        a: "Ak zaplatíte balík na celý rok vopred, zaplatíte len 10 mesačných platieb a dostanete 12 mesiacov služby. Napríklad Balík Pro stojí 249 € mesačne – pri mesačnej platbe 2 988 € za rok, pri platbe na rok vopred 2 490 €. Zmluva potom trvá najmenej do konca zaplateného roka; pri mesačnej platbe ju môžete vypovedať s mesačnou výpovednou lehotou.",
      },
      {
        q: "Aký je rozdiel medzi Balíkom Štart, Plus, Pro a Premium?",
        a: "Všetky preverujú všetkých 21 registrov a zdrojov a majú klientsku sekciu, koncepty a databázu preverení. Balík Štart je len preverenie partnerov, cena podľa počtu preverení. Balík Plus pridáva Strážcu (opakovaná kontrola do 50 partnerov), spätné preverenie, 75 preverení a 3 používateľov. Balík Pro má 100 preverení, 5 používateľov, Strážcu pre všetkých stálych partnerov, prácu so zoznamami v Exceli a smernicu o preverovaní partnerov. Balík Premium má neobmedzené preverenia, AML aj s programom vlastnej činnosti, jedno školenie ročne, prednostný kontakt na advokáta a prioritnú podporu. Ak si neviete vybrať, pripravíme balík na mieru.",
      },
      {
        q: "Načo je smernica o preverovaní partnerov?",
        a: "Je to interný dokument, ktorým sa firma rozhodne, že partnerov bude preverovať, a určí koho, kedy, kto preveruje a kto o obchode rozhoduje. Vyplníte ju v klientskej sekcii, firmu a štatutárov doplníme z registra a vytlačíte ju na podpis aj s prílohou pre zamestnancov. Je to vzor, nie právna služba – prispôsobíte si ho svojej firme. V Balíku Pro a Premium je v cene, inak stojí 49 € jednorazovo.",
      },
      {
        q: "Je v cene aj právna rada?",
        a: "Nie. Pri rizikovom náleze vám v balíku Premium sprostredkujeme prednostný kontakt na advokátsku kanceláriu; komunikácia s advokátom sa účtuje osobitne podľa hodinovej sadzby dohodnutej v zmluve.",
      },
      {
        q: "Ako funguje podpora a čo keď register neodpovedá?",
        a: "Podporu poskytujeme e-mailom v pracovné dni od 8:00 do 17:00, odpovedáme najneskôr nasledujúci pracovný deň. Stav všetkých zdrojov kontrolujeme každé ráno o 6:00. Keď register neodpovedá, aplikácia použije zálohu a uvedie, z akého dňa je posledný záznam; ak vám to nestačí, napíšte nám a overenie dokončíme.",
      },
      {
        q: "Čo s mojimi údajmi, keď skončím?",
        a: "Správca firmy si môže kedykoľvek stiahnuť všetky údaje v jednom súbore ZIP (preverenia, protokoly, AML záznamy, program, školenia). Záznamy AML uchovávame aj po skončení zmluvy 5 rokov od skončenia vzťahu s vaším klientom, ako to vyžaduje zákon; ostatné údaje zmažeme do 90 dní.",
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
        q: "Som v protokole a údaj nesedí. Čo môžem urobiť?",
        a: "Napíšte nám na info@obozretne.sk s predmetom „Námietka k údajom“. Do 30 dní záznam overíme priamo v registri, chybu v aplikácii opravíme a pri chybe v registri vám povieme, na koho sa obrátiť. Postup je na stránke Oprava údajov.",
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
