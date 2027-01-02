# Stav aplikácie – kontrolné body

Každý riadok je stav nasadený na Vercel, ku ktorému sa dá vrátiť. Návrat: `git checkout <tag>` na pozretie,
`git revert` alebo `git reset --hard <tag>` + push na skutočné vrátenie (po resete `git push --force-with-lease`).

## v1.1.0 – 3. 10. 2026 (tag `v1.1.0`, commit `8dfe900` + dokumentácia)

**Nasadené a funkčné na Vercel (projekt e-m):**

- Prihlásenie, správa používateľov a pozvánok, dvaja administrátori, audit preverení.
- Preverenie IČO so streamovaním výsledkov (každý zdroj sa zobrazí hneď, limit 25 s), tlačidlo „Skúsiť znova“ pri zdroji.
- Zdroje: RPO, RÚZ, Finančná správa (dlžníci, DPH, index spoľahlivosti, daň z príjmov – s kľúčom `FS_API_KEY`),
  Sociálna poisťovňa (index v Redis, cron 04:20), REPLIK (insolvencia/likvidácia – len riadky výsledkov),
  RPVS, médiá (Google News/Bing/DuckDuckGo + priame slovenské weby; štatutári, bývalé názvy, skratky).
- 9 kľúčových faktov advokáta, karta kontaktu, režimy Firma / Advokát, PDF protokol.
- AI záložné overenie len na tlačidlo (predvolene vypnuté), kľúč z env alebo od admina.
- Diagnostika `/api/diag` len pre admina; karta pokrytia sa klientovi nezobrazuje.

**Známe otvorené body k tomuto stavu:**

- Priame vyhľadávanie v slovenských médiách (`lib/sources/slovakMedia.ts`) zatiaľ neoverené proti skutočným webom.
- Prvé preverenie po nasadení vracia pri Sociálnej poisťovni „zoznam sa pripravuje“ – zoznam sa buduje na pozadí, treba kliknúť „Skúsiť znova“.
- Na Vercel majú byť zmazané `AI_AUTO_FALLBACK`, `AI_NO_API_SOURCES` a po prvom prihlásení `ADMIN_SETUP_CODE`.
- Médiá pre testovacie IČO 47244895 majú ukázať články z r. 2022 (NAKA/korupcia) – naživo ešte nepotvrdené.

**Testy:** `npm run typecheck`, `npm test` (offline) prechádzajú.

## v1.1.1 – 3. 10. 2026 – kompaktný PDF protokol

- PDF protokol prepracovaný na 2 strany A4 (predtým 5–6) pri zachovaní všetkých údajov: hlavička s názvom a IČO,
  verdikt s dôvodmi v dvoch stĺpcoch, kľúčové otázky, kontakt a poznámky ako text (nie formulár), identifikácia
  v troch stĺpcoch, kontroly ako riadky s číslovaným odkazom `[n]` a zoznamom „Odkazy na zdroje“ na konci.
- Stavy a skóre sú čitateľné aj bez tlače pozadia (rámčeky a farba textu namiesto farebných plôch).
- Kontrola: dev server s `DEMO_DATA=1`, prihlásenie, preverenie IČO 31318177 (rizikový) a 47244895, „Uložiť PDF protokol“ – očakávané 2 strany.

## v1.2.0 – 3. 10. 2026 – databáza preverených spoločností

- Stránka **Preverené spoločnosti** (`/account`, odkaz v hlavičke): všetky spoločnosti preverené kanceláriou, zoradené od posledného
  preverenia, s výsledkom, kým boli preverené a vekom preverenia („overené dnes / včera / pred X dňami“).
- Preverenie staršie ako **180 dní** je červené s poznámkou „odporúčame opakované preverenie“; filter „Len na opakované preverenie“, „Len moje preverenia“, hľadanie.
- Tlačidlo **↻ Preveriť znova** pri každej spoločnosti spustí nové preverenie; administrátor môže záznam odstrániť.
- Záznam vzniká pri každom preverení (`recordScan` v `/api/check`); staršie preverenia sa pri prvom načítaní doplnia z auditu.
- Kód: `lib/companies.ts`, `lib/ago.ts`, `app/api/companies/route.ts`, `app/components/CompanyList.tsx`, `app/account/page.tsx`; test `test/companies.test.ts`.

## v1.3.0 – 4. 10. 2026 – verejný web, objednávka, overuje spoločnosť sama

- **Verejný web na `/`**: prezentácia produktu (prečo overovať – judikatúra SD EÚ a § 69 ods. 14 zákona o DPH, čo overujeme, ako to funguje,
  pre koho, kancelárie URBAN & PARTNERS a LEXNERA Legal, dve verzie Štandard / Rozšírené, časté otázky), stránka `/pravny-zaklad`
  a objednávka `/objednavka` (ukladá sa do databázy, administrátor ju vidí v Administrácii → Objednávky z webu a mení stav; voliteľný `ORDER_WEBHOOK_URL`).
- **Klientska sekcia presunutá na `/app`** (`/app?ico=…`); `/account`, `/admin` a všetky API ostávajú za prihlásením; po prihlásení sa ide na `/app`.
  Verejné stránky sú indexovateľné, klientska sekcia má `noindex`.
- **Texty**: overenie vykonáva spoločnosť sama prostredníctvom poverených zamestnancov – nie advokát. Verzie sa volajú **Štandard** (`firma`)
  a **Rozšírené** (`advokat` – identifikátor ostal kvôli uloženým údajom). Protokol: „Vypracoval (poverený zamestnanec)“, „štandardné / rozšírené overenie“.
- Farby a kontakty kancelárií sú na jednom mieste: `app/site.css` (premenné `--s-*`) a `app/components/site/SiteShell.tsx` (`FIRMS`).
- **v1.3.1** – paleta podľa webov kancelárií (odmerané zo screenshotov): tmavý web, fialová `#7e31fb` a gradient `#170c28 → #2b1551` (URBAN & PARTNERS),
  zlatá `#c09040` / `#a67b30` a hnedočierna `#1e1512` (LEXNERA); písma Montserrat + Playfair Display (Google Fonts); karty kancelárií každá vo svojej farbe
  s textovými logotypmi. Skutočné logá (SVG) ešte treba doplniť.
- Kód: `app/page.tsx`, `app/pravny-zaklad/page.tsx`, `app/objednavka/page.tsx`, `app/site.css`, `app/components/site/SiteShell.tsx`,
  `lib/orders.ts`, `app/api/order`, `app/api/admin/orders`, `app/components/OrdersPanel.tsx`, `proxy.ts`; test `test/orders.test.ts`.

## v1.3.2 – 4. 10. 2026 – svetlá vlastná identita webu, prevádzkovateľ vs. odborná záštita

- Web má vlastnú svetlú identitu (pozadie `#faf9fc`, indigovo-fialová `#5b35c9` ako hlavná farba – zjemnená Urban `#7e31fb`, zlatá `#b8893a` – stlmená LEXNERA),
  mäkké prechody medzi časťami (tónované pozadia, žiadne ostré pásy); jediný tmavší pás „Pre koho“ sa rozplýva do pozadia, päta prechádza plynulo.
- Pokojnejšie nadpisy (bez hrozieb v titulkoch); právny obsah ostal v texte a na stránke Právny základ.
- **Prevádzkovateľ je samostatná s.r.o.** (`OPERATOR` v `SiteShell.tsx` – pracovný názov a e-mail treba nahradiť skutočnými), advokátske kancelárie sú
  „odborná záštita“ len s popisom a odkazom na ich web – bez adries, e-mailov a telefónov. Súhlas v objednávke a päta odkazujú na prevádzkovateľa.

## v1.3.3 – 4. 10. 2026 – názov Preverto (preverto.sk)

- Produkt sa volá **Preverto** („prever to“), doména preverto.sk; prevádzkovateľ pracovne Preverto s.r.o., e-mail info@preverto.sk.
  Všetko na jednom mieste: `PRODUCT`, `DOMAIN`, `OPERATOR` v `app/components/site/SiteShell.tsx`, hlavička aplikácie `app/components/Header.tsx`, titulky v `app/layout.tsx`.
- PDF protokol má v hlavičke značku preverto.sk. Úvodný titulok webu: „Prever to. Obchodného partnera preveríte rýchlo, spoľahlivo a s protokolom.“

## v1.3.4 – 4. 10. 2026 – klientska sekcia v palete webu

- Klientska sekcia (prihlásenie, preverenie, preverené spoločnosti, administrácia) používa rovnakú paletu a písma ako verejný web
  (indigovo-fialová `#5b35c9`, zlaté nadpisy kariet, Montserrat + Playfair Display). Premenné v `app/globals.css` `:root` + tmavý režim.
- **PDF protokol je nezmenený**: blok `@media print` v `globals.css` má vlastné farby aj písma (Inter/Georgia) a nezávisí od palety obrazovky.
- Web: bez FAQ a karty prevádzkovateľa; verzie ako porovnávacia tabuľka (Rozšírené prvé); poradie sekcií Prečo → Pre koho → Objednávka → Čo → Ako → O projekte.

## v1.3.5 – 4. 10. 2026 – logo

- Hlavné logo je **wordmark** „prever·to“ (`Wordmark` v `app/components/Logo.tsx`): „prever“ v indigovo-čiernej, „to“ v zlatej, indigová bodka; variant `onDark` pre pätu.
- **Symbol** (len kde treba znak): pečať – dvojitý kruh so zlatou fajkou (`Seal` tamtiež), favicon `app/icon.svg`. Paragraf § sa už nepoužíva – produkt nie je právna služba.
- Použitie: hlavička webu (s podtitulom „overenie obchodného partnera“), päta, hlavička klientskej sekcie („klientska sekcia“). PDF protokol nezmenený.

## v1.3.6 – 4. 10. 2026 – chýbajúce závierky za 2+ období

- Samostatný **kritický** nález (−40, verdikt NEODPORÚČAME), ak účtovná závierka chýba za dve a viac po sebe idúcich účtovných období
  (od poslednej uloženej alebo od vzniku spoločnosti) – nesplnenie povinnosti za 2+ období je dôvodom na zrušenie spoločnosti súdom (§ 68b ods. 1 písm. c) ObZ).
  Jedno chýbajúce obdobie ostáva upozornením (−12). Kľúčová otázka „Podala účtovnú závierku?“ to uvádza výslovne.
- Kód: `lib/sources/ruz.ts` (`missingFilingPeriods`, data `missingPeriods`, `dissolutionRisk`), `lib/keyfacts.ts`; test v `test/offline.test.ts`.
- **v1.3.7** – chýbajúce závierky sa posudzujú len za obdobia s uplynutou lehotou (`filingStatus` v `ruz.ts`): mladá spoločnosť, ktorá ešte nemusela podať,
  nemá za závierky žiadnu zrážku (len za vek); vznik v októbri–decembri posúva prvé obdobie o rok (§ 3 ods. 4 ZoÚ); jedno chýbajúce = −12, dve a viac = kritické −40.

## v1.4.0 – 4. 10. 2026 – indikátory rizika SKDP 03/2024

- Nová karta **Údaje o obchode a indikátory rizika**: smer obchodu, predmet (porovnanie s predmetom podnikania + pripomienka povolení pri regulovaných činnostiach),
  IBAN partnera (overenie v zozname bankových účtov platiteľov DPH FS – neoznámený účet = kritické, ručenie § 69 ods. 14 písm. c)), hodnota;
  9 indikátorov na posúdenie zamestnancom (vrátane platieb v hotovosti), tri stavy, zápis do protokolu, vplyv na verdikt (`lib/deal.ts`, `DealCard.tsx`, `/api/check/iban`).
- Automaticky: neaktívna spoločnosť (tržby < 1 000 €), spoločník v rizikovej jurisdikcii, časté zmeny spoločníkov, zmena vlastníka/štatutára za posledných 180 dní.
- Karta kontaktu: „Oprávnenie konať za spoločnosť je doložené (plná moc / poverenie)“ – indikátor (v).
- Virtuálne sídlo sa zámerne nerieši. Dokumentácia: `docs/ZDROJE.md` – sekcia Indikátory. Test `test/deal.test.ts`. PDF ostáva na 2 stranách.
- **v1.4.1** – IČO, ktoré sa v Registri právnických osôb nenájde, preverenie zastaví: zobrazí sa len karta „IČO sa v registri nenašlo“ s postupom
  (kontrola IČO, zahraničný subjekt, výpis z OR), ostatné registre ani indikátory sa nevyhodnocujú, záznam sa nezapíše do databázy preverených spoločností
  (audit ho eviduje s verdiktom `not_found`). Výpadok RPO (chyba API) sa od „nenájdené“ odlišuje – vtedy preverenie pokračuje.

## v1.5.0 – 4. 10. 2026 – názov Obozretne (obozretne.sk)

- Produkt premenovaný z Preverto na **Obozretne** (doména obozretne.sk, prevádzkovateľ pracovne Obozretne s.r.o., e-mail info@obozretne.sk) – Preverto kolidovalo s konkurenciou.
- Wordmark: „obozretne“ so zlatým prvým písmenom a zlatou bodkou (číta sa ako výrok „Obozretne.“); pečať s fajkou ostáva symbolom a faviconou.
- Úvodný titulok: „Obchodujte obozretne. Partnera preveríte rýchlo, spoľahlivo a s protokolom.“ PDF protokol má v hlavičke obozretne.sk.
- **v1.5.1** – ochrana údajov vo výstupoch: v protokole, PDF, JSON exporte, karte kontaktu a zozname preverených spoločností sa uvádza len **meno**
  povereného zamestnanca, nikdy e-mail („poverený zamestnanec“, ak meno nie je nastavené). E-maily ostávajú len v audite a v administrácii.
  Odporúčanie: administrátor nastaví používateľom mená (Administrácia → Používatelia).

## v1.6.0 – 4. 10. 2026 – pečať protokolu a overovacia stránka

- Pri „Uložiť PDF protokol“ sa konečný obsah (výsledky, manuálne overenia, údaje o obchode, karta kontaktu, poznámka, vypracovateľ) pošle na server,
  ten vypočíta **SHA-256 z kanonického JSON**, zapíše pečať (čas, odtlačok, verdikt, skóre, meno) do databázy (`seals:<scanId>`) a auditu a vráti ju;
  až potom sa otvorí tlač. Rovnaký obsah = rovnaká pečať a pôvodný čas; zmena obsahu = nová pečať #2, #3…
- Protokol tlačí riadok „Pečať protokolu #n: odtlačok … zapísaný dd. mm. rrrr hh:mm:ss · overenie: obozretne.sk/overit/<číslo>“ + úplný odtlačok.
- **Verejná stránka `/overit/<číslo protokolu>`** (bez prihlásenia, noindex): časy preverenia a pečatí, verdikt, skóre, odtlačky – bez osobných údajov.
  Pripravené pole `tsa` pre kvalifikovanú časovú pečiatku (RFC 3161 / eIDAS) od tretej strany.
- Kód: `lib/seal.ts`, `app/api/protocol/seal`, `app/overit/[scanId]/page.tsx`, `app/app/page.tsx` (`sealAndPrint`), `proxy.ts`; test `test/seal.test.ts`. Bez poplatkov.
- **v1.6.1** – overovacia stránka vyžaduje **náhodný overovací kód** (10 znakov, vytlačený v riadku „Pečať protokolu“ a v adrese
  `/overit/<číslo>/<kód>`). Číslo protokolu je z IČO a času uhádnuteľné, kód nie – bez neho stránka neukáže nič, ani existenciu protokolu
  (informácie o obchodných vzťahoch klientov nie sú odhaliteľné hádaním). 20 pokusov za hodinu z jednej adresy. `/overit/<číslo>` bez kódu zobrazí len formulár na jeho zadanie.

## v1.7.0 – 4. 10. 2026 – existujúca spolupráca a spätné preverenie (len Rozšírené)

- Nad vyhľadávaním (len verzia Rozšírené) prepínač **Nová spolupráca / Existujúca spolupráca od <dátum>**. Pri existujúcej sa preverenie vykoná
  normálne k dnešku a navyše každý zdroj doplní, čo bolo k rozhodnému dátumu zistiteľné: obchodný register (názov, sídlo, štatutári, spoločníci,
  zápisy o zrušení, vek, zmeny po dátume), register závierok (uložené k dátumu podľa dátumu podania, chýbajúce splatné obdobia vtedy), register úpadcov
  (konania pred / v roku / po rozhodnom dátume podľa spisovej značky), médiá (články pred dátumom). Zoznamy FS a SP: výslovne „k dátumu neoveriteľné“.
- Protokol: zvýraznený rámček „Spätné preverenie vyhotovené <dnes> k rozhodnému dátumu začiatku spolupráce <dátum>“ a blok „Stav k rozhodnému dátumu“.
  Verdikt a skóre vždy vyjadrujú dnešný stav; dátum vyhotovenia sa nikdy nemení (antedatovanie nie je možné). Pečať aj overovacia stránka nesú oba dátumy.
- API `/api/check?asOf=YYYY-MM-DD` – len pre používateľov Rozšírené, dátum v minulosti (≥ 1993). Databáza preverení ukladá dnešný dátum.
- Kód: `lib/retro.ts`, `lib/sources/{rpo,ruz,insolvency,news}.ts` (pole `data.asOf`), `app/app/page.tsx`, `lib/seal.ts` (`asOf` v odtlačku). Test `test/retro.test.ts`.
- Tlač zhustená (prázdne údaje o obchode = jeden riadok), všetky varianty protokolu na 2 stranách.
- **v1.7.1** – AI dohľadanie sa na verejnom webe už neuvádza (ostáva internou záložnou funkciou v klientskej sekcii na tlačidlo, predvolene vypnuté);
  demo meno vo všetkých ukážkach a testoch je Janko Mrkvička.

## v1.8.0 – 4. 10. 2026 – web: podstránky a náhľad skrátenej úvodnej strany

- Spätná väzba: príliš veľa textu na úvodnej strane, pôsobí chaoticky. Riešenie odsúhlasené: rozhodnutia súdov presunuté do `/pravny-zaklad`
  (nová časť „4. Kľúčové rozhodnutia a ustanovenia v skratke“), nové podstránky **`/co-overujeme`**, **`/ako-to-funguje`**, **`/pre-koho`**
  (verejné, v navigácii; na užších obrazovkách rozbaľovacie menu „Viac“).
- Úplná porovnávacia tabuľka verzií je na `/objednavka#porovnanie` (pod formulárom); na úvodnej strane bude len 7 kľúčových riadkov s odkazom.
- **Náhľad novej úvodnej strany na `/nahlad`** (noindex): úvod → Prečo overovať (jeden odsek, citát, odkaz) → tri karty-odkazy na podstránky →
  skrátená tabuľka → O projekte (karty kancelárií bez úvodného odseku) → záverečná výzva. Pôvodná úvodná strana `/` zatiaľ bez zmeny obsahu
  (len refaktor – zdieľané texty). Po odsúhlasení sa obsah `/nahlad` presunie do `app/page.tsx` a `/nahlad` sa zruší.
- Kód: `app/components/site/content.tsx` (REGISTERS, FEATURES s príznakom `key`, CASES, STEPS, AUDIENCES, `CompareTable`), `app/components/site/Hero.tsx`
  (`Hero`, `Firms`), `SiteShell.tsx` (`NavKey`, menu „Viac“), `app/site.css` (`.s-more`, `.s-why`, `.s-teaser`, kotvy pod hlavičkou), `proxy.ts` (PUBLIC).
- **v1.8.1** – skrátená úvodná strana nasadená na `/` (náhľad `/nahlad` zrušený); riadok tabuľky „Údaje o obchode a indikátory rizika podľa
  Bulletinu SKDP 03/2024“ premenovaný na „Indikátory rizika“ (odkaz na SKDP ostáva v poznámke úplnej tabuľky). Podtitul loga v jednom riadku.
- **v1.8.2** – verejná stránka **`/overit`** (vstup na overenie protokolu bez adresy z PDF: číslo protokolu + overovací kód, vysvetlenie, čo
  overenie ukáže); odkaz „Overiť protokol“ v navigácii (pod 1460 px v menu „Viac“) a v päte. Na stránke objednávky má úplná tabuľka verzií
  rovnakú šírku ako formulár (780 px); tlačidlá v hlavičke tabuliek na jednom riadku.
- **v1.8.3** – nadpisy „Náležitá starostlivosť…“ a „Samostatný projekt…“ na úvodnej strane na jednom riadku (`.s-head.wide`); päta má stĺpec
  **Právne dokumenty** (obchodné podmienky, ochrana osobných údajov, zmluva o spracúvaní údajov, cookies, právne upozornenie – zatiaľ stránky
  „dokument sa pripravuje“, šablóna `app/components/site/LegalPage.tsx`, zoznam `LEGAL_DOCS` v `SiteShell.tsx`); „Overiť protokol“ vypustené
  z hornej navigácie aj päty – odkaz je pod prihlasovacím formulárom (`/login`) a adresa je v PDF; objednávka: nadpis, formulár a tabuľka
  v jednom vycentrovanom stĺpci 780 px.

## v2.0.0 – 4. 10. 2026 – viacfiremný režim: každá firma vidí len svoje dáta

- **Model:** správcovia platformy (prevádzkovateľ; 2 – 3 účty, vznikajú výlučne cez `ADMIN_EMAILS` + `ADMIN_SETUP_CODE`, nedajú sa kúpiť ani
  vytvoriť v aplikácii) → **firmy** (klienti; názov, IČO, balík Štandard / Rozšírené, počet používateľských miest, stav aktívna / pozastavená)
  → **používatelia** firmy (patria práve do jednej firmy; počet obmedzený miestami). Správcu firmy zatiaľ nemáme – používateľov spravuje len prevádzkovateľ.
- **Oddelenie dát:** preverenia, databáza preverených spoločností, karty kontaktov, protokol činností a adresár kolegov sú uložené pod kľúčmi
  `org:<id>:…` (`lib/orgs.ts` → `orgKey`). Každé API určí firmu cez `orgScope()`: používateľ vždy len vlastnú (parameter `org` sa ignoruje),
  správca platformy musí firmu zvoliť (`?org=`, výber v hornej lište ukladaný v prehliadači), inak chyba – nikdy sa nespadne do cudzej firmy.
  Pečať protokolu nesie `orgId`/`orgName`; číslo protokolu patrí firme, ktorá ho zapečatila prvá. Verzia Štandard / Rozšírené je vlastnosťou firmy.
- **Prihlásenie:** pozastavená firma = jej používatelia sa neprihlásia a existujúce relácie prestanú platiť; používateľ bez firmy sa neprihlási.
- **Administrácia:** panel Firmy (založenie, balík, miesta, pozastavenie, poznámka; „Založiť firmu“ priamo z objednávky), používatelia zvolenej firmy
  (pridanie len do voľných miest, nový kód, blokovanie, meno, zmazanie), zoznam správcov platformy (len nový kód a meno), protokol činností
  s výberom firmy / platformy. Protokol PDF a overovacia stránka uvádzajú názov preverujúcej firmy.
- **Prechod:** pri prvom prihlásení po nasadení sa – ak existujú doterajšie dáta – založí firma `test` („Obozretne – test“, Rozšírené, 10 miest),
  doterajší používatelia sa do nej priradia a pôvodná databáza preverení, karty kontaktov a protokol činností sú pre ňu dostupné (`LEGACY_ORG`).
  Pri čistej inštalácii sa nič nevytvára. Správcovia platformy ostávajú bez firmy.
- Kód: `lib/orgs.ts`, `lib/auth/{users,guard}.ts`, `lib/{companies,contacts,audit,seal}.ts`, `app/api/admin/orgs`, `app/api/admin/users`,
  `app/components/{OrgsPanel,org,Header}.tsx`, `app/admin/page.tsx`. Testy: `test/orgs.test.ts` (oddelenie a prechod), aktualizované auth/companies/seal.
- **v2.0.1** – hodnotenie: strop upozornení 40 a bonusu +10 (upozornenia bez kritického nálezu = najviac „S výhradou“); právne skutočnosti z RPO
  sa zaraďujú (`classifyLegalFact`) – zlúčenia / splynutia, kde je spoločnosť nástupcom, už nie sú „konanie o zrušení“ (príčina skóre 0 pri veľkých a. s.,
  napr. Slovnaft), kritický postih za zrušenie sa počíta raz, záložné práva sú informácia; zmeny členov veľkých orgánov sa nehodnotia jednotlivo.
  RPO: jeden opakovaný pokus pri pomalej odpovedi. Chybné zdroje majú odkaz „Otvoriť“ na register aj v zozname manuálnych overení. FS OpenData: širšie
  rozpoznanie prehľadávateľných stĺpcov a diagnostika v chybovej správe. AI: poznámka o obmedzení (OpenAI bez otvárania stránok), kratší limit. Test `test/scoring.test.ts`.
- **v2.0.2** – RÚZ: zlyhanie načítania závierky už nevyzerá ako „závierka chýba“ (opakovaný pokus, inak výsledok „neúplný“ bez zrážky);
  pri viacerých účtovných jednotkách na IČO sa vyberie platná s najviac závierkami; zavedená spoločnosť bez jedinej závierky v RÚZ (6+ splatných
  období) = upozornenie na manuálne overenie (−12), nie kritický nález „34 období“ (Slovnaft). Manuálne overenie: poznámka „čo ste zistili“
  (ide do zhrnutia, nálezu a protokolu), manuálny výsledok má prednosť pred výsledkom AI, tlačidlo „Zahodiť výsledok AI“. `CheckResult.manual`.

## v2.1.0 – 4. 10. 2026 – registre bez API: priame dopyty servera a import Obchodného vestníka

- `lib/sources/public.ts`: diskvalifikácie, ÚVO, VšZP, Union – server položí dopyt priamo registru; prísne vyhodnotenie (nález / výslovne prázdny
  výsledok / inak manuálne). Výsledok nahradí manuálnu položku, inak ostáva manuálna s poznámkou „automatický dopyt sa nepodaril“.
- `lib/sources/ov.ts`: index Obchodného vestníka z XML vydaní (cron `/api/cron/ov` 04:40, ručný import `POST /api/admin/ov` s XML v tele,
  stav `GET /api/admin/ov`); kontrola „ov“ číta index, zaraďuje oznámenia a hodnotí 3 roky. Bez indexu ostáva manuálna.
- `/api/diag?source=<diskv|uvo|vszp|union>&ico=…&name=…` vráti všetky pokusy s výňatkami odpovedí; `/api/diag` ukazuje aj telo detailu zoznamu FS
  a stav indexu OV. Dôvera: výslovne ručne. CRE: poznámka o webovej službe (1,60 €), klient po registrácii.
- Klient: automaticky vyriešené „neverejné“ registre sa počítajú ako bežné kontroly; „Skúsiť znova“ funguje aj pre ne. Testy `test/public.test.ts`.
- **v2.1.1** – RPO: zmeny vlastníkov a štatutárov sa počítajú len ako skutočné zmeny osôb (zmena množiny mien), nie aktualizácie zápisu či
  opätovné zvolenie – pri Slovnafte odpadli „8 zmien štatutárov“ a „zmena štatutárneho orgánu pred 173 dňami“ (išlo o aktualizáciu zápisu
  jediného akcionára); pri orgáne nad 3 členov sa indikátor „zmena tesne pred obchodom“ hlási správne ako zmena vlastníka. Diagnostika
  `/api/diag?source=` vracia aj formuláre (action, metóda, polia), skripty a surový začiatok HTML – na doladenie dopytov do registrov bez API.
- **v2.1.2** – Administrácia → Diagnostika zdrojov: všetky zdroje (API aj bez API), surová odpoveď kľúčových adries pre dané IČO + výsledok
  kontroly, pri registroch bez API formuláre/skripty/HTML; „Spustiť všetky zdroje“ zloží jeden výstup (kopírovať / stiahnuť JSON).
  `/api/diag?source=<id>&ico=&name=` pre každý zdroj.
- **v2.1.3** – podľa prvej diagnostiky z produkcie: FS API vracia `searchable` ako reťazec oddelený čiarkou (opravené; daňoví dlžníci sa hľadajú
  len podľa názvu, DPH/IBAN podľa IČ DPH), skutočné slugy `ds_iz_ran` (index), `ds_dppos` (DPPO), `ds_dph_iban` (účty). Registre bez API:
  hlavičky prehliadača (justice.gov.sk vracal 403), prípravný krok s cookies (VšZP – vypnutie ochrany formulára, POST typ/nazov/docid/proceed),
  v diagnostike prehľadanie skriptov SPA (Union) na adresy API, odkazy na stránke a hľadanie datasetov na data.gov.sk (diskvalifikácie, ÚVO).
- **v2.1.4** – „bez záznamu“ pri registroch bez API vyžaduje, aby sa hlásenie o prázdnom výsledku týkalo hľadania (v okolí slovo záznam / dlžník /
  výsledok / subjekt) – druhá diagnostika ukázala, že VšZP by inak prešlo ako „bez záznamu“ bez istoty; dôkaz (úryvok) sa ukladá do výsledku.
  Diagnostika: okolie hľadaných reťazcov, vložené skripty, úryvky kódu z JS balíka (Union), varianty adries (justice.gov.sk bez www / http),
  stránka ÚVO s rozhodnutiami o zákaze účasti, hľadanie datasetov na data.slovensko.sk.
- **v2.1.5** – VšZP potvrdené (odpoveď „Nenašli sa žiadne záznamy.“ za hlavičkou tabuľky Obchodné meno · Obec · Ulica · PSČ · Pohľadávka);
  vyhodnotenie podľa registra (`judgeFor`): tabuľka bez IČO → počítajú sa dátové riadky. Register diskvalifikácií: justice.gov.sk blokuje
  adresy dátových centier → pokus cez **Edge runtime** vlastného nasadenia (`/api/edgefetch`, interný token zo SESSION_SECRET, povolené domény).
  Union: v diagnostike sa načítajú lenivé časti aplikácie (Debtors-*.js) a vytiahnu volania API. ÚVO: varianty `searchType` globálneho
  vyhľadávania, hodnoty výberu (`selects`) a text hlavného obsahu (`mainText`) v diagnostike.
- **v2.1.6** – Union: skutočné API portálu `POST /ehip-server/rest/debtors` (JSON; polia rplNazov, rplIco, suma) – skúšajú sa varianty názvu
  poľa pre hľadaný text, „bez záznamu“ len pri totalRows = 0. ÚVO: globálne vyhľadávanie `searchType=OSZ` (Osoba so zákazom), vyhodnotenie
  „N záznamov“ + blok s IČO a slovom zákaz. Register diskvalifikácií: justice.gov.sk vracia 403 aj cez Edge runtime → z Vercelu nedostupný
  (ostáva manuálne / AI; možnosť: proxy so slovenskou adresou).
- **v2.1.7** – AI: dvaja poskytovatelia naraz – kľúče na poskytovateľa (prostredie `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` alebo administrácia,
  šifrovane), správca prepína aktívneho poskytovateľa v Administrácii kedykoľvek (aj keď sú kľúče v prostredí), model na poskytovateľa;
  predvolený Claude. AI vypnutá s vysvetlením pre VšZP, Union (formulár / API – overuje server), Obchodný vestník (formulár) a Register
  diskvalifikácií (blokovanie); ÚVO cez globálne vyhľadávanie OSZ. Audit AI overení ide do protokolu firmy.
- **v2.1.8 – v2.1.9** – AI znova povolená pre VšZP, Union, Obchodný vestník a Register diskvalifikácií (na želanie: vyskúšať Claude web search na
  všetkých registroch; vypnutá ostáva len pre CRE a Dôveru). Zadania pre AI pri týchto registroch výslovne žiadajú „unknown“, ak sa stránka
  s výsledkom nedá otvoriť (nástroj web_fetch len načíta adresu – formulár nevyplní). Voliteľné hlavičky z prostredia: `ANTHROPIC_BETA`, `ANTHROPIC_WORKSPACE_ID` (kľúč organizácie bez
  pracovného priestoru hlási „API key is not scoped to a workspace“ – alebo vytvoriť kľúč priamo v pracovnom priestore).
- **v2.1.10** – Claude web_search bez `user_location` (API hlásilo „Country code SK is not supported“); prvé živé AI overenie s Claude.
- **v2.1.11** – Výsledok AI „unknown“ je v rozhraní zreteľný: štítok „AI nevedela overiť“, vysvetlenie, že AI otvorila len uvedené stránky
  a k výsledku vyhľadávania sa nedostala (nič nepotvrdila), v okne manuálneho overenia sa ukazuje zhrnutie AI namiesto pôvodného textu.

## v2.2.0 – 4. 10. 2026 – AI agent s prehliadačom na serveri

- **Agent s prehliadačom** (`lib/browser/session.ts`, `lib/ai/agent.ts`): pre registre za formulárom alebo aplikáciou (VšZP, Union, Obchodný
  vestník, Register diskvalifikácií, ÚVO) dostane model – Claude alebo OpenAI, podľa aktívneho poskytovateľa – nástroje `open_page`, `fill`,
  `click`, `press_enter`, `select_option`, `wait`, `read_page`. Headless Chromium beží na serveri (Vercel: `@sparticuz/chromium`; lokálne
  `CHROMIUM_PATH`; vzdialený prehliadač `BROWSER_WS_ENDPOINT` cez CDP – aj so slovenskou IP adresou pre justice.gov.sk). Model vidí kompaktnú
  snímku stránky (očíslované polia, tlačidlá, výbery, odkazy, tabuľky, text) a smie otvárať len oficiálne domény zdroja; obrázky/fonty sa nenačítavajú.
- **Nezávislá kontrola tvrdení** (`verifyAgentClaims`): „bez záznamu“ platí len po skutočnom odoslaní formulára a bez IČO pri údajoch o zázname
  na stránke s výsledkom; „nájdený“ len ak IČO alebo názov server naozaj videl. Dôkaz zo stránky s výsledkom dopĺňa server (`serverQuote`).
  Zamietnuté tvrdenie → „AI nevedela overiť“ s dôvodom. V rozhraní: režim (agent / webové vyhľadávanie), počet krokov, rozbaľovací záznam akcií.
- Ak prehliadač nie je k dispozícii, použije sa webové vyhľadávanie s poznámkou. `BROWSER_DISABLED=1` agenta vypne. Limit funkcie AI 300 s.
- Diagnostika: zdroj „Prehliadač na serveri“ – spustenie Chromia a snímky vstupných stránok Union / VšZP / OV / diskvalifikácií.
- ÚVO potvrdené naživo („Zadaný výraz nebol nájdený.“ pre Slovnaft, searchType=OSZ); pridaný dopyt podľa obchodného mena pred IČO.
  Union: API `/ehip-server/rest/debtors` vracia 401 pre priame volania (token aplikácie) → rieši agent s prehliadačom.
- Testy: `test/agent.test.ts` – skutočné Chromium proti lokálnemu registru, simulované API Claude aj OpenAI, kontrola tvrdení, zapojenie do aiCheck.
- **v2.2.1** – Vercel: do funkcií sa pribaľuje celý `playwright-core` (chýbal `browsers.json`) a celý `@sparticuz/chromium`.
- **v2.2.2** – Chromium na Verceli potvrdené (153.0.8010.0; portál Union sa načítal: pole „Zadajte priezvisko, IČO, obchodný názov, obec“,
  tlačidlo Hľadať, tabuľka s IČO a pohľadávkou, „1–10 z 81934“). Každé sedenie má vlastný prehliadač – zdieľaná inštancia po zavretí
  kontextu padala (`Target page … has been closed`, ERR_INSUFFICIENT_RESOURCES). **Union automaticky bez AI:** skriptovaný dopyt cez prehliadač
  (`lib/browser/flows.ts` – vyplní IČO, Hľadať, prečíta tabuľku; „bez záznamu“ len po skutočnom hľadaní, nie z úvodného zoznamu) ako záloha
  po API (401). Diagnostika: strop 25 s na stránku, klient čaká najviac 150 s a hlási prekročenie limitu.

## v2.3.0 – 4. 10. 2026 – výkon a škálovanie: vyrovnávacia pamäť výsledkov, oddelená funkcia prehliadača

- **Vyrovnávacia pamäť výsledkov** (`cache:check:<verzia>:<zdroj>:<IČO>` v Redise, TTL 6 h; médiá 2 h, Sociálna poisťovňa 12 h): registre sa
  menia nanajvýš denne, takže opakované preverenie toho istého IČO – iným používateľom, návratom k firme, obnovením stránky – je okamžité
  a nezaťažuje registre ani limity ich API (pripravené na tisíce preverení denne). Ukladajú sa len úspešné výsledky (nie chyby/manuálne);
  spolu s nimi údaje profilu, ktoré zdroj doplnil (RPO identifikácia, DIČ z RÚZ…). Výsledok z pamäte je označený „· uložené“.
  „Preveriť znova“ (`fresh=1`) pamäť obíde a obnoví; „Skúsiť znova“ pri zdroji zmaže len ten zdroj; spätné preverenie k dátumu pamäť nepoužíva.
- **Oddelená funkcia prehliadača** `/api/browser/flow` (interný token): Chromium (~80 MB) sa pribaľuje len k nej, k AI agentovi a k diagnostike
  (`outputFileTracingExcludes` pre ostatné). Hlavná funkcia preverenia ostáva malá → rýchly studený štart (pomalé „0 z 10“ po nasadení).
- Registre bez API majú vlastný limit 55 s (prehliadač + hľadanie), ÚVO/diskvalifikácie čakajú na RPO, ostatné sa spúšťajú hneď; funkcia
  preverenia 120 s. Pri neúspechu automatického dopytu sa pri manuálnej kontrole zobrazí dôvod („Automatický pokus: …“).
- Finančná správa: zrozumiteľná chyba, keď sa zoznam prehľadáva len podľa názvu (ds_dsdd) a názov nie je známy (identifikácia v RPO zlyhala).
- **v2.3.1** – Vyrovnávacia pamäť výsledkov je **predvolene vypnutá** (zmyslom preverenia je aktuálny stav registrov); zapína sa len vedome
  `CHECK_CACHE_MIN` (minúty) ako ochrana pred opakovaným načítaním tej istej firmy pri veľkej prevádzke. Oprava balenia Chromia: globálne
  vylúčenie zo stopovania odstránilo aj závislosti (`tar-fs` → „Cannot find package 'tar-fs'“); namiesto toho funkcia preverenia kód
  prehliadača vôbec neimportuje (volá `/api/browser/flow` cez HTTP, lokálne `SELF_ORIGIN`) a Chromium so závislosťami sa stopuje len
  do troch funkcií prehliadača (overené v stope zostavenia).

## v2.4.0 – 4. 10. 2026 – agent potvrdený naživo (Obchodný vestník), rýchlejší agent, OV skriptom bez AI

- **Prvé živé overenie agentom**: OpenAI gpt-5.5 cez prehliadač prešiel Obchodným vestníkom (11 krokov, ~60 s) – vyhľadal IČO Slovnaftu
  s dátumom od 3 rokov, prečítal tabuľku (len podania OR) → „bez záznamu“ s citátmi z výsledkovej tabuľky; serverová kontrola prešla.
- **Úvod bez AI (`searchPrelude`)**: server pred prvým volaním modelu sám prijme cookies, nájde pole IČO, vyplní ho, nastaví dátum „od“
  a odošle; model dostane rovno snímku výsledku a spravidla rozhodne bez jediného kroku (test: 0 krokov) – namiesto ~60 s okolo 10 – 15 s.
  Model môže zreťaziť viac akcií v jednej odpovedi. Záznam krokov obsahuje aj kroky servera.
- **Obchodný vestník bez AI**: skriptovaný dopyt cez prehliadač (`ovFlow`) pri každom preverení, keď import vydaní nie je zapnutý –
  oznámenia sa triedia ako pri importe XML (`classifyNotice`); negatívne = záznam, len podania OR / závierky = bez záznamu; viac strán = AI/manuálne.
  Diagnostika: zdroj „Obchodný vestník cez prehliadač“.

## v2.5.0 – 5. 10. 2026 – živý priebeh AI overenia

- Počas „Overiť cez AI“ sa pod tlačidlom (na karte aj v okne manuálneho overenia) priebežne vypisuje, čo agent práve robí – s časom od
  začiatku: „Otváram obchodnyvestnik.justice.gov.sk/…“, „Vypĺňam pole „IČO“: 31322832“, „Klikám na „Vyhľadať““, „Na stránke: tabuľka
  s 11 riadkami“, „AI vyhodnocuje stránku…“, krátke vety modelu o tom, čo robí a prečo, a nakoniec výsledok serverovej kontroly
  („Overené: bez záznamu …“ / „Tvrdenie AI zamietnuté: …“). Posledný krok je zvýraznený, hlavička ukazuje sekundy a počet akcií.
- Technicky: `/api/ai/fallback?stream=1` vracia NDJSON (`step` → `result` / `error`, srdcový tep každých 10 s); udalosti vznikajú
  v `BrowserSession` (akcie s popisom poľa/tlačidla podľa snímky, stručný popis stránky – titulok, tabuľka, počet, hlásenie o prázdnom
  výsledku), v agentovi (úvod servera, volania modelu, text modelu popri akciách) a v `aiCheck` (kontrola prehliadača, web, overenie).
  Model dostal pokyn písať pred akciami jednu krátku vetu (ide len do živého priebehu, nie do JSON výsledku).
- **v2.5.1** – Preverenie už nečaká na Register právnických osôb: pri pomalom API ŠÚ SR (vyhľadanie 2× 11 s + výpis) bolo „0 z 10“
  až 25 s, lebo všetky zdroje štartovali až po RPO. Teraz štartujú všetky hneď; podľa IČO idú RÚZ, Sociálna poisťovňa, REPLIK, RPVS
  a registre bez API, na meno čakajú len FS, médiá, ÚVO a diskvalifikácie – najviac 14 s, potom sa použije názov a sídlo z RÚZ.
  RÚZ čaká na údaje RPO najviac 6 s, výpis z RPO má limit 12 s. V karte „Preverujem…“ beží čas a po 12 s vysvetlenie pomalých registrov.
  Test: pri RPO oneskorenom o 3 s prídu Sociálna poisťovňa a REPLIK skôr.
- **v2.5.2** – Register právnických osôb: vyhľadanie so „zabezpečeným“ opakovaním (druhá súbežná požiadavka po 5 s, limit 18 s; predtým
  2× 11 s za sebou → „Časový limit vypršal (11s)“). **Záloha z Obchodného registra SR (orsr.sk)** – `lib/sources/orsr.ts`: vyhľadanie podľa
  IČO a aktuálny výpis (windows-1250) → obchodné meno, sídlo, právna forma, deň zápisu, oddiel/vložka, štatutárny orgán, spoločníci/akcionár,
  výmaz/likvidácia. Spustí sa, keď RPO neodpovie do 7 s alebo zlyhá; ak odpovie a RPO stále mešká, po 3 s sa použije (karta uvedie
  „podľa Obchodného registra SR (RPO neodpovedalo včas)“; história zmien štatutárov/vlastníkov sa vtedy nehodnotí). Pri chybe RPO
  odkaz „Otvoriť“ vedie na vyhľadanie IČO v orsr.sk. Diagnostika: zdroj „Obchodný register SR (orsr.sk)“ (surové HTML + rozpoznané údaje).
  Testy `test/orsr.test.ts` (výpis vo windows-1250, chyba RPO, pomalé RPO → záloha po ~10 s, obe nedostupné).
- **v2.5.3** – Web: v hornej lište je zlaté tlačidlo „Klientska sekcia“, „Objednať“ je biele (na mobile ostáva len Klientska sekcia, užšia).
- **v2.5.4** – Web: stránka Právny základ na celú šírku obsahu (1100 px, zarovnané s hlavičkou; predtým 800 px, úvod 720 px).

## v2.6.0 – 5. 10. 2026 – rýchly model AI ako predvolený

- Administrácia → Nastavenia AI: voľba **Rýchlosť overenia** – „Rýchly model (odporúčané)“ = Claude Haiku 4.5 (`claude-haiku-4-5-20251001`)
  / OpenAI GPT-6 Luna (`gpt-6-luna`), alebo „Štandardný model“ = `claude-sonnet-5` / `gpt-5.5`. Predvolene rýchly (aj bez uloženého
  nastavenia; `AI_SPEED=standard` v prostredí mení východiskovú hodnotu). „Vlastný model“ na poskytovateľa ostáva a voľbu prepíše.
  `AI_MODEL` z prostredia platí len, kým správca rýchlosť nezvolí.
- **Automatické zopakovanie**: ak kľúč rýchly model nepozná alebo model nepodporuje nástroj (napr. webové vyhľadávanie), overenie sa raz
  zopakuje so štandardným modelom – v živom priebehu „Rýchly model … nie je dostupný – skúšam štandardný …“, v protokole poznámka.
  „Otestovať spojenie“ v takom prípade otestuje aj štandardný model a zobrazí upozornenie. Chyby API obsahujú typ chyby (not_found_error…).
- Text v nastaveniach AI opisuje agenta s prehliadačom (predtým zastarané „AI vypnutá pre formuláre“, „30 – 90 s“).
- **v2.6.1** – Úvod bez AI našiel pole IČO aj na formulári Obchodného vestníka (ASP.NET: bez `<label>`, popis v susednej bunke, názov
  `ctl00$…$txtIco`) – `fieldKey()` odvodí kľúč z technického názvu, snímka berie popis aj z predchádzajúcej bunky / textu pred poľom.
  Vypĺňanie: neaktívne pole → okamžitá chyba „najprv zvoľ prepínač“ (predtým 8 s čakania), pole len na čítanie (výber dátumu) alebo zakryté
  → hodnota skriptom s udalosťami; klik pri zakrytom prvku skriptom; limity 3 – 4 s. Snímka označuje NEAKTÍVNE / len na čítanie.
  Predvolený model späť na **štandardný** (Haiku sa na OV zamotal: 63 s, 2× timeout dátumov) – rýchly ostáva na voľbu.

## v2.7.0 – 5. 10. 2026 – Jev (TypeSafe) na rýchle vyhodnotenie výsledku

- `lib/ai/jev.ts`: klient API `POST https://api.typesafe.ai/v1/systemone` (model `jev-latest`, otázka typu `choice`
  clean / found / unknown s pravdepodobnosťami a istotou). Kľúč `TYPESAFE_API_KEY` (alebo administrácia pri AI_ALLOW_ADMIN_KEY=1),
  v Administrácii → Nastavenia AI sekcia „Rýchle vyhodnotenie výsledku – Jev“: zapnutie, prah istoty (predvolene 85 %), test kľúča.
- **AI overenie**: po úvode servera (vyplnené IČO, odoslaný formulár) Jev vyhodnotí stránku; „bez záznamu“ s istotou nad prahom →
  hotovo bez LLM (server tvrdenie nezávisle overí podľa textu stránky, v protokole „Jev (TypeSafe) · server vyplnil formulár,
  Jev vyhodnotil výsledok“). Nález alebo nižšia istota → pokračuje Claude/OpenAI s odhadom Jev v zadaní (nález potrebuje detaily).
- **Automatické preverenie** (Union, Obchodný vestník cez prehliadač): keď pevné pravidlá výsledok neurčia, skúsi ho Jev – prijme sa
  len „bez záznamu“ nad prahom a bez IČO pri údajoch o dlhu na stránke.
- Popisy registrov pre Jev v `AI_SPECS[*].jev` (po anglicky – hlavný jazyk modelu; stránka je po slovensky, preto vysoký prah).
- Testy: Jev rozhodne „bez záznamu“ bez volania LLM (LLM 0 volaní); pri náleze len radí a rozhoduje LLM.

## v2.8.0 – 5. 10. 2026 – Prístupy k registrom v administrácii

- Nová karta **Administrácia → Prístupy k registrom** (`lib/access.ts`, `/api/admin/access`): prehľad, prečo zvyšné registre nie sú
  automatické a čo pomôže; **proxy pre registre blokujúce dátové centrá** (adresa `http://meno:heslo@host:port`, domény – predvolene
  justice.gov.sk, zapnutie, test: výstupná IP a krajina + dopyt do Registra diskvalifikácií) a **prístup k exportu Obchodného vestníka**
  (adresa s {date}, meno, heslo – použije ho nočný import). Heslá šifrovane (AES-256-GCM zo SESSION_SECRET); prostredie má prednosť
  (`REGISTRY_PROXY_URL`, `REGISTRY_PROXY_DOMAINS`, `OV_EXPORT_URL`…).
- Proxy používajú dopyty servera (`fetchWithTimeout` → undici `ProxyAgent` pre nastavené domény) aj prehliadač (kontext Playwright
  s proxy, keď register patrí medzi nastavené domény; v živom priebehu „Register ide cez proxy …“). Register diskvalifikácií skúša
  najprv priamy dopyt podľa IČO a priezvisk štatutárov (s proxy prejde), až potom Edge.
- `fold` presunuté do `lib/text.ts` (klientske komponenty už neťahajú serverový `lib/http`).
- Testy `test/access.test.ts`: lokálna proxy (CONNECT aj absolútne URL) – dopyt servera aj prehliadač idú cez ňu s prihlásením,
  iné domény priamo, vypnutie, šifrovanie, prístup k OV.

## v2.9.0 – 5. 10. 2026 – Záznam AI overení so súhrnom na zdieľanie

- **Administrácia → Záznam AI overení** (`lib/ailog.ts`, `/api/admin/ailog`, `AiLogPanel`): každé „Overiť cez AI“ a každý skriptovaný
  dopyt cez prehliadač (`/api/browser/flow` – Union, Obchodný vestník) sa uloží (posledných 200): register, IČO, model / Jev, výsledok,
  dôvod zamietnutia, čas, akcie so **stabilným popisom prvku** (name, popis, druh, vyplnená hodnota), stručné snímky navštívených stránok
  (polia formulára, tabuľky, text), živý priebeh. Tabuľka behov s filtrom podľa registra a detailom.
- **„Súhrn na zdieľanie“** (JSON, kopírovať / stiahnuť): za každý register počty výsledkov, priemerný čas, modely, koľkokrát rozhodol Jev,
  posledný úspešný postup ako „recept“ (len úspešné akcie: otvoriť URL → vyplniť pole name=… → kliknúť „…“) so záverečnou stránkou
  a posledný neúspech so všetkými stránkami a dôvodom. Podklad na prevod AI overenia na automatický dopyt bez AI (ako pri OV a Union).
- `BrowserSession`: `log[].target/value`, `pages` (max. 15 snímok, vstupná ostáva); `aiCheck` vracia `debug` (klientovi sa neposiela).
- Testy `test/ailog.test.ts` + kontrola cieľov akcií a snímok v teste agenta.
- **v2.9.1** – Podľa prvého súhrnu záznamu AI overení: **Obchodný vestník** vyhodnocoval len prvú stranu (10 z ~130 oznámení – riadok
  stránkovania „Aktuálna stránka: 1 2 … 13“ sa počítal ako oznámenie a stránkovanie sa nerozpoznalo) a filter „od“ sa nenastavil
  (polia od/do sú neaktívne, kým sa nezvolí prepínač rozsahu). Teraz: úvod servera zvolí najbližší nezaškrtnutý prepínač pred poľom
  „od“, vyplní od (3 roky) aj do; skript prepne na 100 záznamov na stránku a číta ďalšie stránky (klik na číslo strany podľa textu),
  kým sú oznámenia novšie ako 3 roky; riadky sa filtrujú podľa dátumu; neúplné čítanie bez nálezu = „neviem“. Union: dôkaz
  „Žiadne data · 0–0 z 0“. Test `test/ovflow.test.ts` (kópia štruktúry OV: prepínač, stránkovanie, nález na 2. strane, staré oznámenie).
- **v2.9.2** – Oprava právnych odkazov: ručenie odberateľa za DPH je v aktuálnom znení zákona č. 222/2004 Z. z. v **§ 69 ods. 13**
  (predpoklady písm. a) neprimeraná cena, b) personálne prepojenie, c) platba na účet nezverejnený v zozname FS), postup § 69b,
  osobitný spôsob úhrady § 69c – podľa Informácie FR SR 1/DPH/2026/I a odbornej tlače 2025/2026 (predtým § 69 ods. 14 – staré číslovanie).
  Zoznam platiteľov s dôvodmi na zrušenie registrácie už nie je opisovaný ako zákonný predpoklad ručenia, ale ako varovný signál;
  odstránené neisté odkazy na § 69 ods. 15 a § 81 ods. 4 písm. b). Upravené: úvod webu, Právny základ, karta právnych zdrojov,
  zistenie FS DPH, indikátory obchodu (cena, účet), karta obchodu, zadanie AI, ZDROJE.md.
- **v2.9.3** – `docs/ARCHITEKTURA.md`: živý dokument s diagramami (Mermaid) – celkový pohľad, priebeh preverenia, rozhodovací strom
  registrov bez API, AI agent a Jev, kto čo rozhoduje, zdroje a očakávané polia, dátové štruktúry (CheckResult, JSON modelu, Jev,
  záznam behu), testovanie a diagnostika, postup „AI → recept → skript“, konfigurácia. `test/docs.test.ts` stráži aktuálnosť
  (zdroje, zadania AI, premenné prostredia, testy, verzia); pravidlo v `CLAUDE.md`.
- **v2.9.4** – Chýbajúca účtovná závierka za minulý rok: **−15** (predtým −12) a odporúčanie vyžiadať si od partnera dôvod
  (`Finding.ask`); v karte RÚZ pole „Dôvod uvedený partnerom“ – zapíše sa do protokolu ako „Dôvod uvedený partnerom: …“ (skóre nemení,
  posúdenie je na zamestnancovi). Otázka aj pri 2+ chýbajúcich obdobiach (−40).
- **v2.9.5** – Chýbajúca účtovná závierka už nemôže skončiť „ODPORÚČAME“: LEXNERA Legal (závierka 2024, chýba 2025) mala
  100 − 15 + pozitíva = 92 → Odporúčame. Nové `Finding.cap = "caution"` – verdikt najviac „S výhradou“ a skóre najviac 84;
  použité pri chýbajúcej závierke za minulý rok a pri firme bez jedinej závierky v RÚZ.
- **v2.9.6** – Protokol bez čísla preverenia („Číslo preverenia ·“, „č.“ prázdne): číslo vznikalo až na konci preverenia (udalosť `done`);
  keď sa spojenie prerušilo skôr, rozhranie ticho ostalo pri neúplnom reporte bez čísla. Teraz server pošle číslo a čas hneď v `start`,
  počas behu posiela `ping` (10 s), pri prerušení sa nedokončené zdroje označia ako nedostupné s upozornením „Preverenie sa nedokončilo“,
  pečať prijme len platné číslo. Verdikt: nedostupné RPO alebo 3+ nedostupné zdroje → najviac „S výhradou“ (nie „Odporúčame“).
  PDF: okraje 2 cm zo všetkých strán (`@page margin: 20mm`), obsah sa zalamuje do šírky 170 mm (overené: okraje 19,8 / 20,8 / 20,3 mm).
- **Prevádzka 6. 10. 2026** – Register diskvalifikácií: diagnostika potvrdila `403 Forbidden nginx` z Vercelu v regióne `fra1`
  (priamo aj cez Edge) – blokované sú adresy dátových centier, zmena regiónu nepomáha. Proxy zo služby **Webshare**
  (účet v [zozname proxy](https://dashboard.webshare.io/14492237/proxy/list?authenticationMethod=%22username_password%22&connectionMethod=%22direct%22&proxyControl=%220%22&removeType=%22refresh_all%22),
  prvá adresa Poľsko/Varšava) je uložená v Administrácii → Prístupy; „Otestovať proxy“: **HTTP 200 za 1,1 s** – register je cez proxy dostupný. Ďalší krok: diagnostika „Register diskvalifikácií“ na reálnej firme (overenie čítania výsledkov). Údaje k proxy nie sú v repozitári.
- **v2.9.7** – Register diskvalifikácií: cez proxy stránka vracia 200, ale je to len obal WordPress – samotný register je aplikácia React
  (`obcan.justice.sk/pilot/isu`, API `obcan.justice.sk/pilot/api/ress-isu-service/v1`), preto GET dopyt nenájde výsledky. Diagnostika
  „Register diskvalifikácií“ teraz pridá `browserCapture`: otvorí stránku v prehliadači cez proxy, zaznamená dopyty XHR/fetch s odpoveďami,
  skúsi hľadanie podľa IČO a priezviska štatutára. `obcan.justice.sk` ide cez proxy vždy (spolu s justice.gov.sk), ostatné justice.sk
  (REPLIK) priamo. Test `test/diskvcapture.test.ts`.
- **v2.9.8** – Register diskvalifikácií automaticky: diagnostika v prehliadači odhalila API aplikácie Infosud
  `GET obcan.justice.sk/pilot/api/ress-isu-service/v1/diskvalifikacia?page=1&size=10` → `{ numFound: 992, page, size, updateDate: "30.09.2026",
  filterList, <zoznam> }`. Nový `lib/sources/diskv.ts`: celý register sa stiahne (stránkovanie, cez proxy Webshare), drží 6 h v Redise
  a obnovuje denne cronom `/api/cron/ov`; štatutári z RPO sa porovnajú podľa mena a priezviska (bez titulov a diakritiky), firma podľa IČO.
  Zhoda IČO → kritické −25; zhoda mena → „možná zhoda“ −25, verdikt najviac S výhradou a otázka na overenie totožnosti (RPO nemá dátum
  narodenia); bez zhody pri úplnom registri → „Bez záznamu“ so stavom registra. Diagnostika ukáže ukážku odpovede API, skúšku parametrov
  vyhľadávania a zhody v celom indexe. Test `test/diskv.test.ts`.
- **v2.9.9** – Register diskvalifikácií bez sťahovania registra: v2.9.8 sťahovala celý register (≈ 1 000 záznamov) do Redisu – zrušené.
  Teraz každé preverenie položí API Infosud dopyt podľa IČO a podľa priezviska každého štatutára (`?<param>=…&page=1&size=50`),
  vrátené záznamy porovná s menom a priezviskom. Ukladá sa len názov parametra vyhľadávania (zistí sa výrazom, ktorý musí vrátiť
  `numFound = 0`). Cron `/api/cron/ov` register neobnovuje. Diagnostika ukáže parameter a odpovede dopytov podľa IČO a mien.
- **v2.9.10** – Register diskvalifikácií overený na skutočnom API (diagnostika 6. 10. 2026): parameter vyhľadávania `query` (ostatné
  ignoruje – vrátia všetkých 992), „Szabó“ → 3 záznamy (Štefan, Roland, Adrian – žiadny nie je Gabriel → bez zhody). Záznam má
  `meno, datumRozhodnutia, sud, adresa` (IČO ani dátum narodenia nie). Protokol pri možnej zhode uvedie meno, dátum rozhodnutia, súd
  a adresu a otázka odporučí porovnať adresu s obchodným registrom. Časté priezviská: ďalšie strany výsledkov (najviac 4 × 50).
  Diagnostika už neskúša stránku justice.gov.sk (len obal), ale API.
- **v2.9.11** – Obchodný vestník (`obchodnyvestnik.justice.gov.sk`) od zapnutia proxy pre justice.gov.sk zbytočne išiel cez proxy
  (subdoména) – pomalšie a prenos dát cez platenú proxy pri každom preverení. Nové `DIRECT_HOSTS` v `lib/access.ts` (vždy priamo),
  skript OV otvára prehliadač len pre svojho hostiteľa. Cez proxy idú len www.justice.gov.sk a obcan.justice.sk (register diskvalifikácií).
- **v2.10.0** – Archív zapečatených protokolov: Môj účet → „Archív zapečatených protokolov“ (dátum, firma, verdikt, číslo protokolu,
  **overovací kód**, kto, odkaz na overenie). Pri pečatení sa ukladá aj zapečatený obsah (kanonický JSON, gzip, ~4–15 kB) → stránka
  `/protokol/<číslo>/<poradie>` protokol znova zobrazí, server prepočíta odtlačok („Obsah zhodný s pečaťou“) a dá sa znova vytlačiť do PDF
  s tou istou pečaťou. Staršie pečate sa doplnia z auditu (kód áno, obsah nie). Úložisko: Upstash Redis (pri 100 pečatiach denne ≈ 0,5 MB/deň).
- **v2.10.1** – Záťažová skúška v Administrácii: vlny súbežných preverení (predvolene 5 → 10 → 25 → 50, pauza 30 s) z prehliadača
  správcu cez `/api/check?loadtest=1` – naostro (skutočné registre, každé preverenie vo vlastnej funkcii), bez zápisu do zoznamu firiem
  a auditu. Výsledok za vlnu: p50/p95/max celého preverenia, čas po prvý výsledok, počet inštancií Vercelu a región, pre každý zdroj
  OK / nedostupný / manuálne / obmedzovanie (403, 429, 503, časový limit) s ukážkou chyby. Skúška sa sama zastaví, keď registre začnú
  odmietať. „Kopírovať výsledok“ → JSON pre vývoj. Test `test/loadtest.test.ts`.
- **v2.10.2** – Záťažová skúška 6. 10. 2026 (5 → 10 → 25 → 50 súbežných, 90 preverení naostro): 0 zlyhaní, žiadne obmedzovanie registrami,
  7–8 inštancií vo fra1; API zdroje rýchle aj pri 50 (FS 0,15 s, RPO p95 10,6 s, RÚZ p95 6,3 s). Celé preverenie však ~50 s už pri 5 súbežných
  → brzdí ho limit registrov bez API (55 s), nie záťaž. Oprava chyby: pri vypršaní limitu sa do výsledku dali **všetky** registre bez API
  ako manuálne – aj tie, ktoré už boli overené (diskvalifikácie 11/50, OV, Union v skúške). Teraz ostanú hotové výsledky a manuálny je len
  register, ktorý neodpovedal (s dôvodom „neodpovedal do 55 s“). ÚVO: 7 s na pokus, strop 15 s. Manuálne kontroly majú `durationMs`
  a záťažová skúška ukazuje dôvod neúspechu (autoNote). Test v `test/offline.test.ts` (visiace ÚVO, limit 4 s).
- **v2.10.3** – Záťažová skúška (vlna 10) po v2.10.2: celé preverenie p50 **12,6 – 17,7 s** (predtým ~50 s); p95 52 s spôsobil
  Obchodný vestník v prehliadači. Opravy: Chromium (@sparticuz) sa rozbaľuje len raz na inštanciu (súbežné spúšťanie padalo na
  „spawn ETXTBSY“ – Union 4/10, OV), opakovaný pokus pri ETXTBSY; najviac 3 prehliadače naraz v inštancii (`BROWSER_MAX_PER_INSTANCE`),
  ďalšie čakajú; strop skriptu v rámci preverenia OV 25 s, Union 30 s (diagnostika 50 s). Záťažová skúška exportuje aj neúspešné behy
  (`failedRuns`). ÚVO: pokusy vrátia stránku, ktorú nevieme vyhodnotiť – treba diagnostiku ÚVO. Test `test/browserpool.test.ts`.
- **v2.10.4** – ÚVO: register pri prázdnom výsledku už nepíše „0 záznamov“, ale „Zadaný výraz nebol nájdený.“ – kontrola preto vždy
  končila manuálne. Nové: „nebol nájdený“ pri dopyte podľa IČO (IČO je v odpovedi) = bez záznamu; pri hľadaní podľa názvu sa pokračuje
  dopytom podľa IČO. Záťažová skúška (vlna 10, v2.10.3): 10/10 dokončených, celé preverenie p50 26,4 s / max 27,1 s (strop OV 25 s funguje),
  Union 10/10 (11 s), ETXTBSY zmizlo; Obchodný vestník v prehliadači pri súbežnosti zlyháva (1/10 – Enter 8 s / limit 25 s).
- **v2.10.5** – AI overenie Obchodného vestníka išlo cez proxy (agent smie aj na justice.gov.sk) – zbytočne pomalšie a prenos cez platenú
  proxy. `BrowserSession.open(hosts, startUrl)`: o proxy rozhoduje hostiteľ prvej stránky (OV priamo, register diskvalifikácií cez proxy).
  Text manuálnej kontroly OV už netvrdí „import nie je zapnutý“, ale že vyhľadávanie v OV neodpovedalo včas (ochrana proti robotom)
  a odporúča AI overenie alebo ručné overenie. Prístup k exportu OV (štruktúrované údaje XML) vybavuje Monika – postup: registrácia
  na portáli OV, registračné číslo (pošta/osobne), aktivácia, žiadosť na redakciu OV, vzorka XML, rola „Export/Stiahnutie Xml podaní“.
- **v2.11.0** – Právne obhájiteľné výsledky (podnet: protokol uvádzal „Bez záznamu – vyhodnotil Jev, istota 96 %“ a kroky „fill e26“):
  - **Jev už nikdy nerozhoduje** – v agentovi ani v skriptoch (Union, OV) je len orientačný odhad v zázname behu; výsledok do protokolu
    ide len s dôkazom zo stránky (pevné pravidlá alebo citát overený serverom). Predtým mohol Jev uzavrieť OV „bez záznamu“ aj z prvej
    strany výsledkov.
  - **AI overenie Obchodného vestníka** najprv spustí pevný postup servera (všetky strany výsledkov, triedenie podaní podľa druhu); AI
    sa použije len keď skript nerozhodne a „bez záznamu“ od AI sa pri OV neuzná (len pevný postup po prečítaní všetkých strán).
  - **Dôkaz OV v protokole**: „obdobie 06.10.2023 – 06.10.2026, prečítané všetky výsledky (N podaní na M stranách); druhy podaní:
    Podanie Obchodného registra (n), …; žiadne oznámenie o likvidácii, konkurze, reštrukturalizácii, zrušení, znížení základného imania,
    výzve veriteľom ani dražbe“; nálezy s dátumom v tvare DD.MM.RRRR.
  - **Kroky ľudskými slovami** („Vyplnené pole „IČO“: 31322832“, „Zvolená možnosť …“, „Kliknuté na „Vyhľadať podania““) – v AI aj pri
    skripte („Postup overenia v registri“); `lib/browser/steps.ts` (bez Chromia, použiteľné aj vo funkcii preverenia).
- **v2.11.1** – Falošné „NIE JE v zozname daňových dlžníkov“: HZ Stavby s.r.o. (50790030) má podľa zistenia používateľky daňový
  nedoplatok 206 971,18 € od 21. 9. 2026, preverenie uviedlo, že dlžníkom nie je. Zoznam `ds_dsdd` v OpenData FS sa dá prehľadávať len
  podľa názvu a obce (bez IČO) – nenájdenie podľa názvu teda nie je dôkaz. Odteraz: nenájdené len podľa názvu = **manuálna kontrola**
  s vysvetlením („overte podľa IČO v zozname FS“), kľúčový fakt „nedoplatky“ = nezistené; nález ostáva kritický (−45). Hľadanie podľa
  názvu číta až 10 strán výsledkov (podobné názvy). Kontrola ukladá stopu vyhľadávania (`trail`: stĺpec, hodnota, počet riadkov, zhoda) –
  podklad na diagnostiku, prečo sa HZ Stavby nenašla (iný zápis názvu / obce, alebo OpenData ešte nemá dlh z 21. 9.).
- **v2.11.2** – Príčina falošného „nie je dlžník“ pri HZ Stavby s.r.o.: zoznam FS má subjekt s adresou **Gergeľova 423/11, 95112 Ivanka
  pri Nitre** (web FS 7. 10. 2026, nedoplatok 206 971,18 €) – porovnanie vyžadovalo aj zhodu obce so sídlom z RPO, a tá sa líšila, takže
  riadok sa zahodil. Odteraz: zhoda celého obchodného mena vrátane právnej formy (bez ohľadu na medzery, bodky, veľkosť písmen) stačí –
  obchodné meno je v SR jedinečné; obec sa vyžaduje len pri zhode začiatku mena. Nález uvádza záznam zo zoznamu (meno, ulica, PSČ, obec)
  a sumu v tvare 206 971,18 €.
- **v2.11.3** – Daňoví dlžníci: hľadá sa vždy **celým obchodným menom vrátane právnej formy** (podnet používateľky), s variantmi zápisu
  právnej formy (s.r.o. / s. r. o. / spol. s r. o., a.s. / a. s.); meno bez právnej formy len ako posledný pokus. Riadok sa uzná, len ak
  sa celé obchodné meno zhoduje (`companyKey`: bez diakritiky, medzier, bodiek, právna forma zjednotená) – „HZ Stavby Nitra s.r.o.“ ani
  „HZ Stavby a.s.“ sa nezamenia; obec sa už neporovnáva.
- **v2.11.4** – Oprava textu o lehote na uloženie závierky (podnet používateľky): závierka sa podáva s daňovým priznaním do 31. 3.;
  pri predĺžení lehoty najneskôr do 30. 6., do 30. 9. len pri zdaniteľných príjmoch zo zahraničia (predtým nepresne „lehota uplynula 30. 6.,
  pri predĺžení 30. 9.“). Logika sa nemení: chýbajúca závierka za minulý rok sa vyhodnocuje až od 1. 10., keď uplynula aj najdlhšia lehota.
  Otázka na partnera už neuvádza „predĺžená lehota“ ako možný dôvod (po 30. 9. už neobstojí).
- **v2.11.5** – Obchodný vestník (HZ Stavby, 8. 10. 2026): pevný postup padal na „Vyhľadať podania – Timeout 25000ms“. Príčina:
  prepínač rozsahu dátumov na OV spúšťa ASP.NET AutoPostBack – formulár sa o chvíľu prekreslí, značky prvkov zo snímky prestanú platiť
  a dátumy sa nevyplnili. Opravy: `BrowserSession.resolve` – ak značka neexistuje, nová snímka a ten istý prvok podľa druhu a názvu;
  klik skriptom s limitom 5 s (nie 25 s); úvod servera po prepínači čaká, kým pole „od“ ožije, a po prekreslení doplní IČO znova.
  AI pri OV: neotvára detaily podaní (sťahujú sa ako súbory), limit 90 s namiesto 240 s. Test AutoPostBack v `test/ovflow.test.ts`.
- **v2.11.6** – **Záznam vyhľadávania pri každej kontrole** (podnet: „nestačí ‚nebolo tam‘, treba vedieť, koľko záznamov sme prešli“ –
  viackrát sme prehliadli zle nastavený zdroj). Každá kontrola nesie `search: SearchLog[]` – dataset (a celkový počet záznamov, stav k
  dátumu), každý dopyt (podľa čoho, hodnota, odkaz na zopakovanie, vrátených záznamov, zhoda, poznámka), pravidlo zhody a vzorku
  nezhodných záznamov. Na obrazovke aj v protokole riadok „Prehľadané: … – podľa X „Y“ – vrátil N záznamov, zhoda M …“, po rozkliknutí
  zoznam dopytov s odkazmi „dopyt ↗“ (v tlači URL). Pokrýva FS (dlžníci – každý variant mena, DPH, index, daň z príjmov), Sociálnu
  poisťovňu, REPLIK, RPVS, RPO (aj záloha ORSR), RÚZ, médiá, OV (index aj prehliadač – prečítané riadky, strany, obdobie), registre
  bez API (ÚVO, VšZP, Union – počet „x–y z N“), register diskvalifikácií (dopyt podľa IČO a priezvisk štatutárov, stav registra).
  Aj neúspech má záznam: čo sa pýtalo, kde a prečo výsledok nie je (chyba, vypnutý prehliadač, chýbajúci index). Kontrolu stráži
  `test/offline.test.ts` (každá kontrola okrem CRE/Dôvery musí mať `search`).
- **v2.11.7** – Kontrola správnosti po preverení HZ Stavby s.r.o. (50790030), opravy nájdených medzier:
  **Register diskvalifikácií** preveruje okrem súčasných štatutárov aj bývalých štatutárov za posledné 3 roky (`profile.formerStatutory`
  z histórie RPO – pri zmene osôb tesne pred obchodom je bývalý konateľ rovnako dôležitý) a spoločníkov – fyzické osoby; právnické osoby
  (MAOTA s.r.o.) sa v registri osôb nehľadajú (`lib/names.ts` `isLegalEntity`). Záznam vyhľadávania označuje dopyt podľa role (štatutár /
  bývalý štatutár / spoločník), nález uvádza rolu a dátum skončenia funkcie.
  **Daňoví dlžníci:** výška nedoplatku sa v nálezе nezobrazila (názov stĺpca v OpenData nezodpovedal očakávaniu) – `debtAmount` berie stĺpec
  podľa názvu (suma / nedoplatok / dlh / výška / daň / eur) a inak jedinú sumu s desatinami; záznam vyhľadávania vypisuje polia záznamu,
  aby bolo vidieť, čo zoznam skutočne vracia. **VšZP / registre bez API:** dôkaz „bez záznamu“ začína hlásením registra („Nenašli sa žiadne
  záznamy“), nie hlavičkou tabuľky pred ním. **Union:** osem pokusov API s HTTP 401 je v zázname jeden riadok. **Médiá:** vlastník – firma
  sa hľadá ako firma („MAOTA“), nie ako osoba („MAOTA s r o“); kontext „advokát“ pri osobách len pri advokátskej kancelárii, inak „konateľ“;
  keď vyhľadávače (Google News, Bing, DuckDuckGo) nevrátia na žiadny dopyt nič (zablokovaný server), je výsledok „informácia“ s vysvetlením,
  nie „bez záznamu“. **RÚZ:** mikro účtovná jednotka (Úč MÚJ) nemá riadok „čistý obrat“ – tržby = súčet riadkov „Tržby z predaja …“;
  prázdna bunka záväzkov = 0 € (predtým „–“).
- **v2.11.7a** – Diagnostika registra diskvalifikácií bez zadaných mien načíta osoby z RPO (ako skutočné preverenie) a vypíše ich
  s rolami (`persons`); dopyty podľa priezvisk sú tak v diagnostike vidieť aj bez parametra `name`.
- **v2.11.8** – **„Overiť v zdroji“ s výrazom do schránky.** Odkaz otvorí register a zároveň skopíruje presne ten výraz, ktorý treba
  vložiť do vyhľadávania (IČO; pri zoznamoch FS celé obchodné meno, lebo zoznam dlžníkov IČO nemá; pri registri diskvalifikácií
  priezvisko – postupne všetky preverované osoby), a pod odkazom ukáže pokyn, do ktorého poľa ho vložiť (`app/components/VerifyLink.tsx`).
  Stránky s formulárom POST alebo aplikácie (FS zoznamy, VšZP, Dôvera, Union, OV, diskvalifikácie, CRE) sa z odkazu predvyplniť nedajú –
  prehliadač nedovolí cudzej stránke vyplniť polia. Kde register prijíma výraz v adrese, je už v odkaze: ORSR (`hladaj_ico.asp?ICO=`),
  RÚZ (`simplesearch?ico=`), REPLIK (`?query=`), Sociálna poisťovňa (`?search=`), RPVS (detail partnera), ÚVO (nové: globálne
  vyhľadávanie `globalSearch=IČO&searchType=OSZ` aj pri manuálnej kontrole), Google/FinStat.
- **v2.11.8a** – Dôvera: odkaz „Overiť v zdroji“ otvorí zoznam dlžníkov rovno s výsledkom pre IČO
  (`zoznam-dlznikov?q=<IČO>` – zistila používateľka).
- **v2.11.9** – (1) Logo v hlavičke klientskej sekcie vedie na úvodnú stránku (predtým na /app). (2) **Ďalšie právne skutočnosti
  z obchodného registra** (podnet: IČO 50 565 516 – „Dňa 20.03.2024 sa začalo konanie o zrušení spoločnosti pred Mestským súdom
  Bratislava III, č. k. B1-48CbR/256/2022“ sa nevyhodnotilo): RPO túto sekciu niekedy neuvádza alebo mešká. Odteraz, keď RPO nemá žiadnu
  „ďalšiu právnu skutočnosť“ (alebo sa výpis s históriou nenačítal), sa súbežne načíta aktuálny výpis z orsr.sk a sekcia „Ďalšie právne
  skutočnosti“ sa vyhodnotí rovnakým triedením (`legalFactFindings`: konanie o zrušení / výmaz / likvidácia = kritické −60, konkurz /
  exekúcia / reštrukturalizácia = upozornenie, zlúčenie a záložné právo = informácia); nález je označený „[výpis ORSR – v RPO chýba]“
  a záznam vyhľadávania uvádza počet zápisov a rizikových. Tú istú sekciu vyhodnocuje aj záloha identifikácie z ORSR (`fromOrsr`,
  predtým ju ignorovala). `orsr.ts`: `orsrEntries` (zápisy sekcie s dátumom „od“), `OrsrResult.legalFacts`. Test v `orsr.test.ts`.
- **v2.11.10** – Podnety z preverovania (14. 10. 2026):
  (3) **Odkazy „Overiť v zdroji“ pri zoznamoch FS** vedú priamo na stránku príslušného zoznamu (`FS_LIST_URL`: daňoví dlžníci, DPH /
  dôvody na zrušenie / vymazaní, index daňovej spoľahlivosti – stránka s filtrom IČO, daň z príjmov PO, spotrebné dane, bankové účty),
  nie na všeobecný prehľad zoznamov.
  (4) **Daňové priznanie k dani z príjmov:** zoznam FS uvádza len subjekty s nenulovou daňou, preto „nie je v zozname“ nič nehovorí.
  Keď subjekt v zozname nie je, kontrola doplní údaj z Registra účtovných závierok – závierka sa ukladá spolu s priznaním, takže uložená
  závierka za očakávaný rok = priznanie podané; z výkazu ziskov a strát sa číta riadok „Daň z príjmov“ (nulová daň / strata vysvetľuje,
  prečo subjekt v zozname FS nie je). Chýbajúca závierka za očakávaný rok = upozornenie. Kľúčový fakt uvádza zdroj (zoznam FS /
  závierka v RÚZ).
  (5) **Registrácia pre spotrebné dane** – nová informačná kontrola `fs-excise` v časti Dane a DPH: druh dane, druh subjektu, dátum
  registrácie; bez vplyvu na hodnotenie.
  (6) **Dlžníci Sociálnej poisťovne:** nález uvádza dlžnú sumu v tvare „5 434,41 €“ a tiež stĺpec „Chýbajúce podklady za obdobie“
  (SP zapisuje aj subjekty bez dlžnej sumy, ktoré nepodali mesačné výkazy); index v Redise nesie aj toto pole a hlavičku súboru SP,
  záznam vyhľadávania vypisuje stĺpce súboru a nájdený záznam – ak by sa suma nenašla, je vidieť, v ktorom stĺpci je.
  (7) **Dôvera** ostáva manuálna: stránka je chránená overením „nie som robot“ a Dôvera automatizované overovanie výslovne zakazuje –
  obchádzanie ochrany sa nerobí; odkaz otvorí zoznam s IČO v adrese, po overení v prehliadači sa výsledok zobrazí sám.
- **v2.11.11** – (9) **Obchodný vestník:** pri náleze sa vypíšu všetky negatívne oznámenia (každé ako samostatný nález s druhom,
  dátumom a subjektom; postih raz za druh), nie len prvé; „Upovedomenia a výzvy exekútorov“ sa triedia ako exekúcia (upozornenie −20),
  „Oznámenie súdu súvisiace so zrušením spoločnosti a dodatočnou likvidáciou“ ako likvidácia (kritické). Súhrn uvádza počet prečítaných
  podaní. (10) **ÚVO:** dopyt podľa IČO ide prvý (len ten dáva „Zadaný výraz nebol nájdený“ = bez záznamu), podľa názvu až potom;
  limit 12 s na dopyt, 20 s spolu (predtým 7 s / 15 s – pri pomalom ÚVO sa IČO dopyt nestihol a výsledok padal na manuálne overenie,
  hoci register záznam nemal). (8) Zdravotné poisťovne: zamestnávateľ odvádza poistné za zamestnancov do všetkých troch poisťovní,
  preto sa overujú všetky (VšZP, Dôvera, Union) – „jedna poisťovňa“ platí len pre fyzickú osobu / SZČO.
- **v2.11.12** – (11) **ÚVO aj podľa mien osôb:** popri IČO a názve sa register osôb so zákazom prehľadá súbežne podľa mien
  štatutárov a spoločníkov – fyzických osôb (bez titulov, najviac 4); zhoda mena = možná zhoda (upozornenie −15, strop S výhradou,
  otázka na overenie totožnosti), nie nález; súhrn uvádza preverené osoby. (12) **Exekúcie – nová kontrola `exek`:** poverenia na
  vykonanie exekúcie zo zoznamu MS SR (aplikácia Infosud, `obcan.justice.sk/pilot/poverenia`, API tej istej služby ako register
  diskvalifikácií, cez proxy). Poverenie s IČO subjektu = upozornenie −25 (prebiehajúca exekúcia). Zoznam obsahuje len poverenia
  Okresného súdu Banská Bystrica vydané od 1. 4. 2017 a len z prebiehajúcich konaní, preto každý výsledok – aj „bez záznamu“ – nesie
  výhradu, že skončené a staršie exekúcie tu nie sú a úplný prehľad dáva CRE (ostáva manuálne). Názov zdroja v API sa zisťuje za behu
  (nezmyselný výraz → 0 záznamov); diagnostika `exek` ukáže skúšané zdroje aj dopyty aplikácie React na stránke poverení.
- **v2.11.13** – **Záznam chýb zdrojov** (podnet: „niekedy vyhodíš chybu a potom sa to opraví samo“). Každé zlyhanie kontroly ostane
  zapísané (zdroj, IČO, presná správa, trvanie, či išlo o studený štart inštancie, či o limit preverenia), aj keď ho „Skúsiť znova“ alebo
  ďalšie preverenie prekryje; opakovanie zo stránky sa zapíše ako uspelo / zlyhalo. Administrácia → Chyby zdrojov: súhrn za zdroj
  (počet, studené štarty, limity, úspešnosť opakovania, najčastejšie správy) a posledné záznamy, tlačidlo „Kopírovať súhrn“ na poslanie
  do vývoja. Príčiny prechodných chýb sa budú odstraňovať podľa tohto záznamu.
- **v2.11.14** – Podnety 14. 10. 2026 večer: **Exekúcie (poverenia)** – kandidáti API vracali 404; stránka má formulár „podľa IČO,
  resp. názvu povinného“, preto sa overuje prehliadačom na serveri (`exekFlow`): vyplní IČO, „Hľadať poverenie“, prečíta odpoveď
  aplikácie (JSON s počtom záznamov má prednosť pred stránkou); adresu dopytu s IČO si zapamätá (Redis `exek:api`) a ďalšie preverenia
  idú priamo bez prehliadača. Diagnostika `exek` spustí beh s prehliadačom a ukáže zachytené dopyty aj naučenú adresu.
  **Daň z príjmov:** keď subjekt nie je v zozname FS, súhrn uvádza len výšku dane z účtovnej závierky („Daň z príjmov za 2025 podľa
  účtovnej závierky (uložená 18. 3. 2026): 960,00 €“); podrobnosti o zozname FS ostávajú v zázname vyhľadávania. **Spotrebné dane:**
  názov zoznamu sa hľadá voľnejšie („spotrebn“, „SPD“); keď sa nenájde, záznam vyhľadávania vypíše všetky zoznamy, ktoré OpenData API
  ponúka – zle zvolený názov tak vidno priamo na obrazovke.
  **„Overiť manuálne“ → zrazu úspech:** registre bez API, ktoré server vie overiť sám (VšZP, Union, ÚVO, diskvalifikácie, OV, exekúcie),
  sa počas pokusu ukazujú ako „Overuje sa automaticky…“, nie ako manuálne; „Overiť manuálne“ sa zobrazí až keď pokus naozaj zlyhá
  (predtým sa položka najprv hlásila ako manuálna a o chvíľu „sama“ prešla na výsledok).
- **v2.11.15** – Po preverení SUPERQUAD SLOVAKIA (15. 10. 2026, všetko automaticky vrátane exekúcií): poverenie na vykonanie exekúcie
  sa vypisuje ľudsky („Poverenie z 11. 9. 2025 (zverejnené 21. 9. 2025) – ECLI:… – povinný …, adresa“), nie ako polia JSON.
  **Spotrebné dane:** OpenData API zoznam skutočne neponúka (10 zoznamov, žiadny o spotrebných daniach), preto sa registrácia overuje
  na stránke zoznamu FS prehliadačom na serveri (`fsListFlow`: filter IČO, tabuľka / hlásenie o prázdnom výsledku). **Kľúčový fakt
  DPH:** zrušená registrácia (vymazaný platiteľ podľa § 52 ods. 8) sa ukazuje ako „NIE – registrácia bola zrušená“ (predtým neutrálne
  „nie je platiteľom“); index „menej spoľahlivý“ sa uvádza aj pri neplatiteľovi. **Médiá:** skratky z iniciál a priezviská partnerov
  z názvu sa hľadajú len pri advokátskej kancelárii (pri stavebnej či obchodnej firme vznikali nezmyselné dopyty „"EAS" advokátska
  kancelária“, „"Superquad" advokát“).
- **v2.11.16** – Koliesko priebehu počítalo len 11 zdrojov s API a registre bez API vynechalo, hoci ich server skúša sám (potom
  záver hlásil „2/19 na ručné overenie“). Teraz počíta všetkých 17 automaticky skúšaných zdrojov; CRE a Dôvera (vždy ručné) sú
  uvedené mimo kolieska.
- **v2.11.17** – **CRE zaparkované.** Centrálny register exekúcií sa v preverení neukazuje (bol vždy „Overiť manuálne“ s textom
  o spoplatnenom výpise); exekúcie overuje zoznam poverení MS SR (`exek`) s uvedenou výhradou rozsahu. Definícia ostáva v kóde
  (`CRE_PARKED` v `lib/sources/manual.ts`) ako podklad pre budúci platený doplnok pre klienta – výpis z CRE na vyžiadanie (1,60 € za
  dopyt, registrácia prevádzkovateľa + certifikát k webovej službe CRE). Preverenie má teraz 18 položiek, z nich jedna (Dôvera) vždy
  ručne.
- **v2.11.18** – Karty „Komunikácia s partnerom“ a „Údaje o obchode a indikátory rizika“ sú až za výsledkami z registrov (pred
  záverom) – poverený zamestnanec ich vypĺňa, keď už vidí výsledok; rovnako „Údaje o obchode“ v archívnom protokole.
- **v2.11.19** – Karta „Identifikácia subjektu“ je hneď pod vyhľadávaním (pred kolieskom priebehu a verdiktom).
- **v2.11.20** – Názov firmy (IČO, sídlo) je priamo v paneli so skóre aj v koliesku priebehu; karta „Identifikácia subjektu“ je
  späť pod verdiktom a kľúčovými otázkami.
- **v2.11.21** – **Indikátory rizikovosti obchodu**: samostatná karta úplne na záver preverenia (pred uložením protokolu),
  číslovanie 1–9 (predtým rímske čísla z bulletinu s medzerami a dvojitým „x“), pri každom indikátore je uvedený vplyv na skóre
  (−N b., „závažné“ pri kritických) a v hlavičke súčet za potvrdené. Odkazy na Bulletin SKDP 03/2024 sú z rozhrania preverenia
  a z textov nálezov odstránené (ostávajú na verejnom webe v právnom základe a v komentároch kódu). Karta „Údaje o obchode“ má len
  smer, predmet, IBAN a hodnotu. Vplyv na skóre: potvrdený indikátor = postih v bodoch (dokumentácia 8, cena 10, porušovanie predpisov
  40 – kritické, hotovosť 12, iné platby 10, preprava 6, umelé zapojenie osôb 40 – kritické, referencie len od sprostredkovateľa 8,
  tlak na čas 6); kritický indikátor dáva verdikt „Neodporúčame“ bez ohľadu na body.
- **v2.11.22** – **Daňoví dlžníci padali na chybu**, keď preverenie začalo skôr, než RPO vrátilo obchodné meno (zoznam FS sa dá
  prehľadať len podľa názvu): kontrola teraz na meno počká (RPO, resp. meno z RÚZ) a dopyty do OpenData FS majú jedno opakovanie pri
  prechodnej chybe (5xx, 429, výpadok, limit 12 s). **Obchodný vestník vypadával**: v jednom preverení bežia 4 behy prehliadača naraz
  (OV, Union, exekúcie, spotrebné dane), inštancia pustila len 3 – štvrtý čakal a OV s limitom 25 s (vrátane studeného štartu
  Chromia a čítania až 10 strán) nestíhal. Teraz: 4 prehliadače naraz, limity OV 48 s, Union/exekúcie 40 s, spotrebné dane 35 s
  (limit registrov bez API je 55 s) a jeden opakovaný pokus, keď beh zlyhá chybou pred polovicou limitu. Presnú príčinu ďalších
  výpadkov ukáže Administrácia → Chyby zdrojov.
- **v2.11.23** – Menej zbytočných manuálnych položiek (podnet: imvest s.r.o., 27. 10. 2026):
  **Daňoví dlžníci:** nenájdenie celým obchodným menom vo všetkých zápisoch právnej formy je „bez záznamu“ s uvedenou metódou (zoznam
  nemá IČO), nie manuálna úloha; kľúčový fakt „nedoplatky“ je pri tom „Nie“. **Spotrebné dane** (informačná kontrola cez prehliadač)
  majú limit 50 s namiesto 25 s a po limite sú „informácia – nepodarilo sa overiť“, nie chyba v zozname na manuálne overenie.
  **ÚVO:** 14 s na dopyt, 30 s spolu. **DPH – zrušenie registrácie a kedy:** zo zoznamu registrovaných sa číta dátum a druh registrácie
  a prípadný dátum zrušenia; zo zoznamu vymazaných platiteľov (§ 52 ods. 8) dátum výmazu, rok porušenia a dátum zverejnenia – nález aj
  kľúčový fakt uvádzajú „registrácia zrušená dňa …“. Keď subjekt nie je v žiadnom z týchto zoznamov, súhrn výslovne hovorí, že
  dobrovoľné / riadne zrušenie registrácie sa z OpenData FS nedá zistiť.
- **v2.11.24** – Obchodný vestník: pevný postup vypĺňa len IČO (bez prepínača rozsahu dátumov, ktorý spúšťal AutoPostBack –
  prekreslenie formulára, 2–5 s navyše a zdroj starších výpadkov). Zoznam je od najnovších a čítanie sa zastaví pri prvom podaní
  staršom ako 3 roky, výsledok je rovnaký.
- **v2.11.25** – „IČO sa v registri nenašlo“ pri existujúcej firme (MO KÚTNY s.r.o., 55146554, spätné preverenie 27. 10. 2026):
  API RPO občas vráti prázdny výsledok aj pre existujúce IČO. Pred verdiktom „nenašlo sa“ sa teraz urobí krížová kontrola v ORSR; ak
  subjekt existuje, pokračuje sa s identifikáciou z ORSR (aj pri spätnom preverení, s poznámkou o chýbajúcej histórii) a preverenie
  beží ďalej. „Nenájdené“ ostáva len vtedy, keď IČO nemá ani ORSR.
- **v2.11.26** – **Dôvera automaticky cez FirmAPI.sk** (licencovaný agregátor, podnet používateľa): `scope=debtor_status`, záznam so
  zdrojom „dovera“ = dlžník so sumou a dátumom „v zozname od“, inak bez záznamu; súhrn uvádza poskytovateľa a stav dát (`enriched_at`),
  záznam vyhľadávania aj ostatné zdroje z odpovede (ukážka). Kľúč sa zadáva v Administrácii → Prístupy (šifrovaný) alebo cez
  `FIRMAPI_KEY`; bez kľúča alebo pri chybe FirmAPI (neplatný kľúč, vyčerpané kredity, funkcia mimo plánu, limit) ostáva Dôvera
  manuálna s uvedeným dôvodom. Diagnostika „FirmAPI – stav dlžníka“ ukáže surovú odpoveď (aj exekúcie, insolvenciu, DPH – podklad
  na ďalšie krížové kontroly).
- **v2.11.27** – Dôvera bez kľúča FirmAPI je rovno manuálna (nezobrazuje sa „Overuje sa…“); napojenie na FirmAPI ostáva pripravené
  a zapne sa zadaním kľúča v Administrácii → Prístupy (účet sa založí neskôr).
- **v2.11.28** – **História zrušenia registrácie DPH a spotrebné dane z exportov FS.** Finančná správa zverejňuje exporty zoznamov
  (ZIP+XML, len aktuálny stav, archív nevedie). Nočná úloha `/api/cron/fs-exports` (05:10) stiahne `ds_dphs.zip` (platitelia DPH, ~13 MB)
  a `cis_spds.zip` (spotrebné dane) a postaví index v Redise: platitelia podľa IČO (dátum a druh registrácie), množina IČO ako gzip
  a **história zrušení** – kto včera v zozname bol a dnes nie je, dostane okno zániku registrácie s presnosťou na deň (od spustenia
  úlohy; staršie riadne zrušenia FS nezverejňuje, vymazaných z úradnej moci dáva `ds_dphv` s presným dátumom). Kontrola DPH uvádza
  „registrácia zanikla medzi … a …“ a dátum registrácie aj pre subjekty, kde OpenData dátum neuvádza. Spotrebné dane idú z indexu bez
  prehliadača. Parser XML je bez znalosti schémy (značka riadku a polia sa zistia zo súboru; diagnostika „FS exporty – náhľad“ ich
  ukáže, „postaviť index teraz“ spustí obnovu ručne). Pri menej ako 100 000 platiteľoch sa index neprepíše (chybný súbor).
- **v2.11.29** – Odkaz na FOAF v sekcii Médiá viedol na neexistujúcu adresu (`/firmy/<IČO>` – FOAF ju presmeruje na úvod);
  profil firmy je `https://www.foaf.sk/<IČO>` (overené 2. 11. 2026).
- **v2.52.0** – Smernica o preverovaní obchodných partnerov (`/app/smernica`): údaje firmy, štatutári, právna forma a spôsob konania z registra, hotový text a tlač po potvrdení „na vlastné riziko“. V Balíku Pro, Premium a na mieru v cene, inak 49 € jednorazovo (objednávka `?plan=smernica` alebo doplnok k Štart, Plus a AML; v Administrácii prepínač „Smernica“). Cenník, FAQ, VOP Čl. 1 – 4, brožúra a prezentácia. Znenie schválila používateľka 2. 1. 2027 (dokument „Smernica o preverovaní obchodných partnerov“); zmena znenia = zvýšiť `POLICY_TEMPLATE`.
  AML program: odborná príprava má „kto ju zabezpečil“ (interne / Obozretne / iný školiteľ), preskúšanie zamestnancov a druh „len preskúšanie“ (nenahrádza ročnú prípravu). Posúdenie šablóny je na zvážení spoločnosti, nie povinnosť advokáta. Spoločné `FirmFields.tsx`, `PrintGate.tsx` a `lib/template-confirm.ts`.
- **v2.51.6** – Program vlastnej činnosti: pred prvým vytlačením používateľ zaškrtne, že ide o vzor, nie právnu službu, a používa ho na vlastné riziko (uloží sa kto, kedy a znenie; aj v exporte firmy a v protokole činností). Bez potvrdenia sa nevytlačí ani cez Ctrl+P. Doplnené vo VOP. Rovnaký postup sa použije pri smernici o preverovaní partnerov, keď ju schváli advokát.
- **v2.51.5** – Program, školenia a hlásenia: vysvetlivka „i“ pri každom políčku (`app/app/aml/program/help.tsx`); štatutári z registra sa ponúkajú pri určenej osobe, zástupcovi a schválení. Určená osoba = štatutár alebo vedúci zamestnanec, nie externá osoba. Vysvetlivky (`Help.tsx`) na mobile už nepresahujú okraj obrazovky – platí pre všetky formuláre.
- **v2.51.4** – Program vlastnej činnosti: obchodné meno, IČO, sídlo a štatutárny orgán sa predvyplnia z registra (nevyplnený program sám, inak po zadaní IČO, výbere firmy podľa názvu alebo tlačidlom „Načítať z registra“); ukladá sa až tlačidlom „Uložiť program“.
- **v2.51.3** – Odsúdenie za trestný čin v oblasti daní a poistného (§ 276 – 278a) právoplatné za posledných 5 rokov je kritický nález (−35, „Rizikové zistenia“); staršie a ostatné odsúdenia ostávajú upozornením. Schválila používateľka 1. 1. 2027.
- **v2.51.2** – Odsúdené právnické osoby: poznámka v protokole uvádza aj dátum zverejnenia súboru v zdroji (Last-Modified; prvé stiahnutie 1. 1. 2027: súbor z 10. 12. 2026, 422 firiem).
- **v2.51.1** – Odsúdené právnické osoby sa sťahujú denne z otvorených údajov Generálnej prokuratúry SR (cron `/api/cron/convicted` 04:10 UTC); súbor od používateľky ostáva len ako východisko do prvého stiahnutia. Zoznam je v katalógu data.slovensko.sk vedený ako „priebežne aktualizovaný“.
- **v2.51.0** – ÚVO vyradené z automatických registrov (odmieta náš server): v protokole ostáva riadok „Overte ručne“ s odkazom na IČO, mimo počtu a skóre. Nový zdroj **Odsúdené právnické osoby** (`convicted`, Generálna prokuratúra SR) z CSV, ktoré dodala používateľka 31. 12. 2026 (422 firiem, posledná právoplatnosť 20. 10. 2026); počet zdrojov ostáva 21. Zmenené aj web, brožúra, prezentácia a ukážka protokolu.
- **v2.50.10** – AML záznam: namiesto „Obchod možno uzavrieť“ vecné zistenie a veta, že o obchode rozhoduje povinná osoba (nízke, stredné aj vysoké riziko; `lib/aml/risk.ts`), rovnako ukážka PDF. Uložené záznamy sa nemenia.
- **v2.50.9** – Sľuby výsledku na webe, v brožúre a prezentácii nahradené vecným opisom („obstojí pri kontrole“, „Neručíte za cudziu DPH“, „bez rizika pre DPH“, „dôkaz“ → čo ste preverili a kedy). Nové texty píšte rovnako: bez záruky výsledku kontroly alebo obchodu.
- **v2.50.8** – Dôvod neúspechu verejných registrov ukazuje rozhodujúci dopyt podľa IČO (`failReason`), nie doplnkový dopyt podľa mena osoby (zakrýval príčinu pri ÚVO). Vrátené prísne pravidlo z v2.50.7: „bez záznamu“ podľa mena osoby len ak stránka potvrdí hľadané meno.
- **v2.50.7** – ÚVO: hľadaný výraz sa porovnáva aj v dekódovanej stránke (meno býva len v adrese, napr. `Agnieszka%20Olenderek`); pri dopyte podľa mena osoby je „Zadaný výraz nebol nájdený.“ výsledok „bez záznamu“.
- **v2.50.6** – ÚVO: vyhľadávanie podľa mena osoby len pre fyzické osoby – spoločník právnická osoba (s.r.o., a.s., S.A., GmbH …) sa vynechá (ÚVO pre ňu vracal nevyhodnotiteľný výsledok a kontrola padala na zálohu).
- **v2.50.5** – Cron rannej kontroly vracia aj zoznam problémov (`bad`: zdroj, stav, dôvod) na kontrolu behu.
- **v2.50.4** – Index daňovej spoľahlivosti: FS zrušila `ds_ids.zip` (404) – export skúša aj `ds_iz_ran`, `ds_idsp`, `ds_indexds`, `ds_iz` (`IDS_CANDIDATES`). Ranná kontrola: chýbajúca kópia Obchodného vestníka bez nastaveného exportu ministerstva nie je chyba (stav „manuálne“, nepočíta sa do problémov). Overené: nočná kópia RPVS po oprave 7 978 partnerov.
- **v2.50.3** – Nočná kópia RPVS: OpenData RPVS od 12/2026 odmieta parameter `$top` (HTTP 400) – kópia stránkuje podľa `@odata.nextLink`, inak `$skip`.
- **v2.50.2** – **Balík Premium od 499 €** (konečná cena podľa požiadaviek – cenník, poradca, objednávka, FAQ, brožúra, prezentácia).
  Poradca: úspora na dvoch riadkoch (sumy sa nelámu). Zarovnanie do bloku aj na /som-povinna-osoba, v „Prečo práve teraz“ a v časovej osi.
  Finálna kontrola textov: „Preveriť partnera + AML“ namiesto „Overiť kompletne“, „AML ako doplnok“, „k Balíku Štart“. VOP: Strážca –
  rozsah a obmedzenia (nie nepretržité sledovanie), spätné preverenie – historické údaje môžu byť neúplné, predĺženie platnosti
  jednorazového overenia na žiadosť. Článok AMLR prepísaný na konkrétne zmeny (10 000 €, KUV od 25 %, aktualizácia 1/5 rokov, PEP 12 mesiacov).
- **v2.50.1** – „goAML kontrola“: test povinnej osoby podľa IČO pomenovaný aj takto (titulok, hlavička, päta, rozcestník, presmerovanie
  `/goaml-kontrola` → `/som-povinna-osoba`). Po výsledku testu (kvíz aj IČO) pripomienka termínu 31. 1. 2027 podľa opatrenia FSJ PPZ
  z 26. 11. 2026 (`GoamlDeadline` – registrácia bez pokuty za oneskorenie; pri zrušení alebo pozastavení činnosti stačí potvrdenie o podaní;
  po termíne všeobecná lehota 30 dní). Článok v poradni „goAML do 31. 1. 2027“.
- **v2.50.0** – **Týždenný prehľad pre prevádzkovateľa** (`lib/weekly.ts`, cron `/api/cron/weekly` v pondelok, e-mail na ADMIN_EMAILS):
  objednávky, začaté vs. odoslané (`POST /api/order/start`), náhľady podľa IČO, preverenia a AML, nové firmy, odbery, firmy nad 80 % limitu,
  stav zdrojov; počítadlá `lib/metrics.ts`. **Odvetvia:** predaj áut a luxusného tovaru (hotovosť od 10 000 €), doprava a logistika,
  veľkoobchod a e-shopy; v päte „Všetky odvetvia“. **Google Search Console:** `GOOGLE_SITE_VERIFICATION` → meta značka. **Servisné e-maily:**
  VOP Čl. 5 a Ochrana údajov (bez reklamy, plnenie zmluvy), mesačný prehľad Strážcu môže správca firmy vypnúť na stránke Strážca
  (`org.notify.watchMonthly`, `PUT /api/watch`); e-mail o 80 % limitu bez propagačnej vety. **VOP:** Balík Premium aj na jeden mesiac (viaže
  sa len školenie v cene), návrh KUV nie je identifikáciou ani overením, zoznam PEP nemusí byť úplný (aj Právne upozornenie). **Web:** úvod
  opäť s blokmi „Vieme, s kým podpisujete“ a porovnaním Preverenie partnera vs. AML (dodávateľ aj odberateľ), text nadpisov sekcií pod
  nadpisom v šírke úvodného textu, menšie medzery pod hlavičkou na /aml a /co-overujeme, sumy sa nelámu (pevná medzera pred €), AML ako
  doplnok k balíku jasne označený, Plus bez riadku o AML, Premium – školenie raz ročne v cene (jedna téma alebo obe). Vennov diagram
  „Jedno, druhé, alebo oboje?“ pripravený v `PartnerOrAml` (zatiaľ nepoužitý).
- **v2.49.0** – **Balík Plus** 179 € mesačne (75 preverení, nad limit 2,70 €, 3 používatelia, Strážca do 50 partnerov a spätné preverenie
  v cene, AML k balíku +39 €; `TIER_DEFS.plus`, `hasRetro`, `WATCH_TIERS`, `PLUS_WATCH_MAX`) – cenník (4 balíky), objednávka, poradca (51 – 75
  preverení alebo 3 používatelia; voľba 1/2/3/4–5/6+), administrácia, VOP, FAQ, brožúra a prezentácia. Spätné preverenie sa v aplikácii
  zobrazí každému, kto naň má nárok (`me.addons.retro`), nielen v rozsahu Rozšírené. **Strážca: mesačný prehľad e-mailom aj bez zmien**
  (`monthlyReport`, `mailWatchMonthly`). **Riziko chybného údaja z registra:** upozornenie k údajom v každom protokole (živý aj archív,
  `ProtoNotice`) namiesto starého odseku, VOP Čl. 6 – overenie negatívneho zistenia v zdroji pred rozhodnutím, nesúlad oznámiť do 30 dní
  (oprava protokolu alebo vrátenie ceny, chyba v zdroji nie je vada služby), odpovede zdrojov súčasťou zapečateného protokolu; Právne
  upozornenie – „Chybný údaj v registri“. Web: blok „Jedno, druhé, alebo oboje?“ ako rovnica (partner + AML = oboje) len na úvode, na
  /aml a /co-overujeme jednoriadková poznámka; Strážca na úvode opäť s prepínačom; poradca s cenami doplnkov a menším písmom; nadpisy
  sekcií s textom bližšie k nadpisu; Pre koho – príklad ako časová os. Formuláre: AML formulár fyzickej osoby v skupinách (totožnosť,
  doklad a adresa, účel) zarovnaný po riadkoch, opravené zaškrtávacie pole „česká firma (ARES)“, objednávka – doplnky a platba v
  samostatnom bloku, telefón a počet používateľov v jednom riadku. Ukážka AML záznamu (PDF, fiktívny klient) – `public/ukazka-aml-zaznamu.pdf`,
  zdroj `marketing/ukazka-aml/`. Poradňa: 4 nové články (neplatiteľ DPH, preverenie IČO zadarmo, AML pre advokátov a notárov, PEP).
- **v2.48.0** – Úprava webu podľa auditu: úvod bez duplicitných blokov („Vieme, s kým podpisujete“ a porovnávacia tabuľka nahradené blokom
  „Jedno, druhé, alebo oboje?“), na mobile len nevyhnutné (`.n-hide-m`: bez ukážky protokolu, porovnania, zoznamu AML a Strážcu; úvod
  z ~11 200 na ~7 100 px); spodné tlačidlo „Objednať overenie“ na mobile až po odscrollovaní (`MobileCta`); Strážca na úvode bez
  prepínača (s cenou doplnku); veta o priebehu jednorazového overenia pri cenách; rozcestník – jasnejšie karty 03/04. Cenník: poznámky
  v odrážkach, AML jedným odsekom, otázky k cenám (minuté preverenia, zmena, zrušenie), tabuľka školení na mobile ako karty. Pre koho:
  ilustračný príklad (faktúra 90 000 €) a „Kedy Obozretne nepotrebujete“. Meranie: `objednavka_zacata`, `nahlad_objednat`.
  Prezentácia: odstránená ponuka „prvým desiatim firmám mesiac zadarmo“.
- **v2.47.3** – Spätné preverenie ako doplnok +9,90 € mesačne (nie za každé; počítanie `usage:retro` zrušené). Poradca balíka: samostatné
  voľby Strážca, Spätné preverenie, Hromadné preverenie (Excel → Pro; Štart s doplnkami za cenu Pro a viac → Pro), odkaz do objednávky
  s predvyplnenými doplnkami (`strazca=1`, `spatne=1`). Školenia: „Obe školenia“, Premium „v cene“ / „obe v cene jedného“ s vysvetlením,
  prehľadné poznámky pod tabuľkou a medzera pred výzvou na objednávku.
- **v2.47.2** – VOP: nový čl. 13a Ukončenie prevádzky Služby (oznámenie 60 dní vopred, pri okolnostiach mimo kontroly bez zbytočného
  odkladu; stiahnutie údajov; povinnosť archivácie na strane Objednávateľa; vrátenie pomernej časti zaplateného vopred a nevyužitých
  jednorazových overení, iné nároky nevznikajú; postúpenie na nástupcu). Názov „Preverenie partnera + AML“ namiesto „Partner + AML“.
- **v2.47.1** – Poradňa: článok „Musí realitná kancelária overovať každého klienta?“ (`aml-realitna-kancelaria`). Video „Ako to funguje“
  presunuté z úvodnej stránky na stránku Ako to funguje.
- **v2.47.0** – Jednotné názvy: „Preverenie partnera“ (v dlhších textoch „test obozretnosti“), „AML overenie klienta“ (namiesto
  „AML preverenie“), „Partner + AML“ (namiesto „Kompletné preverenie / Komplexné overenie“), „Balík Štart / Pro / Premium / AML 5 / AML 20“
  – web, aplikácia, e-maily, VOP, brožúra a prezentácia; PEP a KUV vysvetlené (časté otázky, prvé zmienky). Doplnky k Balíku Štart a AML
  balíkom: Strážca +19 € mesačne (do 25 partnerov, `ADDON_WATCH_MAX`), spätné preverenie 9,90 € za každé (`addons.retro`, počítanie
  `usage:retro`) – cenník, objednávka, administrácia firiem. Objednávka balíka môže obsahovať aj školenie. Poradca balíka: úspora oproti
  jednorazovým overeniam zvýraznená, AML k balíku jasne v cene. Ročná platba vysvetlená („platíte 10 mesiacov z 12“). Text na webe zarovnaný
  do bloku. AML nad limit 2,90 € aj v zozname AML v cenníku.
- **v2.46.3** – Oprava stránky Overiť protokol: trieda obsahu kolidovala s odkazom „Overiť protokol“ v hlavičke (`.n-verify` – nezalamovanie
  textu, malé písmo), formulár prekrýval nadpis a text pretekal mimo stránky; obsah má vlastnú triedu `.n-verify-page`.
- **v2.46.2** – Overenie IBAN v zozname bankových účtov FS: posledný úspešný zoznam účtov partnera sa ukladá (`fs:bank:{ičo}`, 30 dní)
  a pri výpadku API FS sa použije s textom „posledný záznam z …“; technické dôvody výpadku len do logu, používateľ dostane zrozumiteľnú
  vetu. Zálohy zdrojov brožúry a prezentácie v repozitári (`marketing/`).
- **v2.46.1** – Výsledok preverenia: „Číslo preverenia SK-…“ s popisom a výrazne. Strážca pod výsledkom: odkaz „Otvoriť Strážcu“,
  vo vysvetlivke aj odkaz na balíky; bez nároku odkazy na balíky, Balík Pro a doplnok.
- **v2.46.0** – Strážca pod výsledkom preverenia: „Sledovať partnera v Strážcovi“ s vysvetlivkou (i) (`WatchToggle`). Nárok podľa balíka
  (`hasWatch` v `lib/plans.ts`): Pro, Premium, na mieru, dokúpený doplnok (administrácia → firma → „Strážca“) a staršie firmy bez zmluvného
  balíka; Balík Štart a AML balíky dostanú ponuku vyššieho balíka alebo doplnku, jednorazový účet ponuku balíkov. API Strážcu nárok overuje (402).
- **v2.45.4** – Cenník a objednávka: „Balík Štart / Pro / Premium“; školenie „Preverovanie partnerov“ namiesto „Obozretne“ (názov firmy).
- **v2.45.3** – Cenník: nadpis „Balíky overení na zmluvu“.
- **v2.45.2** – AML overenie nad limit balíka 2,90 € za každé overenie (predtým 1,90 €; `lib/plans.ts`, cenník, AML balíky, poradca).
  Lišta využitia balíka ukazuje „zostáva N“, pri vyčerpaní cenu ďalšieho overenia; e-mail pri 80 % uvádza, koľko zostáva, a cenu nad limit.
- **v2.45.1** – Program vlastnej činnosti: výnimka z ohlasovacej povinnosti presne podľa § 22 (advokát – ods. 1, notár užšie – ods. 2)
  a pri účtovníkoch, audítoroch a daňových poradcoch podľa § 23; overené v znení zákona na slov-lex.
- **v2.45.0** – AML podľa porovnania so vzormi (vlastné znenie): **rodné číslo** klienta – fyzickej osoby aj osoby, ktorá za klienta koná
  (§ 7 ods. 1 písm. a; kontrola, dátum narodenia sa doplní sám, „nepridelené“ pri cudzincoch; bez neho je záznam nedokončený), pri
  podnikateľovi IČO, miesto podnikania, skutočné miesto výkonu a register, pri firme skutočné miesto podnikania, ak je iné ako sídlo; oprava:
  platnosť dokladu totožnosti sa ukladá do záznamu. Program vlastnej činnosti: nové články Základné pojmy, Následky porušenia povinností
  (pokuty, lehoty, Trestný zákon), Záverečné ustanovenia (prístup zamestnancov, AMLR), prevzatie starostlivosti od banky (§ 13), odmietnutie
  klienta, ktorý nepovie, v mene koho koná, mlčanlivosť a ochrana pri hlásení v dobrej viere, upozornenie klienta na spracúvanie údajov,
  pri advokátoch výnimka z ohlasovacej povinnosti, poznámka k zoznamu vysokorizikových krajín FSJ, rozšírená osnova školení. Záznam o odbornej
  príprave s miestom konania. Nový **Dotazník pre klienta na tlač** (`/app/aml/dotaznik`) – pomôcka na zber údajov, overenie robí povinná osoba.
  Päta tlačených strán „obozretne.sk“ + číslo strany.
- **v2.44.8** – Blok „Jedno, druhé, alebo oboje?“: pri „Oboje“ dva samostatné štítky (daňová kontrola, kontrola FSJ) namiesto jedného.
- **v2.44.7** – Tlač protokolu podľa ukážky: hlavička s logom vľavo a názvom dokumentu vpravo, väčší názov firmy, údaje o preverení v štyroch
  poliach (číslo, čas, vypracoval, pre firmu), jemne podfarbený verdikt, väčšie nadpisy sekcií, číslovanie strán v päte a na konci podpisový
  blok (meno povereného zamestnanca vypísané, dátum a čas, miesto na podpis) – `app/components/ProtoPrint.tsx`, aj v zapečatenom archíve.
- **v2.44.6** – AML stránka: „Prečo práve teraz“ svetlá verzia (biely blok so zlatým okrajom namiesto tmavého), štítok „Oboje“ svetlý.
- **v2.44.5** – Web, menej textu: z Cenníka vypadla porovnávacia tabuľka partner/AML a „Prečo sa to oplatí“ (presunuté na koniec Pre koho,
  skrátené), dve záverečné výzvy spojené do jednej. Plávajúce tlačidlá vpravo dole: e-mail a WhatsApp (`ContactFab`, číslo v
  `NEXT_PUBLIC_WHATSAPP_NUMBER`). Časté otázky graficky výraznejšie (témy ako odkazy, karty otázok); otázka o manuálnom overení nahradená
  „Čo ak niektorý register práve neodpovedá?“ (posledný záznam zo zálohy s dátumom). Novinky v päte jedným riadkom, popis v päte do bloku,
  „Pre realitné kancelárie“. Právni partneri v abecednom poradí (LEXNERA, URBAN & PARTNERS) v päte, na úvode, pri prihlásení aj vo VOP.
- **v2.44.4** – Web: blok „Jedno, druhé, alebo oboje?“ (`PartnerOrAml` v `ui.tsx`) pod úvodom AML stránky (namiesto porovnávacej tabuľky)
  a stránky Čo overujeme (namiesto rámčeka pod registrami); zvýraznený blok „Prečo práve teraz“ (novela 73/2026 už platí, AMLR od 10. 7. 2027);
  „program vlastnej činnosti“ v pruhu cien sa nezalamuje.
- **v2.44.3** – Web: AML stránka – cena AML balíka (od 29 €) a programu vlastnej činnosti (199 € jednorazovo) veľkým písmom v pruhu balíkov.
  Čo overujeme + porovnanie partner/AML: výslovne, že preverenie partnera a AML overenie sa navzájom nenahrádzajú ani nepodmieňujú a AML
  overenie klienta robí povinná osoba vždy, aj keď klienta preverila ako partnera.
- **v2.44.2** – Jednorazové overenia: nevyužité naďalej po 30 dňoch prepadá, ale správca platformy ho môže na žiadosť zákazníka predĺžiť
  (Prehľad vybranej firmy → Predĺžiť, aj pri prepadnutom; počet dní a dôvod, zápis do auditu). `extendCredit` v `lib/credits.ts`, POST `/api/credits`.
- **v2.44.1** – Polia na heslo (prihlásenie, nastavenie hesla, zmena hesla v Mojom účte, vypnutie dvojfázového overenia) majú tlačidlo
  „Zobraziť / Skryť“ (`app/components/PasswordInput.tsx`).
- **v2.44.0** – Program vlastnej činnosti prispôsobený činnosti a opravený podľa zákona v znení od 17. 8. 2026: v nastaveniach výber
  odvetvia (`lib/aml/sectors.ts`), vlastné príklady NOO a rizikové faktory, dátum registrácie v goAML a poslednej kontroly, ukazovateľ
  „Na doplnenie“ (`programGaps`). Tlač: články podľa § 20 ods. 2 písm. a) – l), opravené spúšťače starostlivosti (§ 10 ods. 2 a 3),
  KUV nie výlučne z registra, zvýšená starostlivosť povinne pri PEP a vysokorizikových krajinách, overenie totožnosti (§ 8), zdržanie
  120 h + 72 h, uchovávanie +5 rokov na žiadosť FSJ; prílohy 1 hodnotenie rizík, 2 postup starostlivosti, 3 typické NOO odvetvia,
  4 školenia a potvrdenie oboznámenia (každá na novej strane).
- **v2.43.3** – Úvodný text preverenia (Rozšírené) a častá otázka o trvaní: namiesto „manuálne overenie s odkazom do registra“ posledný
  záznam zo zálohy s dátumom.
- **v2.43.2** – Oprava: po odhlásení a prihlásení iného účtu v tom istom prehliadači sa obnovilo posledné preverenie predchádzajúceho
  účtu (koncept v karte prehliadača, nedávne hľadania). Údaje v prehliadači sa teraz mažú pri prihlásení, odhlásení, zmene účtu a pri
  zmene firmy správcom (`clearClientData`, `claimClientData` v `app/components/org.ts`). Na serveri boli dáta firiem oddelené aj predtým.
- **v2.43.1** – Administrácia → Založiť firmu: výber zmluvného balíka (Štart 10/25/50, Pro, Premium, AML 5/20, Na mieru, + AML k Štartu a Pro),
  jednorazové overenia alebo bez balíka; počet miest a rozsah funkcií (Štandard / Rozšírené) sa predvyplnia podľa balíka.
- **v2.43.0** – Jednorazové overenia cez klientsku sekciu: po zaplatení účet firmy s jednorazovým kódom (e-mail), overenie platí 30 dní,
  priradí sa k subjektu pri prvom spustení, koncept na každé platné overenie, ďalšie nákupy do toho istého účtu, ponuka balíka od 3 nákupov
  za 30 dní. Správca platformy: „Zaplatené – sprístupniť“ pri objednávke. Objednávka jednorazového overenia vyžaduje IČO; údaje o osobe,
  dôvod a potvrdenie sa zadávajú až v aplikácii. VOP čl. 3, 5 a 13, Cenník a časté otázky upravené. Video „Ako to funguje“ a video
  preverenia partnera: 21 registrov (predtým 17 / 20).
- **v2.42.3** – Klientska sekcia: nový **Prehľad** (`/app/prehlad`, v menu namiesto „Databáza preverení“) so záložkami Rozpracované
  (koncepty preverení partnerov aj AML s označením druhu), Preverenia partnerov (databáza preverených spoločností, hromadné preverenie,
  archív protokolov – presunuté z Môj účet) a AML záznamy (spoločný komponent `AmlRecordList` aj pre AML stránku).
- **v2.42.2** – AML: dotazník klienta vopred vypnutý (`INTAKE_ENABLED = false`) – povinná osoba musí mať pri AML overení všetky údaje sama;
  overenie totožnosti a zodpovednosť sa na klienta preniesť nedajú. Odkazy na dotazník odstránené z webu (cenník, AML balíky, odvetvia,
  poradňa, otázky, objednávka, poradca balíka). Kód a už pripojené dotazníky zostávajú.
  Test povinnej osoby: sekcie „Čo treba vedieť“ (zápis stačí – usmernenie FSJ č. PPZ-FSJ2-2026/074347-014 zo 14. 10. 2026, hranica
  10 000 €, povinnosti po registrácii v goAML) a „Program vlastnej činnosti“ (obsah podľa § 20 ods. 2, prečo nestačí vzor). AML stránka:
  blok „Kto za čo zodpovedá“, nová otázka v častých otázkach.
- **v2.42.1** – Úvod: video „Ako to funguje“ presunuté zo spodku stránky do sekcie Ako to funguje (pod tri kroky). Ľavý stĺpec hero je
  kompaktnejší, aby „Odborná záštita“ nebola na notebooku odrezaná. Odkaz „Overiť protokol“ v hlavičke skrytý – zalamoval menu na druhý
  riadok; zostáva v mobilnom menu a v päte.
- **v2.42.0** – Web: rozcestník „Čo potrebujete?“ na úvode, poradca „Ktorý balík potrebujem?“ v Cenníku, odber noviniek (päta, test, poradňa;
  export CSV v Administrácii, odhlásenie odkazom), stránky pre účtovníkov, advokátov, realitky a stavebníctvo, poradňa so 4 článkami (overenie
  dodávateľa, ručenie za DPH, AML účtovníka, AMLR 2027). Oprava dvojitej hlavičky v Cenníku. Zálohy ÚVO, diskvalifikácie, RPVS, exekúcie 30 dní.
  Ochrana osobných údajov: odber noviniek.
- **v2.41.1** – VšZP: vyhľadávanie na vszp.sk je mimo prevádzky na strane poisťovne („chyba pri vykonávaní komponenty zoznam dlznikov2023
  (komponenta neexistuje)“, 28. 12. 2026). Aplikácia chybu rozpozná, prehliadač nespúšťa (šetrí proxy) a hneď ide záloha.
- **v2.41.0** – VšZP cez prehliadač na serveri: formulár zoznamu dlžníkov je zašifrovaný v JavaScripte (WebJET), priamy dopyt ho nevidí –
  `vszpFlow` ho vyplní cez slovenskú proxy (bez štýlov a cudzích domén, šetrí dáta). Priamy pokus len 1, aj v diagnostike.
- **v2.40.5** – Médiá: „Overiť v zdroji“ otvára celé vyhľadávanie Google podľa mena (nie Správy za posledný rok – články nachádzame aj
  priamo v médiách za 5 rokov), súhrn bez zoznamu hľadaných výrazov. Diagnostika registrov bez API vyhodnocuje podľa registra (`source`),
  takže pri VšZP ukáže obsah stránky.
- **v2.40.4** – Záloha FirmAPI pri VšZP, Union a Dôvere: namiesto dátumu obnovy záznamu vo FirmAPI „Zoznam zverejnený k 20. …“ (poisťovne
  zverejňujú zoznam k 20. dňu mesiaca, `lastPublication`).
- **v2.40.3** – Test povinnej osoby podľa celého § 5 ods. 1 (znenie od 1. 6. 2026): banka, cenné papiere a investície, finančné
  sprostredkovanie a poradenstvo, životné poistenie a dôchodky, dražby mimo exekúcie, poštový podnik (e) oddelene od kuriérov a zasielateľov (l),
  správca pri reštrukturalizácii a oddlžení, prahy (prenájom od 10 000 €/mes., obchody s umením od 10 000 €); všetky tvary slova „služby“.
  Príklady v poliach bez mien právnych partnerov (Slovnaft).
- **v2.40.2** – Test povinnej osoby: podľa FSJ (usmernenie 14. 10. 2026) stačí zápis predmetu podnikania – text opravený (predtým „zápis
  povinnosť nezakladá“); výnimka organizačné a ekonomické poradenstvo (`byPerformance`, samostatné pravidlo § 5 ods. 1 písm. l)). Častá otázka doplnená.
- **v2.40.1** – Test povinnej osoby: „poskytovanie právnych služieb“, právna pomoc a poradenstvo = advokácia (§ 5 ods. 1 písm. j));
  ak predmety podnikania nič neukážu, rozhoduje aj obchodné meno (advokátska, Legal, Law, notár, účtovníctvo, audit, reality) s poznámkou.
- **v2.40.0** – Nočná kópia RPVS (záloha pri výpadku API, `/api/cron/rpvs` 04:00 UTC). VšZP šetrí platenú proxy: výsledok platí do ďalšieho
  mesačného zverejnenia (k 20.), len 2 pokusy, pri nerozpoznanej odpovedi prestávka 12 h. Diagnostika VšZP ukazuje celý obsah stránky
  (formulár sa na stránke v HTML nenašiel – treba vidieť, kam sa presunul).
- **v2.39.0** – Vlastné zálohy pri dlhších výpadkoch (FS 22. 12. – 4. 1.): kópie exportov FS sa používajú až 45 dní (`FS_COPY_MAX_DAYS`) s dátumom
  posledného záznamu, aj pre registráciu DPH; zlyhanie exportu DPH už nezastaví kópie dlžníkov, indexu a dôvodov zrušenia (ostáva posledný stav).
  Záloha posledného výsledku: RÚZ a daň z príjmov 12 mesiacov, VšZP/Union/Dôvera 35 dní (zoznamy sa zverejňujú mesačne). Plán ďalších
  vlastných kópií (ÚVO, RPVS, OV pre konkurzy, RPO) v dokumente „čo vyriešiť pred spustením“.
- **v2.38.3** – VšZP cez slovenskú proxy odpovedá (200), formulár sa však nevyhodnotil: nový prvý pokus v relácii ako prehliadač
  (stránka → GET „deaktivovať ochranu formulárov“ → POST, cookies cez `pres`), diagnostika ukazuje HTML okolia formulára (`snips`).
- **v2.38.2** – Daň z príjmov PO: súhrn bez vety o výpadku zoznamu FS (je v „Ako sme hľadali“); nová firma bez závierky dostane
  „prvú závierku a priznanie podáva za rok X“. Pozn.: FS má plánovanú nedostupnosť elektronických služieb 22. 12. 2026 – 4. 1. 2027 (NBÚ).
- **v2.38.1** – Súhrny bez technických detailov: Union/registre bez API „Subjekt v zozname nie je (vyhľadané podľa IČO)“, exekúcie a RPVS
  krátko; rozsah zdroja (len poverenia od 1. 4. 2017, RPVS nad limity, CRZ) malým pod protokolom (`CheckResult.note`). Prestávka API FS
  1 h po zhodení spojenia (`cb:fsapi`) – preverenie nečaká 30–50 s.
- **v2.38.0** – Ranná kontrola zdrojov o 6:00 (`lib/health.ts`, cron 05:00 UTC, panel v Administrácii, e-mail pri probléme).
  AML fyzickej osoby: povinný dôvod a potvrdenie (aplikácia aj jednorazová objednávka, tá len s IČO objednávateľa), dôvod v zázname a audite.
  Druhá „slovenská proxy“ (domáce adresy) s vlastnými doménami pre VšZP, s testom; hlavná proxy ostáva pre justice.
  Export všetkých údajov firmy (ZIP) v Môj účet. Stránky Podpora a Oprava údajov, odkaz na námietky v protokole, nové časté otázky.
  VOP: zákaz lustrácie súkromných osôb, dôvod pri FO, uchovanie AML záznamov 5 rokov aj po skončení zmluvy, export, námietky do 30 dní.
- **v2.37.0** – Daňoví dlžníci a index spoľahlivosti: keď API OpenData FS spojenie zhodí (ECONNRESET aj priamo zo servera), použije sa
  nočná kópia exportu zoznamu (`fsx:debt`, `fsx:ids`), až potom záloha FirmAPI. Pri každej zálohe (FirmAPI aj vlastná) zhrnutie končí
  „Posledný záznam z …“ – bez ručného overenia. „Overiť v zdroji“ pri chybe/zálohe otvára konkrétny zoznam FS, nie úvodnú stránku OpenData.
  Päta webu: stĺpec „Na stiahnutie“ (návody krok za krokom, ukážka protokolu, test); test povinnej osoby odkazuje na návod.
- **v2.36.9** – VšZP: keď všetky pokusy vypršia (server dátového centra VšZP neodpovedá), 6 hodín sa register nepýta a ide rovno záloha
  (kľúč `cb:vszp`) – preverenie nečaká. Diagnostika: pri chybe dopytu presná príčina (`errDetail`) a príznak `viaProxy`. Návody: obálka bez orezania.
- **v2.36.8** – Výsledok: „Najviac skóre znižuje zistenie „…“ – bez neho by skóre bolo …“ namiesto „Po vyriešení zistenia…“ (niektoré zistenia, napr. krátka história, sa vyriešiť nedajú).
- **v2.36.7** – **Návody na stiahnutie** (`public/navod-preverenie-partnera.pdf`, `public/navod-aml-overenie.pdf`, po 2 strany): kedy overovať,
  postup krok za krokom, čo je povinné / odporúčané / nepovinné, čo robiť pri zisteniach. Odkazy v aplikácii (Preverenie, AML) a v päte webu.
- **v2.36.6** – **Vysvetlivky „i“** pri políčkach (`app/components/Help.tsx`): údaje o obchode, kontaktná osoba, Vypracoval v preverení a
  takmer všetky políčka AML (čo vyplniť, kedy, či je povinné; po kliknutí). **AML formulár v jednotnej mriežke** – vždy dva rovnako široké
  stĺpce (na mobile jeden), políčka v riadku zarovnané; „Oprávnenie konať“ v páre s „Doklad platný do“.
- **v2.36.5** – Záloha bez textu pre klienta: pri zdroji zo zálohy (FirmAPI, naša záloha, denná kópia FS) je v zhrnutí len výsledok;
  odkiaľ údaj je, k akému dňu, že môže byť starší a prečo register neodpovedal, je iba v „Ako sme hľadali“ (pravidlo prvého záznamu). Na obrazovke
  v riadku zdroja „automaticky“, v tlačenom protokole ostáva značka „záloha … z …“ (v tlači sa „Ako sme hľadali“ neuvádza). Bez info-zistení „údaj zo zálohy“.
  **PDF protokolu na serveri** (`/api/protocol/pdf`, Chromium tlačí `/protokol/{scanId}/{seq}` s reláciou používateľa) – na Macu sa PDF
  z prehliadača orezávalo; pri zlyhaní ostáva tlač prehliadača. **VšZP** najviac 18 s spolu (8 s na pokus), potom záloha – predtým až ~60 s.
- **v2.36.4** – Výsledok preverenia: **„Ako sme hľadali“ zbalené** pod jedným odkazom pri každom zdroji (rozbalí sa po kliknutí).
  Texty pri zálohe pre klienta bez technického dôvodu výpadku („Register pri preverení neodpovedal, údaj je zo záložnej databázy FirmAPI.sk
  (aktualizované …)“, „… posledný úspešný výsledok z …“, „… podľa dennej kópie zoznamov Finančnej správy …“); celý dôvod ostáva v `backup.reason`,
  v „Ako sme hľadali“ a v `/api/diag` (pole `reason` pri zdrojoch zo zálohy). Dátum pri FirmAPI = posledná aktualizácia záznamu firmy vo FirmAPI.
- **v2.36.3** – Web: opravená stupnica skóre vo vzorovom výsledku (trieda `n-seg` sa zrazila s prepínačom v objednávke → `n-segctl`),
  vzorový výsledok so zisteniami zmeny sídla (−10) a obchodného mena (−6) namiesto chýbajúcej závierky, jednorazové ceny zarovnané na stred
  na všetkých stránkach, kompaktné balíky na zmluvu (poznámky k Premium pod kartami), zoznam 21 zdrojov na jednu obrazovku (krátke názvy
  `short` v `REGISTERS`), na stránke AML odkaz na právny základ pod tlačidlami, menšie medzery nad objednávkovým formulárom.
- **v2.36.2** – Úvod a ukážka protokolu: zhrnutie vo vzorovom výsledku vecne („Jedno zistenie na posúdenie…“) namiesto odporúčania.
- **v2.36.1** – Cenník: školenia mimo Bratislavského kraja za cenu dohodou (namiesto „cestovné podľa dohody“).
- **v2.36.0** – Web: **bezplatný náhľad firmy na úvode** (IČO → názov, sídlo, stav z RPO a ponuka kompletného preverenia),
  **ukážka protokolu na stiahnutie** (`public/ukazka-protokolu.pdf`, fiktívna firma) pod cenami, stránka **O nás a kontakt** (`/o-nas`,
  mená a údaje s.r.o. ako zástupné texty), **Overiť protokol** v hlavičke, **stále tlačidlo Objednať na mobile**, `sitemap.xml`, `robots.txt`,
  obrázok na zdieľanie a údaje Organization pre vyhľadávače. **Meranie bez cookies** (Vercel Web Analytics, `SiteAnalytics.tsx`): verejné
  stránky bez parametrov okrem UTM, udalosti `nahlad_firmy` a `objednavka`; klientska sekcia sa nemeria; text o cookies upravený.
  **E-maily:** `MAIL_REPLY_TO` (odpovede napr. na podpora@), **súhrn zmien zo Strážcu** po dennom behu správcom firmy a tomu, kto partnera
  pridal, **upozornenie na 80 % a prekročenie limitu balíka** správcom firmy (`lib/notify.ts`). Úvod: počet registrov 21 (bolo 17).
- **v2.35.0** – **Balíky v aplikácii**: zmluvný balík firmy (`lib/plans.ts` – Štart 10/25/50, Pro, Premium, AML 5/20, na mieru, doplnok AML +20)
  s dňom aktivácie, nastavuje správca v zozname firiem (pri založení firmy z objednávky sa predvyplní). **Počítanie využitia** za fakturačné obdobie
  od dňa aktivácie (`lib/usage.ts`, `/api/usage`): každé preverenie partnera a AML overenie; nad limit sa neblokuje, ukáže sa počet a cena na doúčtovanie.
  Lišta využitia v Preverení, AML a v Mojom účte (upozornenie od 80 %). **Hromadné preverenie z Excelu** (.xlsx/.xls/.csv, max. 200 IČO, po dvoch naraz)
  s exportom výsledkov a **export zoznamu preverených spoločností** do Excelu – Pro, Premium, na mieru. V objednávkach upozornenie na **odpočet
  jednorazového overenia** z prvej faktúry (rovnaké IČO alebo e-mail do 30 dní). Test povinnej osoby: tlačidlá „Jednorazové AML overenie – 9,90 €“
  a „Jednorazové preverenie partnera – 14,90 €“ vedú rovno do objednávky. **E-mail k objednávke**: potvrdenie zákazníkovi a upozornenie
  na `ORDER_NOTIFY_EMAIL` (inak `ADMIN_EMAILS`) cez Resend. Nový test `plans.test.ts`.
- **v2.34.0** – Web: **objednávka v troch krokoch** (čo potrebujete → výber → kontakt), pri jednorazovom overení IČO s ukážkou firmy
  z registra (verejné `/api/nahlad`, 20/IP/h) alebo fyzická osoba pre AML; dlaždice balíkov, AML a školení, súhrn ceny, hviezdičky pri
  povinných údajoch. Porovnanie **„Preverenie partnera alebo AML?“** (`PartnerVsAml`) na úvode, v cenníku a na stránke AML; menu
  „Preverenie partnera“ a „AML overenie“. Jednorazové ceny označené „Jednorazovo · bez zmluvy“. Právny základ doplnený o AML
  (§ 5, § 10 – 12, § 14, § 17 – 21, § 33 zákona č. 297/2008 Z. z., AMLR od 10. 7. 2027) – na posúdenie advokátom. Odseky do bloku.
- **v2.33.2** – Web: kompaktnejšie „Čo overujeme“ (3 stĺpce), „Ako to funguje“ (menšie kroky a karty, zarovnaný text, karta „Keď register
  neodpovedá“ namiesto „Neverejné registre“), „Pre koho“ (zarovnanie hore), menšie nadpisy podstránok; cenník: AML ako prehľadná trojica
  mesačných plánov + odlíšené jednorazové AML podklady + zoznam, čo obsahuje každé overenie; „Prečo sa to oplatí“ kompaktne na konci.
  Oprava: chýbajúce štýly `.n-why` (zmazané pri úprave FAQ v 2.32.3).
- **v2.33.1** – Objednávka na samostatnej stránke `/objednat` (formulár `site/OrderForm.tsx`, v menu „Objednať“); cenník `/objednavka`
  končí výzvou „Pripravení objednať?“, tlačidlá balíkov/AML/školení vedú na `/objednat?plan=…`; staré odkazy `/objednavka?plan=…` presmeruje.
  VOP upravené na nové balíky (Štart/Pro/Premium/AML, AML podklady, školenia, fakturačné obdobie od aktivácie, 2 mesiace zadarmo pri ročnej
  platbe, odpočet jednorazového overenia, pozastavenie po 21 dňoch, Premium viazanosť 6 mesiacov, primerané používanie) – na posúdenie
  advokátom; v zásadách ochrany údajov platobná brána ako „doplní sa po výbere“. Opravy: „Preveriť partnera – 14,90 €“ v teste povinnej
  osoby, úvod „bez školenia“, nadpis Právny základ; odstránená nepoužívaná porovnávacia tabuľka so starými balíkmi.
- **v2.33.0** – **Nové balíky a ceny na webe** (schválené 27. 12. 2026, dokument „Obozretne – balíky, ceny a úhrady“): Štart 10/25/50 za
  39/79/129 €, Pro 249 €, Premium od 449 € (viazanosť 6 mesiacov), AML 5 za 29 €, AML 20 za 49 €, AML k balíku +39 €, AML podklady 199 €
  jednorazovo, školenia Obozretne / AML / oboje (399/299/199 €, oboje 599/449/299 €), balík na mieru, ročne 2 mesiace zadarmo. Údaje
  v `site/pricing.ts` (`TIERS`, `AML_PLANS`, `TRAININGS`, `BILLING_NOTE`); cenník, stránka AML balíky, FAQ, úvod. Objednávka: plány
  start/pro/premium/aml/skolenie/namieru/jednorazove + `option`, `amlAddon`, `yearly` (staré standard/rozsirene ostávajú čitateľné).
- **v2.32.7** – Preč pojem „neverejné registre“ (exekúcie, zdravotné poisťovne, Obchodný vestník, diskvalifikácie, ÚVO sa overujú automaticky vo všetkých verziách): web, cenník, FAQ, objednávka; okno „Overte manuálne – n z 21 zdrojov sa nepodarilo overiť automaticky“.
- **v2.32.6** – Web: počet zdrojov zjednotený na 21 (ako počítadlo v aplikácii) – „Čo overujeme“ má úplný zoznam 21 zdrojov (aj zdravotné poisťovne, Obchodný vestník, exekúcie, súdne konania, diskvalifikácie, ÚVO, sankcie a PEP osôb), predtým 17 / 10.
- **v2.32.5** – „Prečo si preveriť partnera“ z úvodnej stránky preč (ostáva v cenníku).
- **v2.32.4** – **Oprava exportov FS:** parser XML bral ako riadok prvý prvok pod koreňom – FS má pred zoznamom
  `<DatumAktualizacieZoznamu>`, takže index platiteľov DPH (a tým záloha DPH, história zrušení aj návrhy firiem z FS) sa nikdy nepostavil
  („0 záznamov“). Riadok = najčastejší prvok s vnorenými prvkami (`ITEM`). Diagnostika „FS exporty – náhľad“ ukazuje aj zoznam s dôvodmi
  na zrušenie registrácie (`riskPreview`).
- **v2.32.3** – Časté otázky len v päte (z menu a z úvodnej stránky preč), stránka minimalistická. Kópia zoznamu s dôvodmi na zrušenie
  registrácie DPH sa ako záloha použije do 10 dní (predtým 3). Prístupy: export Obchodného vestníka bez nastavenia = „Nepovinné … (funguje)“
  s vysvetlením (nie chyba).
- **v2.32.2** – Web: sekcia „Prečo si preveriť partnera“ / „Prečo sa to oplatí“ (6 dôvodov, `WhyBuy` v `site/ui.tsx`) na úvodnej stránke a v cenníku.
- **v2.32.1** – Päta webu: nadpis „Záštita“ → „Právni partneri“.
- **v2.32.0** – (1) Web: stránka **Časté otázky** (`/caste-otazky`, obsah `components/site/faq.ts`, FAQPage JSON-LD, v menu „Otázky“
  a v päte) a výber 6 otázok na úvodnej stránke. (2) Cenník: rozšírený balík graficky odlíšený (tmavá karta, štítok „Najviac možností“),
  tlačidlá „Nezáväzná objednávka – … balík“ priamo do formulára (aj v úvode cenníka a na hlavnej stránke), blok **Doplnky za poplatok**
  (program vlastnej činnosti a AML agenda; prioritná podpora k rozšírenému balíku). (3) **Doplnky firmy** (`Org.addons`: `program`,
  `priority`) – zapína správca v Administrácii → Firmy; Program vlastnej činnosti, školenia a interné hlásenia (`/api/aml/program`) sú
  bez doplnku zamknuté (403, v AML odkaz „doplnok za poplatok – Mám záujem“). Správca platformy vidí všetko.
- **v2.31.1** – Rozpis skóre pod zisteniami („100 − 10 za zistenia + 5 za pozitívne údaje = 95“) – −10 a výsledok 95 už nepôsobia ako chyba.
  V hlavičke preverenia vždy odkazy na Register účtovných závierok a výpis z obchodného registra. AML položka bez zmienky o kreditoch.
  „Stiahnuť dáta (JSON)“ len pre správcu platformy.
- **v2.31.0** – (1) **Koncepty** (`lib/drafts.ts`, `/api/drafts`, `DraftsPanel`): „Uložiť koncept“ pri preverení partnera aj v AML –
  rozpracovaný stav na serveri pre celú firmu (gzip, do 900 kB, zmaže sa po 30 dňoch bez úpravy), zoznam „Rozpracované koncepty“ na úvode
  preverenia a AML (Pokračovať / Zmazať), po uložení protokolu / AML záznamu sa koncept zmaže. AML koncept starší ako 20 h sa pri otvorení
  v sankciách a PEP preverí znova (výsledok preverenia na serveri platí 24 h), odpovede ostanú. (2) AML sa drží v karte vždy (nielen pri
  príchode z preverenia partnera) – návrat z Programu vlastnej činnosti bez straty údajov, „Zavrieť a začať nové“. (3) Pole „Vypracoval“ s *,
  vysvetlenie, že protokol / AML záznam sa ukladá vždy – aj pri rizikových zisteniach či odmietnutí klienta. (4) Program: výrazný blok
  „Kto a kam hlási FSJ“ – určená osoba, goAML (registrácia do 30 dní), kontakt FSJ, odloženie operácie (§ 16), zákaz informovať klienta (§ 18).
  (5) DPH zo zálohy FirmAPI: stručnejší text a odkaz rovno na zoznam s dôvodmi na zrušenie registrácie.
- **v2.30.0** – (1) DPH pri výpadku API FS: nočná úloha `fs-exports` sťahuje aj `ds_dphz.zip` (zoznam platiteľov s dôvodmi na zrušenie
  registrácie) do `fsx:vatrisk`; záloha z indexu, VIES aj FirmAPI ho použijú → pri čerstvej kópii (≤ 3 dni) už nie je „Overiť manuálne“.
  (2) Daň z príjmov: API FS bez odpovede do 12 s (`FS_DPPO_API_MS`) → rozhodne sa podľa RÚZ (závierka sa podáva s priznaním), chyba len ak
  zlyhá aj RÚZ. (3) Indikátory rizikovosti prepísané pre klienta: „Varovné signály v priebehu obchodu“ – prečo na tom záleží (ručenie za DPH),
  ako vyplniť, vplyv na výsledok; otázky s príkladmi, tlačidlá Nie / Áno (protokol ostáva s pôvodnými názvami). (4) Návrat z AML na
  preverenie partnera: rozpracované preverenie aj AML sa držia v sessionStorage karty (12 h) – odkaz „← Späť na preverenie partnera“,
  obnovenie so všetkými zadanými údajmi, opätovný prechod do AML zachová odpovede; „Zavrieť a začať nové preverenie“.
- **v2.29.6** – Proxy: adresa sa pri čítaní normalizuje (bez cesty, ? a # za portom, kódovanie mena a hesla, aj formát Webshare `IP:PORT:MENO:HESLO`) – vložená adresa s cestou spôsobovala „Test zlyhal: invalid url“. Platená proxy Webshare (Nemecko/Poľsko, 10 IP, Private, bez automatickej výmeny).
- **v2.29.5** – RPO: pri veľkých firmách sa výpis s históriou nenačítal včas (SLOVNAFT – 0 štatutárov, chýbala právna forma) a
  pokračovalo sa len s výsledkom vyhľadávania. Teraz: výpis s históriou do ~10 s, inak aktuálny výpis bez histórie, a ak stále chýbajú
  štatutári, doplnia sa osoby, spoločníci, právna forma a spôsob konania z orsr.sk. Dôvod je v zázname vyhľadávania pri RPO. **RPO: nová adresa `rpoapi.minv.sk` je už hlavná** – stará `api.statistics.sk`
  vracala údaje k 9. 7. 2026 (nová k 23. 12. 2026) a odpovedala za 5 s namiesto 0,2 s. Záloha (posledný výsledok, FirmAPI) sa použije aj pri „manuálnom“ výsledku automatického
  zdroja (API FS neodpovedalo, ECONNRESET). Oprava prehľadu DPH: „registrácia bola zrušená“ sa už neodvodzuje zo slova „zrušenie“ v texte
  výpadku – pri nedostupných zoznamoch FS ostane „podľa VIES …, overte manuálne“.
- **v2.29.4** – Súdne konania overené naostro: pojednávania sú v zdroji `obcianPojednavania` (predtým 404), rozhodnutia `rozhodnutie`
  fungujú; hľadá sa menom bez právnej formy („SLOVNAFT“, nie „SLOVNAFT, a.s.“, ktoré našlo 1 911 záznamov). Preverenie českej firmy
  overené naostro (Asseco Central Europe, a.s. – 7/7 zdrojov).
- **v2.29.3** – Proxy Webshare (Frankfurt) funguje – register diskvalifikácií HTTP 200. Exekúcie: naučené API `rpve-be/poverenie/po?ico=…`
  vracia pri prázdnom výsledku **HTTP 204** – teraz sa to berie ako „bez poverenia“ (predtým zbytočne prehliadač ~13 s). Diagnostika
  „Súdne konania“: názvy zdrojov priamo z JS balíka aplikácie Infosud, pokusné dopyty a výsledok kontroly.
- **v2.29.2** – Test proxy: okamžité ukončenie spojenia proxy sa hlási ako „proxy spojenie hneď ukončila – odmietla požiadavku“ (nie „neodpovedala do 0 s“), HTTP 407 ako nesprávne prihlásenie.
- **v2.29.1** – Prílohy AML do Blob storu vo Frankfurte (`FRANKFURT_STORE_ID`, prednosť pred pôvodným storom vo Washingtone);
  plánované úlohy presunuté z legacy `crons` na Vercel `schedules` (rovnaké cesty, časy a `CRON_SECRET`); v Zásadách ochrany osobných
  údajov doplnené regióny (Vercel a Blob Frankfurt, Upstash Dublin).
- **v2.29.0** – **Preverenie českej firmy**: IČO mimo RPO SR, ale v ARES → identifikácia a štatutári (ARES), spoľahlivosť platiteľa DPH
  a zverejnené účty (MF ČR), insolvenčný register (ISIR), sankcie, PEP, médiá a odkazy na závierky, exekúcie a RŽP; diagnostika „Česká firma“.
  Nová verejná stránka **AML balíky** (`/aml-baliky` – Štart, Štandard, s advokátom; cena na vyžiadanie, nezáväzná ponuka predvyplní objednávku).
- **v2.28.0** – **Strážca** (`/app/strazca`): sledovaní partneri – dlžníci a sankcie denne, register, DPH a konkurzy mesačne, prehľad
  zmien; zapnutie aj v Databáze preverení. **Automatické mazanie** po lehotách uchovávania (AML 5 rokov od skončenia vzťahu, protokoly
  5 rokov, audit 5 rokov, nepoužité dotazníky po roku) s upozornením 30 dní vopred a možnosťou ponechať s dôvodom. Nové cron úlohy
  `/api/cron/retention` a `/api/cron/watch`.
- **v2.27.0** – Web: úvod s nadpisom vľavo a celou ukážkou protokolu vpravo (viditeľná bez posúvania), menšie medzery a nadpisy na
  všetkých verejných stránkach, overenie protokolu v dvoch stĺpcoch. Test „Som povinná osoba?“ doplnený o **preverenie podľa IČO**
  (predmety podnikania z RPO). **Právne dokumenty zverejnené** v päte (VOP, ochrana osobných údajov, zmluva o spracúvaní, cookies,
  právne upozornenie) zo schváleného návrhu – miesta na doplnenie (údaje prevádzkovateľa, dátum účinnosti, DPH, regióny) sú zvýraznené.
  Ceny balíkov „na vyžiadanie“; odborná záštita „v spolupráci“.
- **v2.26.0** – **Dotazník klienta vopred** (AML): odkaz pre klienta (14 dní, voliteľne e-mailom), klient sám vyplní identifikáciu, KUV,
  účel, pôvod prostriedkov a vyhlásenia; zamestnanec jedným klikom spustí preverenie s predvyplnenými údajmi a dotazník sa pripojí k záznamu.
- **v2.25.0** – Prihlásenie: **roly vo firme** (správca firmy / preverovateľ / len na čítanie; prvý používateľ firmy je správca, kolegov si
  pridáva sám v Môj účet → Tím), **voliteľné 2FA** (aplikácia v telefóne + 8 záložných kódov), **zabudnuté heslo e-mailom** a **pozvánky
  e-mailom** cez Resend (zapne sa nastavením `RESEND_API_KEY` a `MAIL_FROM`; dovtedy kódy ako doteraz). Nová verejná stránka
  **„Som povinná osoba?“** (`/som-povinna-osoba`, test podľa § 5 zákona č. 297/2008 Z. z. v znení od 17. 8. 2026), odkaz z úvodu a z /aml.
- **v2.24.2** – Video vložené (`public/video/obozretne-ako-to-funguje.mp4`, 0,9 MB bez zvuku, náhľad `.jpg`); `/video/` je verejná cesta v `proxy.ts`.
- **v2.24.1** – Úvodná stránka: na spodku (pod cenníkom) sekcia „Pozrite sa, ako to funguje.“ s 15-sekundovým videom
  (`public/video/obozretne-ako-to-funguje.mp4`, bez zvuku, prehráva sa samo v slučke). Kým súbor v repozitári nie je, sekcia sa nezobrazí.
- **v2.24.0** – „Program, školenia a hlásenia“ (`/app/aml/program`, odkaz z AML): nastavenia programu vlastnej činnosti (určená osoba
  a zástupca s e-mailom, štatutár, činnosť, celkové riziko, revízia, verzia, schválenie) a tlač programu podľa šablóny s údajmi firmy;
  záznamy o odbornej príprave (prezenčná listina na tlač, upozornenie, keď je ročná príprava po termíne); interné hlásenia NOO
  (formy podľa šablóny, vidí ich len oznamovateľ a určená osoba / zástupca, rozhodnutie určenej osoby s odôvodnením, zdržaním a
  odoslaním FSJ, tlač „DÔVERNÉ“). Audit bez obsahu hlásení. Text programu je návrh na posúdenie advokátom.
- **v2.23.0** – prílohy AML do 25 MB: súbor nad 3,5 MB posiela prehliadač po častiach (limit tela požiadavky Vercelu 4,5 MB), časti sa
  dočasne uložia v Blob úložisku (`aml/<firma>/tmp/<id>/<n>`, stav `aml:upl:*` 1 h), po poslednej server súbor spojí, overí veľkosť,
  uloží s odtlačkom a dočasné časti zmaže. Typ súboru sa pri prázdnom MIME doplní podľa prípony (ASiC, P7M). Priebeh v tlačidle (%).
- **v2.22.0** – online vyhlásenie klienta (AML): na zázname tlačidlo „Online vyhlásenie klienta“ vytvorí jednorazový odkaz
  `/vyhlasenie/{token}` (14 dní, skopíruje sa do schránky). Klient bez prihlásenia skontroluje a doplní KUV, PEP, konanie vo vlastnom
  mene, pôvod prostriedkov a účel a potvrdí menom; uloží sa čas, IP, prehliadač a odtlačok (`aml:decl:{token}`). Na zázname sa
  zobrazí odpoveď a upozornenie, ak sa líši od dotazníka. Jednoduchý elektronický prejav vôle (nie KEP). Verejné cesty v `proxy.ts`.
- **v2.21.0** – verejné overenie záznamu AML: pri uložení sa vytvorí overovací kód (index `aml:pub:{id}` mimo odtlačku; starším
  záznamom pri prvom otvorení), v pätičke záznamu QR kód a adresa `obozretne.sk/overit/aml/{číslo}/{kód}`. Stránka ukáže len čas
  vyhotovenia, firmu, verziu, súhlas štatutára, ukončenie vzťahu, odtlačok a či obsah sedí – bez výsledkov preverenia a rizika
  (zákaz upozornenia klienta, § 18). Pri FO sa klient neuvádza.
- **v2.20.1** – Diagnostika testuje obe adresy API RPO (`rpo` = api.statistics.sk, `rpo-new` = rpoapi.minv.sk) a surový dopyt RPO
  skúša najprv novú; AI zadanie pre RPO pozná obe adresy. Po 1. 1. 2027 skontrolovať v Diagnostike, že `rpo-new` odpovedá.
- **v2.20.0** – „Kto za spoločnosť koná a podpisuje“ v identifikácii (spôsob konania z RPO, inak z výpisu ORSR; prokúra; pripomienka
  overiť totožnosť a oprávnenie podpisujúceho podľa NSS SR 1Sfk/78/2023). Nový zdroj **Súdne konania** (`courts`): pojednávania a
  zverejnené súdne rozhodnutia z Infosud (obcan.justice.sk, cez proxy), hľadá sa obchodným menom, bez bodov (informatívne, vytýčené
  pojednávania s otázkou na partnera); kým proxy nefunguje, položka ostane „Overte manuálne“. Názov zdroja v API sa skúša
  (`pojednavanie/…`) – po prvom úspešnom dopyte overiť v Diagnostike/protokole. **API RPO od 1. 1. 2027 na `rpoapi.minv.sk`**
  (dokumentácia rpo.minv.sk): do konca roka stará adresa, potom nová, pri chybe spojenia druhá (`RPO_BASE_URL` prepíše).
  Právny základ: doplnené NSS SR 1Sfk/78/2023, 1Sfk/5/2023, 4Sfk/4/2023, NS SR 5Sžf/97/2009 a C‑154/20 Kemwater ProChemie.
- **v2.19.1** – hodnotenie bez odporúčaní (súlad s VOP): „Odporúčame“ → „Bez rizikových zistení“, „Neodporúčame“ →
  „Rizikové zistenia“ (v protokole „… – v dostupných záznamoch“, „S VÝHRADOU – zistenia na posúdenie“); texty panelu výsledku
  bez „spoluprácu (ne)odporúčame“ – „O spolupráci rozhodujete vy“; poznámka protokolu: hodnotenie nie je záväzné ani stanoviskom
  prevádzkovateľa, o obchodnom vzťahu rozhoduje výlučne používateľ. Úroveň verdiktu (`recommended`…) a body sa nemenia; staré
  zapečatené protokoly ostávajú s pôvodným textom.
- **v2.19.0** – české firmy cez ARES (obchodný register ČR, MF ČR, bezplatne): AML – česká materská spoločnosť slovenského klienta
  → spoločníci o úroveň nižšie, návrh KUV a preverenie týchto osôb v sankciách a PEP (namiesto „vlastníkov zistite z dokladov“);
  AML klient – česká právnická osoba (prepínač „česká firma (ARES)“, alebo automaticky, keď IČO slovenský register nepozná):
  názov, štatutári a spoločníci z ARES, bez RPVS (česká evidencia skutočných majiteľov nie je verejná – KUV potvrdí klient).
  Diagnostika → „ARES – obchodný register ČR“ ukáže surovú odpoveď; z prostredia vývoja ARES nebol dostupný, kľúče sú podľa
  technickej dokumentácie MF ČR – **po nasadení overiť jedným českým IČO** (napr. 27082440). Partner (protokol) zatiaľ len SK.
- **v2.18.4** – kratší PDF protokol pri výpadkoch registrov: položky „Overiť manuálne“ a zálohy bez záznamu vyhľadávania a s
  orezaným súhrnom (pri zálohe bez dlhého dôvodu výpadku – zdroj a dátum sú v hlavičke položky), bez opakovanej poznámky „overenie
  zlyhalo“; prázdny kontakt, obchod, indikátory a poznámka = jedna veta; indikátory v tlači v jednom riadku; mediálne výstupy v jednom
  odseku; odkazy na zdroje v troch stĺpcoch. Okraje 2 cm ostávajú.
- **v2.18.3** – test proxy v Administrácii overí aj, či je port proxy otvorený (TCP do 5 s), „Request was cancelled“ preloží na
  „proxy neodpovedala do 15 s“ a podľa výsledku poradí: proxy nebeží / zlá adresa, alebo beží, ale neprepúšťa požiadavky
  (meno a heslo, overovanie cez IP, predplatné).
- **v2.18.2** – záloha FirmAPI podľa skutočnej odpovede (Diagnostika): pribudli exekúcie, konkurz / reštrukturalizácia /
  likvidácia a zrušenie registrácie DPH z úradnej moci; pri údajoch, ktoré FirmAPI označí ako staršie, upozornenie v súhrne.
- **v2.18.1** – Dôvera a záloha FirmAPI zdieľajú jedno volanie (1 kredit na preverenie; záloha VšZP, Union, Sociálnej poisťovne,
  daňových dlžníkov a indexu spoľahlivosti bez ďalšieho kreditu); počet všetkých volaní FirmAPI v Administrácii. Test proxy ukazuje
  priebeh („Testujem… do 30 s“) a výsledok hneď pod tlačidlom (predtým sa zobrazoval na konci stránky).
- **v2.18.0** – prílohy AML: nahrávanie dokladov do súkromného úložiska Vercel Blob (`e-m-blob`, Private) priamo pri doklade
  vo formulári aj dodatočne v uloženom zázname; každý súbor s odtlačkom SHA-256 (súčasť odtlačku záznamu), otvorenie len pre firmu,
  ktorej patrí, so zápisom do auditu; PDF, obrázky, súbory s el. podpisom do 4 MB.
- **v2.17.0** – AML záznam bez úložiska súborov:
  - Doklady do spisu podľa odpovedí (kópia dokladu, KEP, eID, plná moc, výpis, vyhlásenia, doklad o pôvode prostriedkov, súhlas …)
    so stavom v spise / chýba / netreba; „dokumentácia neúplná“ v zázname aj zozname. Nahrávanie súborov po zapojení úložiska.
  - Výpis z registrov a vyhlásenie klienta na podpis (predvyplnené) na tlač.
  - Aktualizácia záznamu s porovnaním zmien a verziami, prehľad „Na aktualizáciu“, ukončenie vzťahu (lehota 5 rokov), súhlas
    štatutára potvrdený v aplikácii, platnosť dokladu, zjednodušená starostlivosť (§ 11), „starostlivosť nemožno vykonať“ (§ 15).
- **v2.16.0** – výpadky, zoznamy a AML dotazník:
  - Tretia úroveň zálohy: keď register zlyhá a vlastná záloha nie je, jedno volanie platenej databázy FirmAPI.sk na preverenie
    (dlžníci FS, Sociálnej poisťovne, VšZP, Union, index daňovej spoľahlivosti, DPH, identifikácia); mesačný strop 300 volaní,
    využitie a kredity v Administrácii → Prístupy. Opakovaný pokus pri krátkom výpadku spojenia (všetky registre).
  - Zoznam vysokorizikových krajín EÚ aktualizovaný (od 29. 1. 2026: + Bolívia, Britské Panenské ostrovy, Rusko; − Burkina Faso, Mali,
    Mozambik, Nigéria, Južná Afrika, Tanzánia); zoznamy FATF k 30. 10. 2026; spoločník z vysokorizikovej krajiny = vysoké riziko.
    PEP: nová časť veľvyslanci SR.
  - AML dotazník: osoba konajúca za klienta (a jej oprávnenie, preverenie splnomocnenca), spôsob overenia totožnosti (§ 8), konanie
    vo vlastnom mene, druh vzťahu (príležitostný obchod od 15 000 €), druh pôvodu prostriedkov s dokladom, súhlas štatutára pri
    zvýšenej starostlivosti; všetko aj v zázname.
- **v2.15.0** – záloha posledného úspešného výsledku registra: keď register neodpovie (chyba, limit, zlyhaný automatický dopyt),
  zobrazí sa jeho posledný úspešný výsledok pre to isté IČO, najviac 7 dní starý (daňové priznanie a závierky 30 dní), označený
  „ZÁLOHA z <dátum>“ s dôvodom – v aplikácii, protokole aj archíve. Sankcie, PEP a AML sa zo zálohy neberú. Zlyhania exekúcií,
  diskvalifikácií, VšZP, Union, ÚVO a OV sa zapisujú do záznamu chýb zdrojov. Na webe a v AML zázname doplnený zákon
  č. 297/2008 Z. z. pri odkazoch na paragrafy (§ 10 – § 12, § 19, § 20).
- **v2.14.0** – menej „Overte manuálne“:
  - Zobudenie servera hneď po otvorení klientskej sekcie a AML (`?warm=1`): načíta indexy sankcií a PEP skôr, než používateľ zadá IČO;
    štítok „Pripravujem zdroje… / Zdroje pripravené“, „Preveriť“ počká na zobudenie (najviac 12 s).
  - DPH pri výpadku API Finančnej správy: po 14 s bez odpovede (alebo pri chybe) záloha z našej dennej kópie zoznamu platiteľov DPH
    (stav ku dňu snímky, v protokole označené „ZÁLOHA“); zoznam s dôvodmi na zrušenie registrácie ostáva na manuálne overenie.
- **v2.13.1** – logo v klientskej sekcii vedie na úvodnú stránku webu (nie do /app); „Klientska sekcia“ na webe vedie na /app
  (prihlásený ide rovno do aplikácie, ostatní na prihlásenie); menšie písmo a odsadenia na webe (nadpisy, ceny, ukážka protokolu);
  pri chybách API Finančnej správy sa do záznamu chýb zapisuje aj príčina spojenia (ECONNRESET, ETIMEDOUT, DNS, certifikát).
- **v2.13.0** – spoločný protokol (kompletné preverenie – partner + AML v jednom dokumente):
  - V preverení partnera tlačidlo „Doplniť AML → spoločný protokol“: zapečatí protokol a otvorí AML preverenie toho istého IČO.
  - Pri AML klientovi – právnickej osobe sa dá pripojiť zapečatené preverenie partnera z archívu (predvolene to, z ktorého sa prišlo,
    inak najnovšie za 30 dní); server overí firmu, IČO a neporušenosť pečate, odkaz je súčasťou odtlačku záznamu AML.
  - Tlač: súhrn (skóre partnera, riziko AML, QR overenia), časť A – protokol partnera, časť B – záznam AML; v zozname záznamov
    značka „+ partner“. Hodinová sadzba advokáta ostáva neurčená („podľa hodinovej sadzby advokáta“).
- **v2.12.0** – nový dizajn webu a aplikácie (fialová a zlatá, ostré hrany, Inter Tight) a 1. fáza noviniek:
  - Verejný web prerobený: úvod s meniacimi sa slovami (dlhy, exekúcie, sankcie, konkurzy, PEP), ukážka protokolu, odborná záštita
    URBAN & PARTNERS s.r.o. a LEXNERA Legal s.r.o. (len názvy), Strážca (ukážka, pripravujeme), ceny jednorazových overení pred
    záštitou; podstránky Čo overujeme, AML, Ako to funguje, Pre koho, Právny základ, overenie protokolu, právne texty.
  - Objednávka: nezáväzne Základný alebo Rozšírený balík (cena po dohode; pri rozšírenom komunikácia s advokátom podľa jeho hodinovej
    sadzby, nie je v cene) a dočasne aj jednorazové overenie (kým nebude platba kartou) – druh overenia a koho preveriť.
  - Čas poslednej obnovy sankčných zoznamov a PEP (`/api/lists-status`) na webe, pri prihlásení aj v aplikácii.
  - Aplikácia: nová hlavička, prihlásenie, skóre z 20 dielikov, „Zhrnutie“, riadok „po vyriešení zistenia … by skóre bolo“,
    vlastnícka štruktúra s návrhom KUV.
  - PDF protokol v novom vzhľade s QR kódom na overenie pravosti pri pečati; nová ikona webu (zlatý krúžok a tmavá bodka).
  - Ešte nie je: platba kartou, faktúry, e-maily z info@, Strážca, spojený protokol partner + AML.
- **v2.11.58** – AML preverenie podrobnejšie (porovnanie s overklienta.sk):
  - **Negatívne správy v médiách (adverse media)** v samostatnom AML overení (`lib/aml/media.ts`): pre klienta a najviac 4 jeho osoby
    Google News (SK aj EN) a Bing News s výrazmi trestnej činnosti; článok sa uzná, len ak titulok alebo perex obsahuje celé meno,
    posledných 10 rokov, bez duplicít; kategórie Finančná kriminalita, Korupcia, Organizovaný zločin, Terorizmus, Násilná trestná
    činnosť, Sankcie a regulačné porušenia, Trestné konanie. Pri každej správe „Netýka sa klienta / Týka sa klienta“ (`media:i`);
    neposúdená správa = stredné riziko, potvrdená = vysoké. V zázname s dátumom, zdrojom, odkazom a posúdením.
  - **Vlastnícka štruktúra a návrh KUV z registra** (`ownershipOf`): podiely spoločníkov z vkladov a základného imania (RPO
    `deposits`, `equities`), spoločníci spoločníkov – právnických osôb o úroveň nižšie s prepočítaným nepriamym podielom, návrh KUV
    (podiel ≥ 25 %, inak vrcholový manažment), „Treba dohľadať“ (zahraniční / nedohľadaní spoločníci, chýbajúce vklady); nepriami
    spoločníci – fyzické osoby sa preveria v sankciách, PEP aj médiách.
  - Súhrn počtov (sankcie, PEP, médiá, KUV) a pri každej zhode percento zhody mena a či sedí dátum narodenia.
- **v2.11.57** – Nová ikona webu: zlaté „o“ a biela bodka na fialovom zaoblenom štvorci (skrátený wordmark „o•“) – `app/icon.svg`,
  `app/favicon.ico` (16/32/48 px) a `app/apple-icon.png` (180 px). Oprava: prihlasovacia brána (`proxy.ts`) presmerúvala požiadavku na
  ikonu na prihlásenie, takže prehliadač ukazoval namiesto ikony len písmeno – ikony sú teraz z brány vyňaté.
- **v2.11.56** – Zoznam PEP cez QLever na produkcii: všetky časti za 0,3 – 0,8 s (SK obce 200, CZ 932, HU 1 042, UA 479, RU 1 691,
  BY 354, EÚ 1 110, hlavy štátov 381; spolu ~10 000 osôb), „Robert Fico“ sa nájde aj s funkciami a dátumom narodenia. Nemecko
  zablokovala ochrana pred poklesom (2 373 oproti 4 816), hoci pokles spôsobil nový filter len žijúcich osôb – časť si teraz pamätá
  verziu dopytu (`v`, odtlačok znenia bez dátumu) a pri zmenenom dopyte sa pokles neposudzuje. Pri zhode PEP sa namiesto kódov častí
  (SK-LOCAL, HEADS) zobrazí krajina pôsobenia.
- **v2.11.55** – Sankčné zoznamy overené na produkcii: všetky 4 načítané (EÚ 8 009, OFAC 17 736, UK 5 785, OSN 1 008), „Vladimir Putin“
  sa nájde v EÚ, OFAC aj UK s dátumom narodenia. Spresnenie porovnania mien: slovo s príponou dlhšou o 3 a viac znakov je iné slovo
  (Novák ≠ Nováková, Vladimir ≠ Vladimirovna) – dcéry s otčestvom sa už neukazujú ako možná zhoda otca.
- **v2.11.54** – Zoznam PEP: Wikidata (WDQS) z Vercelu odpovedá pomaly – CZ, HU a SK obce aj na druhý pokus narazili na časový limit.
  Dopyty idú teraz najprv na **QLever** (qlever.cs.uni-freiburg.de – rýchly verejný SPARQL nad tými istými dátami Wikidata, CC0;
  predpony PREFIX výslovne), pri zlyhaní na WDQS; chyba uvádza oba pokusy. Oprava: kým časť nemá vlastnú novú verziu, index použije
  jej osoby zo zoznamu predchádzajúceho formátu (predtým sa po prvej hotovej časti zvyšok zoznamu – CZ, PL, DE, RU, UA – prestal
  používať); kontrola PEP uvádza skutočný počet osôb v indexe.
- **v2.11.53** – Zoznam PEP: na produkcii prešli SK (691), SK obce (279), CZ (948), PL (2 399), DE (4 816), UA (541), RU (2 087);
  HU a AT narazili na časový limit, BY a AT na prerušené spojenie („terminated“), EÚ a hlavy štátov na 502. Dopyty teraz berú len
  žijúce osoby (`FILTER NOT EXISTS { ?p wdt:P570 [] }` – historické osoby bez dátumu konca funkcie dopyty zbytočne zväčšovali; zosnulý
  nie je PEP) a pri prerušenom prenose sa raz zopakujú. Zoznam z predchádzajúceho formátu (`aml:pep:WD`) sa použije, kým nie je
  hotová žiadna časť.
- **v2.11.52** – **AML fáza 3 a 4: samostatné AML preverenie klienta, web, objednávka, VOP.**
  - Klientska sekcia **AML** (`/app/aml`): klient – právnická osoba (IČO s návrhmi) alebo fyzická osoba (meno, dátum narodenia,
    štátna príslušnosť, pobyt, doklad); preverenie (`/api/aml/screen`, `lib/aml/record.ts`): identifikácia z RPO, KUV z RPVS,
    sankčné zoznamy a PEP (vlastné zoznamy, pri osobe s dátumom narodenia silná zhoda); posúdenie možných zhôd (menovec /
    potvrdené); dotazník (účel a povaha vzťahu, predmet, hodnota, hotovosť ≥ 10 000 €, krajina, fyzická prítomnosť, čestné
    vyhlásenie o PEP, pôvod prostriedkov, overenie KUV); hodnotenie rizika (`lib/aml/risk.ts`: zákaz / nedokončené / vysoké /
    stredné / nízke, typ starostlivosti § 10 – § 12, rozhodnutie, ďalšie preverenie o 1 / 3 / 5 rokov) – server ho pri uložení
    prepočíta. **Záznam o vykonaní starostlivosti** (`/app/aml/zaznam/[id]`, tlač / PDF) s odtlačkom SHA-256 a kontrolou
    neporušenosti, uložený bez lehoty v `aml:rec:{org}:{id}`, zoznam záznamov firmy s termínmi ďalšieho preverenia (po termíne
    červeno). Odkaz „AML“ v hlavičke klientskej sekcie.
  - Web: stránka **/aml** (pre povinné osoby – čo sa overuje, novela 73/2026, AMLR 2027, čo aplikácia nerobí, cenník), odkaz
    v menu; cenník jednorazových overení (`app/components/site/pricing.ts`: AML 9,90 €, partner 14,90 €, kompletné 19,90 €
    bez DPH – návrh); objednávka s verziami **AML klientov** a **Jednorazové overenie** (druh a koho preveriť).
  - VOP (dokument na pripomienky): nový čl. 13 o AML overení (povaha výstupu, zoznamy a zhody, sprostredkovateľ pri údajoch
    klientov, uchovávanie, jednorazové overenie a cena, zodpovednosť). Platby kartou zatiaľ nie (dohodne sa).
- **v2.11.51** – Návrhy firiem ako pri vyhľadávaní adries: od 2 znakov okamžite podľa **začiatku názvu** z vlastného indexu
  (`fsx:names` – zoradená množina „názov bez diakritiky|IČO|názov|obec“ z denného exportu platiteľov DPH, stavia ju úloha FS exportov;
  `zaddLex` / `zrangeByLex` v `lib/auth/kv.ts`), pri menej ako 3 návrhoch doplnené fulltextom RPO (celé slová kdekoľvek v názve).
  Zoznam: zelená bodka (existuje) / červená (zaniknutá), názov, IČO, obec vpravo; tlačidlo „×“ na vymazanie; chyba servera sa
  zobrazí v zozname (predtým sa zoznam pri chybe neukázal vôbec). Diagnostika „Návrhy firiem“ (surová odpoveď RPO podľa názvu).
  **Oprava: cron úlohy** (`/api/cron/ov`, `fs-exports`, `sanctions`, `pep`) blokovala prihlasovacia brána (`proxy.ts` púšťala len
  `/api/cron/socpoist`) – Vercel Cron dostával 401 a nočné obnovy nebežali; teraz sú všetky `/api/cron/*` bez relácie (každá
  overuje `CRON_SECRET`).
- **v2.11.50** – **Návrhy firiem pri písaní**: do poľa preverenia sa dá písať IČO aj názov firmy; pod poľom sa ukážu zhodné subjekty
  z Registra právnických osôb (názov, IČO, sídlo, prípadne „zaniknutá“), výber myšou alebo šípkami a Enter spustí preverenie.
  `/api/suggest` → `lib/suggest.ts`: 6–8 číslic = `search?identifier`, text = `search?fullName` (fulltext RPO hľadá celé slová bez
  diakritiky – rozpísané posledné slovo sa hľadá bez neho a výsledky sa filtrujú podľa začiatku slova), najviac 8 návrhov,
  existujúce pred zaniknutými; výsledok na 6 h v Redise. Pri zadanom názve bez výberu: jediný návrh sa preverí, inak výzva vybrať.
- **v2.11.49** – Zoznam PEP po častiach: prvé spustenie na produkcii načítalo CZ (948), SK obce a kraje (279), PL (2 399), HU (1 082),
  UA (541), BY (425), ale SK a RU dostali od Wikidata 502, EÚ 429 (súbežné dopyty zo zdieľaných adries Vercelu) a AT, DE, hlavy štátov
  časový limit – a celý zoznam sa zahodil. Teraz sa každá časť ukladá zvlášť (zlyhaná ponechá svoju predchádzajúcu verziu), dopyty
  idú postupne s jedným opakovaním pri 429/5xx, bez pomalej služby `wikibase:label`, v rozpočte ~4 min na spustenie; cron 3× denne
  dokončí, čo nestihol. Úspešné časti (< 20 h) sa neopakujú.
- **v2.11.48** – Diagnostika „Zoznam PEP – postaviť teraz“ skončila po 150 s (limit čakania panelu): dopyty na Wikidata trvajú spolu
  1–4 min. Obnova z diagnostiky teraz beží na pozadí po odoslaní odpovede (`after` z next/server, v rámci `maxDuration` 300 s),
  výsledok ukáže „Zoznam PEP – stav“. Dopyty idú po štyroch súbežne, každý najviac 50 s.
- **v2.11.47** – Záloha za nedostupný zoznam EÚ: kým zoznam EÚ chýba (výpadok servera EÚ od 17. 12.) a je nastavený
  `DILISENSE_API_KEY`, kontrola `sanctions` preverí každé meno aj u dilisense a započíta jeho sankčné záznamy (EÚ aj ďalšie).
  Volania idú cez pamäť výsledkov (24 h) a mesačný strop (`AML_MONTHLY_LIMIT`, 90); po vyčerpaní alebo výpadku zálohy sa preverenie
  nezastaví – zhrnutie uvedie „záloha neprebehla“ a odporučí sanctionsmap.eu. Po obnovení zoznamu EÚ sa záloha sama vypne;
  vypnúť ručne `AML_EU_BACKUP=0`.
- **v2.11.46** – Zoznam EÚ: server EÚ od 17. 12. 2026 presmerúva na stránku „Server temporarily unavailable“ (sorry.ec.europa.eu; výpadok
  potvrdený aj inými – OpenSanctions issue #6652). Sťahovanie rozpozná HTML stránku namiesto zoznamu a zapíše „výpadok zdroja“
  s názvom stránky; preverenie pri chýbajúcom zozname EÚ odporučí overenie na sanctionsmap.eu. Po obnovení zdroja ho načíta nočná úloha.
- **v2.11.45** – Sankčné zoznamy: prvé spustenie na produkcii načítalo UK (5 785), OSN (1 008) a OFAC (17 736) záznamov, zoznam EÚ
  zlyhal na „fetch failed“. Sťahovanie má teraz 2 pokusy priamo a potom zálohu cez proxy z Administrácie → Prístupy (`fetchViaProxy`,
  bez ohľadu na zoznam domén); chyba uvádza príčinu z každého pokusu (`errDetail` – kód z `cause`: ECONNRESET, certifikát, DNS…).
  Diagnostika „Sankčné zoznamy – náhľad“ navyše skúša spojenie na webgate.ec.europa.eu (len hlavička) a vypíše príčinu.
- **v2.11.44** – **Vlastný zoznam politicky exponovaných osôb (PEP) bez poplatkov** (kontrola `pep` v každom preverení,
  `lib/aml/pep.ts`): každú noc (`/api/cron/pep` 05:50 UTC) dopyty SPARQL na Wikidata (údaje CC0 – voľne aj na komerčné použitie)
  – osoby vo funkcii alebo najviac 13 mesiacov po jej skončení: Slovensko (celoštátne funkcie aj obce, mestá a kraje), Česko,
  Maďarsko, Poľsko, Rakúsko, Nemecko, Ukrajina, Rusko, Bielorusko, inštitúcie EÚ a hlavy štátov a predsedovia vlád celého sveta.
  Porovnávajú sa štatutári, spoločníci a KUV; zhoda je upozornenie bez bodov s funkciou osoby (pri AML zvýšená starostlivosť).
  Kľúčová otázka o sankciách a PEP, diagnostika „Zoznam PEP – stav / postaviť teraz“ (aj po častiach `&part=SK`). Rodinných
  príslušníkov Wikidata nepokrýva – doplní čestné vyhlásenie klienta v AML dotazníku (fáza 3). Iné voľne komerčne použiteľné
  zoznamy PEP neexistujú (OpenSanctions / EveryPolitician sú CC BY-NC – komerčne len s licenciou).
- **v2.11.43** – **Vlastné sankčné zoznamy bez poplatkov** (kontrola `sanctions` v každom preverení, `lib/aml/lists.ts`): EÚ (FSF),
  OSN, OFAC SDN (USA) a UK Sanctions List sa sťahujú každú noc (`/api/cron/sanctions` 05:30 UTC), prevedú na jednotný tvar
  a uložia do Redisu (každý zoznam zvlášť; chybný alebo podozrivo malý zoznam ponechá predchádzajúcu verziu). Mená subjektu,
  štatutárov, spoločníkov a KUV z RPVS sa porovnávajú vlastným algoritmom (tituly, právna forma, diakritika, prepis z cyriliky,
  dátum narodenia). Hodnotenie ako pri AML: zhoda subjektu → NEODPORÚČAME, osoba len podľa mena → manuálne posúdenie. Do prvej
  obnovy „zoznamy sa pripravujú“ (správca: Diagnostika → „Sankčné zoznamy – postaviť index teraz“; náhľad ukáže stiahnuté súbory,
  počty a ukážky záznamov – na overenie formátov, najmä UK CSV). Dilisense ostáva voliteľný (PEP, kriminálne zoznamy).
- **v2.11.42** – AML šetrí kredity (bezplatný plán dilisense má 100 volaní mesačne): predvolene sa AML spúšťa **na požiadanie** –
  v preverení je položka bez vplyvu na hodnotenie s počtom mien a tlačidlom „Spustiť AML preverenie“ (`amlOnDemand`, tlačidlo
  volá `runOne("aml")`); automaticky v každom preverení len s `AML_AUTO=1`. Pamäť výsledkov podľa mena 24 h (`AML_CACHE_HOURS`) –
  opakované preverenie tej istej firmy kredit nemíňa; mesačný strop volaní `AML_MONTHLY_LIMIT` (predvolene 90), potom chyba
  „mesačný limit“ (`lib/aml/budget.ts`).
- **v2.11.41** – **AML, fáza 1: sankčné zoznamy, PEP a kriminálne záznamy** (`lib/sources/aml.ts`, kontrola `aml`, nová kategória
  „Sankcie, PEP a kriminálne záznamy (AML)“). Preveruje sa subjekt (aj predchádzajúce mená), štatutári, spoločníci a koneční
  užívatelia výhod z RPVS (najviac 12 mien) cez API dilisense (sankcie EÚ, OSN, OFAC, UK a ďalšie, PEP, kriminálne zoznamy;
  `lib/aml/dilisense.ts`, poskytovateľ je vymeniteľný – `lib/aml/provider.ts`). Voľné zhody poskytovateľa sa prefiltrujú vlastným
  porovnaním mien (`lib/aml/match.ts`: bez diakritiky, titulov a právnej formy, tolerancia prepisu z cyriliky, dátum narodenia).
  Zhoda subjektu / osoby s dátumom narodenia na sankčnom alebo kriminálnom zozname = kritické (NEODPORÚČAME); zhoda len podľa
  mena (RPO dátum narodenia nezverejňuje) = manuálne posúdenie (menovec → „bez záznamu“, potvrdená zhoda → kritický nález);
  PEP = upozornenie bez bodov. Nová kľúčová otázka o sankciách a PEP, položka v diagnostike („AML – sankcie a PEP“), „Skúsiť
  znova“ pri kontrole. Kontrola beží len s kľúčom `DILISENSE_API_KEY` (bez neho sa preverenie nemení). Pozn.: podmienky dilisense
  povoľujú použitie na vlastné KYC – výsledky v protokoloch pre zákazníkov vyžadujú dohodu o ďalšom predaji (reseller).
- **v2.11.40** – Ukážka výsledku v úvode webu: namiesto zmeny konateľa chýbajúca účtovná závierka za predchádzajúci rok (−15),
  skóre 84 a verdikt S výhradou s odporúčaním vyžiadať si závierku – zodpovedá skutočnému hodnoteniu v aplikácii.
- **v2.11.39** – Úvod webu: krátky hlavný nadpis „Obchodujte obozretne.“ s menším podnadpisom, kratší úvodný text zarovnaný
  vľavo bez delenia slov, ukážka vpravo prerobená na podobu aktuálneho panela výsledku (skóre 90 so stupnicou, Odporúčame,
  „Čo znižuje skóre“, bez záznamu) a zarovnaná na stred stĺpca; všetky odkazy v hlavičke webu až od 1800 px, inak menu „Viac“ –
  hlavička tak nepresahuje okraj obsahu. Klientska sekcia: priebeh preverenia („Preverujem…“) v rovnakom ráme ako panel výsledku
  (hotové zdroje X / Y s pásikom, zoznam zdrojov, na ktoré sa čaká); hlavička klientskej sekcie na telefóne s navigáciou v jednom riadku.
- **v2.11.38** – Modernizácia verejného webu (`app/site.css`, `Hero.tsx`, objednávka): nadpisy bez pätiek s vyváženým zalomením,
  bodka pri nadpisoch častí, jednotné zaoblenia (16 px) a tlačidlá; v úvode ukazovatele (17 zdrojov · 10 – 30 s · pečať SHA-256)
  a pás „Údaje priamo zo zdrojov“ s inštitúciami; tabuľka verzií na úvodnej strane na celú šírku obsahu (zarovnaná s nadpisom
  a kartami); objednávka v dvoch stĺpcoch – vľavo nadpis a postup v troch krokoch, vpravo formulár. Text do bloku ostáva len
  v dlhých odsekoch a od 700 px; v kartách, krokoch, zozname registrov a na telefóne zarovnanie vľavo (bez veľkých medzier).
- **v2.11.37** – Výsledok bez posúvania: po vyhodnotení sa hlavička stránky preverenia zhustí (menší nadpis, popis v dlhšom
  riadku, voľba spolupráce a posledné preverenia v jednom riadku, vysvetlivka k spätnému prevereniu skrytá), panel výsledku ukáže
  3 najväčšie zistenia a ďalšie po kliknutí „Zobraziť ďalšie zistenia“ (tlačený protokol vždy 5) a stránka sa po dokončení
  preverenia sama posunie tak, aby bol panel výsledku celý v okne (len ak by bol pod okrajom a používateľ sa ešte neposunul).
  Overené na 1900×960, 1536×864 a 1366×768.
- **v2.11.36** – Modernizácia stránky preverenia v klientskej sekcii (CSS vrstva na konci `app/globals.css`, len obrazovka –
  tlačený protokol sa nemení): nadpisy bez pätiek, vyhľadávanie ako jeden panel, jednotné karty s jemným tieňom a zaoblením,
  kategórie kontrol ako štítky s počtom a deliacou čiarou, farebný prúžok pri kontrolách s nálezom / na manuálne overenie,
  záznam vyhľadávania zbalený do jedného riadku (rozklik ukáže celý). Opravené rozloženie karty kontroly – pri manuálnych
  kontrolách sa záznam vyhľadávania a poznámka skladali do dvoch úzkych stĺpcov. Šírka podľa rozlíšenia: telefón (vyhľadávanie
  pod sebou, stav kontroly pod názvom, identifikácia v dvoch stĺpcoch), tablet, notebook (do 1120 px) a široký monitor od 1360 px
  (obsah do 1320 px, kontroly v dvoch stĺpcoch). Formuláre kontaktu a obchodu najviac 4 polia v riadku na plnú šírku, čísla
  v hospodárení sa nelámu.
- **v2.11.35** – Nový panel výsledku preverenia (návrh D z plátna „Obozretne – návrhy panela výsledku“), spoločný komponent
  `app/components/VerdictPanel.tsx` pre aplikáciu, tlačený protokol aj archív zapečatených protokolov. Hore firma (IČO, sídlo, rok
  zápisu) a stav (overené zdroje X / Y, predbežné / konečné hodnotenie, čas a číslo preverenia); vľavo veľké skóre so stupnicou
  a hranicami verdiktu 60 a 85, verdikt a veta „čo s tým“ (koľko bodov chýba do Odporúčame, prípadne čo verdikt obmedzuje);
  vpravo „Čo znižuje skóre“ – kritické nálezy a upozornenia s bodovou zrážkou a odkazom na zdroj (najviac 5, zvyšok pri
  kontrolách), riadok „Bez záznamu: …“ so zdrojmi bez nálezu a tlačidlá Preveriť znova / Uložiť protokol PDF. Starý kruhový
  panel so zoznamom dôvodov nahradený; tlačená verzia je zhustená a čitateľná aj čiernobielo.
- **v2.11.34** – Tlačený protokol (PDF) už neobsahuje záznam vyhľadávania „Prehľadané: …“ pri jednotlivých kontrolách – na pokyn
  používateľa (protokol bol zbytočne dlhý). Záznam ostáva na obrazovke (rozbaľovací riadok) a v uloženom JSON protokolu.
- **v2.11.33** – Prepojenia osôb (`persons`) zaparkované na pokyn používateľa: zdroj sa do preverenia nezapája (`PERSONS_ENABLED = false`
  v `lib/scan.ts`), nie je v META, diagnostike ani v kľúčových otázkach; kód (`lib/sources/persons.ts`, `PersonsTable`), mock a údaje
  osôb v profile (`given`, `family`, `residence`) ostávajú pripravené na opätovné zapnutie. Preverenie má 17 zdrojov.
- **v2.11.32** – Zdroj **Registrácia pre spotrebné dane** (`fs-excise`) odstránený z preverenia na pokyn používateľa (len informačný
  údaj, bez vplyvu na hodnotenie; bral čas a prehliadač). Odstránený aj index `fsx:excise` z nočnej úlohy exportov FS (sťahuje sa už
  len zoznam platiteľov DPH), skript prehliadača `fsListFlow`, položky v diagnostike a záznamoch. Preverenie má 18 zdrojov.
- **v2.11.31** – Nový zdroj **Prepojenia osôb – ďalšie firmy štatutárov a spoločníkov** (`persons`, kategória Obchodný register):
  API RPO sa prehľadá podľa mena a priezviska každého aktuálneho štatutára, spoločníka (FO) a bývalého štatutára do 3 rokov
  (parametre `statutoryBody…` / `stakeholderPerson…`), pri každej nájdenej firme sa načíta výpis a osoba sa uzná len pri zhode
  mena, priezviska a obce bydliska (menovci s iným bydliskom sa vylúčia; bez bydliska „zhoda len podľa mena“ bez vplyvu na skóre).
  Pri prepojených firmách sa zisťuje zánik, likvidácia / konanie o zrušení, konkurz a reštrukturalizácia, exekúcia v zápise,
  dlh voči SP (index), zrušená DPH (denný index exportov FS) a daňový dlh (jeden dopyt podľa názvu). Nálezy sú upozornenia
  (konkurz −12, dlh −10, likvidácia −8, zrušená DPH −8, exekúcia −6, 3+ zaniknuté firmy za 5 rokov −8), tabuľka prepojení pri
  kontrole aj v protokole, nová kľúčová otázka „Majú štatutári a spoločníci ďalšie firmy s negatívnym záznamom?“, položka
  v diagnostike. Profil osôb z RPO nesie `given`, `family`, `residence` (aj pre ďalšie zdroje). Výpisy iných firiem sa ukladajú
  odľahčené na deň (`rpo:slim:{id}`), aby opakované preverenia register nezaťažovali. Limit zdroja 45 s. Upozornenie: parametre
  vyhľadávania podľa osoby sú podľa dokumentácie RPO API (rpo.minv.sk) – prvé overenie na produkcii cez Diagnostika → „Prepojenia osôb“.
- **v2.11.30** – Z preverenia odstránené odkazy na FinStat, FOAF a Index podnikateľa (pozostatok z čias, keď aplikácia overovala
  menej; protokolu uberali na váhe). Pri Médiách ostávajú Google a „Google – negatívne výrazy“ (vyhľadávače server často blokujú);
  Centrálny register zmlúv je uvedený pri RPVS (verejný sektor).
  Testy: dátumy rizikového subjektu v mocku sú relatívne k dnešku (vznik pred 10 mesiacmi, zmena vlastníka pred 3 mesiacmi), aby
  test „mladá firma“ nezostarol; test AI vypína prehliadač (`BROWSER_DISABLED=1`), aby bežal rovnako na stroji s Chromiom aj bez neho.
