# Architektúra Obozretne – odkiaľ berieme dáta, ako ich overujeme a kto čo rozhoduje

> Živý dokument pre ďalší vývoj. **Aktualizuje sa pri každej zmene zdroja, AI, Jev, prehliadača alebo konfigurácie**
> (pravidlá na konci). `npm test` (súbor `test/docs.test.ts`) kontroluje, že tu je každý zdroj, každé zadanie AI a každá
> premenná prostredia, ktorú kód používa. Diagramy sú v Mermaid – GitHub ich vykreslí priamo.
>
> Stav k verzii **2.52.0** (december 2026). Podrobnosti k jednotlivým registrom: [ZDROJE.md](ZDROJE.md), história zmien: [STAV.md](STAV.md),
> nasadenie: [DEPLOYMENT.md](DEPLOYMENT.md).

## Obsah

1. [Celkový pohľad](#1-celkový-pohľad)
2. [Priebeh jedného preverenia](#2-priebeh-jedného-preverenia)
3. [Registre bez API – rozhodovací strom](#3-registre-bez-api--rozhodovací-strom)
4. [Overenie cez AI – agent s prehliadačom](#4-overenie-cez-ai--agent-s-prehliadačom)
5. [Kto čo rozhoduje – pravidlá, Jev, Claude/OpenAI, človek](#5-kto-čo-rozhoduje)
6. [Zdroje a očakávané polia](#6-zdroje-a-očakávané-polia)
7. [Dátové štruktúry](#7-dátové-štruktúry)
8. [Testovanie a diagnostika](#8-testovanie-a-diagnostika)
9. [Od AI overenia k automatizácii](#9-od-ai-overenia-k-automatizácii)
10. [Konfigurácia](#10-konfigurácia)
11. [Ako tento dokument udržiavať](#11-ako-tento-dokument-udržiavať)

---

## 1. Celkový pohľad

```mermaid
flowchart LR
  U["Poverený zamestnanec<br/>/app"] -->|"IČO, stream NDJSON"| CHK["/api/check<br/>lib/scan.ts"]
  U -->|"Overiť cez AI, stream"| AIR["/api/ai/fallback<br/>lib/ai/fallback.ts"]
  A["Správca platformy<br/>/admin"] --> ADM["Nastavenia AI · Jev · Prístupy k registrom<br/>Diagnostika · Záznam AI overení"]

  subgraph SRV["Server – Vercel fra1"]
    CHK --> API["Zdroje s API<br/>RPO, RÚZ, FS, RPVS, REPLIK, médiá"]
    CHK --> IDX["Indexy v Redise<br/>Sociálna poisťovňa, Obchodný vestník"]
    CHK --> PRB["Priame dopyty do registrov bez API<br/>lib/sources/public.ts"]
    PRB --> BF["/api/browser/flow<br/>Chromium – skripty Union, OV"]
    AIR --> AG["Agent s prehliadačom<br/>lib/ai/agent.ts"]
    AIR --> WEB["Webové vyhľadávanie<br/>lib/ai/llm.ts"]
    AG --> JEV["Jev – TypeSafe<br/>lib/ai/jev.ts"]
    BF --> JEV
    CHK --> SC["Hodnotenie<br/>lib/scoring.ts, lib/keyfacts.ts"]
  end

  API --> EXT[("Štátne registre")]
  PRB --> EXT
  BF --> EXT
  AG --> EXT
  AG --> LLM["Claude / OpenAI"]
  WEB --> LLM
  PRB -.->|"blokované domény"| PX["Proxy<br/>lib/access.ts"]
  BF -.-> PX
  AG -.-> PX
  PX -.-> EXT
  SRV <--> KV[("Upstash Redis<br/>používatelia, firmy, audit,<br/>indexy, nastavenia, záznam AI")]
  CRON["Vercel Cron 04:20 / 04:40"] --> IDX
  SC --> REP["Protokol + pečať<br/>lib/seal.ts"]
```

| Vrstva | Súbory | Úloha |
|---|---|---|
| Rozhranie | `app/app/page.tsx`, `app/admin/page.tsx` | preverenie, manuálne overenie, AI s živým priebehom, administrácia |
| Orchestrácia | `lib/scan.ts`, `app/api/check/route.ts` | spustí všetky zdroje súčasne, limity, priebežné výsledky (NDJSON) |
| Zdroje | `lib/sources/*.ts` | jeden súbor na register; vracia `CheckResult` |
| Prehliadač | `lib/browser/session.ts`, `lib/browser/flows.ts`, `app/api/browser/flow` | Chromium na serveri (len v 3 funkciách), skripty bez AI |
| AI | `lib/ai/*.ts` | nastavenia, zadania (`specs.ts`), agent, webové vyhľadávanie, Jev |
| Prístupy | `lib/access.ts` | proxy pre blokované registre (predvolene `justice.gov.sk` + `obcan.justice.sk`; `DIRECT_HOSTS` – Obchodný vestník – vždy priamo), prístup k exportu OV |
| Hodnotenie | `lib/scoring.ts`, `lib/keyfacts.ts`, `lib/deal.ts` | skóre, verdikt, kľúčové fakty, indikátory obchodu |
| Záznamy | `lib/audit.ts`, `lib/ailog.ts`, `lib/errlog.ts` | audit firmy, záznam AI overení a skriptov, záznam chýb zdrojov (aj prechodných) |

---

## 2. Priebeh jedného preverenia

Všetky zdroje štartujú hneď. Na meno firmy čakajú len zdroje, ktoré ho potrebujú – a najviac 14 s.

```mermaid
sequenceDiagram
  autonumber
  participant UI as Prehliadač (/app)
  participant S as scan() – lib/scan.ts
  participant RPO as RPO (ŠÚ SR)
  participant OR as orsr.sk (záloha)
  participant R as RÚZ, Soc. poisťovňa, REPLIK, RPVS
  participant M as Registre bez API
  participant FS as Finančná správa, médiá

  UI->>S: GET /api/check?ico=…&stream=1
  par identifikácia
    S->>RPO: vyhľadanie (2. súbežná požiadavka po 5 s, limit 18 s)
    opt RPO mlčí 7 s alebo chyba
      S->>OR: hľadanie podľa IČO + aktuálny výpis
    end
  and podľa IČO, hneď
    S->>R: dopyty podľa IČO
    S->>M: VšZP, Union, OV, ÚVO, diskvalifikácie (limit 55 s)
  end
  S-->>UI: každý výsledok hneď, ako príde
  Note over S: meno = RPO, inak po 14 s názov z RÚZ
  S->>FS: FS zoznamy (meno + DIČ), médiá, ÚVO/diskv. (mená)
  S-->>UI: done – report, verdikt, kľúčové fakty
```

Číslo preverenia (`scanIdFor`) posiela server hneď v udalosti `start`, počas behu každých 10 s `ping`; ak spojenie skončí bez `done`,
rozhranie označí nedokončené zdroje ako nedostupné a report ako `incomplete`. Pečať prijme len platné číslo `SK-<IČO>-<14 číslic>`.

**Pečať a archív protokolov** (`lib/seal.ts`, Upstash Redis): „Uložiť PDF protokol“ → `POST /api/protocol/seal` zapíše
`seals:<číslo>` (pečate: čas, SHA-256, verdikt, kto), `sealcode:<číslo>` (overovací kód), `sealorg:<číslo>` (vlastník),
`sealdoc:<číslo>:<poradie>` (zapečatený obsah = kanonický JSON, gzip + base64, ~4–15 kB; z neho sa odtlačok dá prepočítať)
a záznam do `org:<id>:seals` (archív firmy, najviac 10 000). Bez doby platnosti. Archív: `GET /api/protocol/archive`
(Prehľad `/app/prehlad#partneri` → Archív zapečatených protokolov), obsah: `GET /api/protocol/archive/doc` → stránka `/protokol/<číslo>/<poradie>`
(„Obsah zhodný s pečaťou“, tlač PDF znova). Pečate spred archívu sa doplnia raz z auditu (len kód, bez obsahu).
Časti pre prehliadač (`shortHash`) sú v `lib/seal-shared.ts` (bez node:crypto/zlib).
Vytlačený protokol nesie pri pečati **QR kód** s adresou `https://obozretne.sk/overit/<číslo>/<kód>` (`app/components/SealQr.tsx`,
knižnica `qrcode`, SVG vykreslené v prehliadači; tlač čaká 450 ms na vykreslenie) – rovnako v `/app` aj v `/protokol/<číslo>/<poradie>`.

**Čas obnovy zoznamov** (`lib/aml/status.ts`, verejné `GET /api/lists-status`, cache 5 min): z `aml:lists:meta` a `aml:pep:meta`
vráti čas poslednej obnovy sankčných zoznamov (počty EU/UN/OFAC/UK) a zoznamu PEP. Zobrazuje sa na webe, pri prihlásení aj v `/app`
(„Zoznamy aktualizované dnes 05:31“, `app/components/site/live.tsx`); bez údajov „Sankčné zoznamy a PEP obnovujeme denne“.

**Rozhranie (dizajn 2027)**: `app/brand.css` (tokeny `--b-*`, triedy `n-*` pre verejný web), `app/globals.css` (aplikácia, tlač
protokolu); písma Inter Tight, Playfair Display, JetBrains Mono z balíkov `@fontsource/*` (bez Google Fonts). Skóre sa zobrazuje
ako 20 dielikov po 5 bodov s prahmi 60/85 (`VerdictPanel`), pod ním „Zhrnutie“ a riadok „čo by skóre zvýšilo“ –
`scoreIfResolved` v `lib/scoring.ts` (odstráni najzávažnejšie upozornenie, pri strope prednostne strop; pri kritickom zistení nič).
Vlastníci v identifikácii: `app/components/OwnershipTree.tsx` (spoločníci s podielom, návrh KUV – FO ≥ 25 %, inak štatutár, „Overte
zápis v RPVS“). Objednávka (`/objednavka`, `lib/orders.ts`): Základný balík (`standard`), Rozšírený balík (`rozsirene`, komunikácia
s advokátom podľa jeho hodinovej sadzby) alebo jednorazové overenie (`jednorazove` + `oneOff` aml/partner/kompletne, `target`);
pri balíkoch `volume` a záujem o Strážcu (`strazca`).

**Spoločný protokol – kompletné preverenie (partner + AML)**: tlačidlo „Doplniť AML → spoločný protokol“ v `/app` zapečatí
preverenie partnera (`POST /api/protocol/seal`) a otvorí `/app/aml?ico=…&scan=…&seq=…`; AML stránka spustí preverenie toho istého IČO
a ponúkne pripojenie zapečatených protokolov k tomuto IČO z archívu firmy (`GET /api/protocol/archive`, predvolene zvolený z adresy,
inak najnovší za 30 dní). Pri uložení (`POST /api/aml/records` s `partner {scanId, seq}`) server v `linkPartner` (`lib/aml/record.ts`)
overí, že pečať patrí firme, obsah je uložený a zhodný s odtlačkom a IČO sedí s klientom; odkaz (`partner`: číslo, poradie, kód,
odtlačok, verdikt, skóre) je súčasťou obsahu, z ktorého sa počíta odtlačok záznamu AML. Stránka `/app/aml/zaznam/<id>` potom
vytlačí jeden dokument: súhrn (skóre partnera, riziko AML, QR overenia pečate partnera), časť A – protokol partnera vykreslený
z archívu (`app/components/SealedProtocolBody.tsx`, ten istý komponent ako `/protokol/<číslo>/<poradie>`), časť B – záznam AML.

Limity: zdroj s API 25 s (potom „Zdroj neodpovedal“), registre bez API 55 s, funkcia 120 s.
Výsledky sa **neukladajú do pamäte** – každé preverenie číta registre nanovo (`CHECK_CACHE_MIN` len ako vedomá výnimka).

**Záloha posledného úspešného výsledku registra** – `lib/backup.ts`, Redis `lastgood:<zdroj>:<IČO>` (40 dní): každý jednoznačný
výsledok registra (ok / upozornenie / negatívny, pri „info“ len `data.definitive`; nie výsledok z pamäte, AI ani záloha) sa uloží spolu
s údajmi profilu, ktoré zdroj doplnil. Keď register pri ďalšom preverení zlyhá (`status: error`), nestihne limit preverenia (`capRaw`),
alebo sa pri registri bez API nepodarí automatický dopyt (`resolveManual`, aj po limite registrov bez API), použije sa posledný úspešný
výsledok, ak nie je starší ako `BACKUP_MAX_HOURS` (predvolene 7 dní; `fs-dppo` a `ruz` 30 dní). Výsledok má pole `backup {at, reason}`,
súhrn začína „ZÁLOHA z <dátum> – register teraz neodpovedal (<dôvod>)“, pribudne informácia (0 b.) a záznam vyhľadávania „ZÁLOHA“;
hodnotenie ostáva podľa zálohy. Doplnia sa len chýbajúce údaje profilu (napr. RPO: názov, štatutári). Bez zálohy: sankcie, PEP, AML
(vždy aktuálne), CRE; spätné preverenie k dátumu zálohu nepoužíva ani neukladá. Platí aj pre „Skúsiť znova“ (`runOne`). Zlyhaný
automatický dopyt registrov bez API (exekúcie, diskvalifikácie, VšZP, Union, ÚVO, OV, Dôvera s kľúčom) sa zapisuje do záznamu chýb.

**Jedno volanie FirmAPI na preverenie, zdieľané Dôverou a zálohou** (`firmapiShared`): Dôvera sa pýta s rozsahom `debtor_status,tax,tax_reliability`, takže záloha ostatných zoznamov dlžníkov a indexu spoľahlivosti z toho istého volania nestojí ďalší kredit; všetky volania za mesiac `firmapi:calls:<YYYY-MM>` (Administrácia), strop platí len pre volania vyvolané zálohou.

**Tretia úroveň zálohy – platená databáza FirmAPI.sk** (`lib/sources/firmapiFallback.ts`): ak register zlyhá a vlastná záloha nie je
(alebo je príliš stará), `fallbackFor` v `lib/scan.ts` zavolá FirmAPI – najviac **jedno volanie na preverenie** (`ctx.paidFallback`,
1 kredit; + `orsr`, ak chýba meno z RPO). Rozsahy (overené Diagnostikou 26. 12. 2026, HTTP 200): `debtor_status,tax,execution_authorizations,insolvency,erased_vat` (+ `tax_reliability`, pri 403 bez neho, potom len `debtor_status`); polia `execution_authorizations {has_active_authorizations, total_count, authorizations[]}`, `insolvency {has_active_proceedings, proceedings[]}`, `erased_vat {is_erased, entries[]}`, `tax {dic, ic_dph, is_vat_payer, vies_valid}`, `vat_registration {type, vat_payer_since}`, `meta {enriched_at, stale, stale_reason}` (pri `stale` poznámka v súhrne). Pokrýva: dlžníkov FS, Sociálnej poisťovne, VšZP, Union (zdroj v `debtor_status.sources`), exekúcie (`exek`), konkurz / reštrukturalizáciu / likvidáciu (`insolvency`), index daňovej spoľahlivosti,
registráciu DPH (len „Overiť manuálne“ – zoznam dôvodov na zrušenie nemá) a identifikáciu RPO (doplní profil). Nepokrýva
diskvalifikácie, ÚVO, OV, sankcie, PEP; Dôvera ide cez FirmAPI priamo. Výsledok má `backup.source = "firmapi"`, súhrn „ZÁLOHA – platená
databáza FirmAPI.sk (stav k …)“ a neukladá sa ako vlastná záloha. Strop `FIRMAPI_FALLBACK_MAX_MONTH` (Redis `firmapi:fallback:<YYYY-MM>`);
Administrácia → Prístupy ukazuje využitie a zostávajúce kredity (`GET /api/admin/firmapi` → `GET /v1/account/quota`, bezplatné).
**Opakovaný pokus pri prechodnej chybe spojenia** (`fetchWithTimeout` v `lib/http.ts`): „fetch failed“, ECONNRESET, DNS … do 4 s →
jeden nový pokus po 300 ms (platí pre všetky registre vrátane proxy).

**AML dotazník** (`lib/aml/risk.ts`, `AmlAnswers`): okrem účelu, predmetu, hodnoty, krajiny, PEP vyhlásenia a KUV aj druh vzťahu
(obchodný vzťah / príležitostný obchod – od 15 000 € faktor), osoba konajúca za klienta (`acting`: štatutár / splnomocnenec / zákonný
zástupca / klient sám, meno, dátum narodenia, doklad, oprávnenie – pri firme povinná, pri splnomocnencovi plná moc; splnomocnenec
zadaný pred preverením sa preverí v sankciách a PEP), spôsob overenia totožnosti podľa § 8 (`idMethod`: fyzická prítomnosť, KEP, eID
= fyzická prítomnosť; na diaľku = faktor; neoverené = chýba), konanie vo vlastnom mene (`ownBehalf`, inak v mene koho – vysoké riziko),
druh pôvodu prostriedkov s podporným dokladom (`fundsType`, `fundsEvidence`, `fundsVerified`) a súhlas štatutárneho orgánu pri zvýšenej
starostlivosti (`approval` – bez neho je záznam „nedokončený“). Spoločníci z vysokorizikovej krajiny podľa zoznamu EÚ (`highRiskCountry`,
zoznam k 29. 1. 2026 – delegované nariadenia (EÚ) 2026/46 a 2026/83) zvyšujú riziko; zoznamy FATF (k 30. 10. 2026) sú v nápovede.

**Doklady do spisu, aktualizácia a ukončenie AML záznamu** – `lib/aml/docs.ts` (`requiredDocs`, `missingDocs`): zoznam dokladov sa
skladá z odpovedí (spôsob overenia § 8 → kópia dokladu / KEP / eID / náhradné overenie; firma → výpis z registra; splnomocnenec → plná moc;
zložitá štruktúra → schéma; KUV a PEP → vyhlásenie klienta; pôvod prostriedkov → doklad podľa druhu; zvýšená starostlivosť → súhlas;
posúdený menovec → podklad; potvrdená správa → článok). Stav v `answers.docs` (v spise / chýba / netreba s dôvodom; „nahraté“ po zapojení
úložiska), v zázname `docs {required, missing}` (súčasť odtlačku, nemení riziko – „dokumentácia neúplná“). Aplikácia vytvorí na tlač
**výpis z registrov** (`/app/aml/zaznam/<id>/vypis`) a **vyhlásenie klienta na podpis** (`/app/aml/zaznam/<id>/vyhlasenie`).
Aktualizácia: `/app/aml?update=<id>` predvyplní odpovede, ukáže zmeny oproti predchádzajúcemu preverovaniu a uloží novú verziu
(`previousId`, `version`; staršia verzia ostáva nezmenená, v zozname „nahradené“). Prehľad „Na aktualizáciu“ (termín do 30 dní, neúplné
doklady). `POST /api/aml/records/<id>` – `action: "end"` (ukončenie vzťahu, `aml:end:*` + `aml:ended:<org>`, mimo odtlačku; lehota
uchovávania 5 rokov) a `action: "approve"` (súhlas štatutára prihláseným používateľom inej osoby ako autor, `aml:approval:*` s odtlačkom
záznamu). Ďalej v dotazníku: platnosť dokladu totožnosti, zjednodušená starostlivosť (§ 11, len nízke riziko s odôvodnením) a
„Starostlivosť nemožno vykonať“ (§ 15 – zákaz, posúdenie neobvyklej obchodnej operácie).

**Prílohy AML (doklady do spisu)** – `lib/aml/files.ts`, Vercel Blob `e-m-blob` v režime **Private** (balík `@vercel/blob`, OIDC):
`POST /api/aml/files` (multipart: `scope` = číslo preverenia / záznamu, `doc` = kľúč dokladu, `file`; PDF, JPG, PNG, WEBP, HEIC, ASiC, P7M,
najviac 25 MB; nad 3,5 MB po častiach – limit tela funkcie Vercel 4,5 MB) uloží súbor pod `aml/<firma>/<číslo>/<doklad>/<sha256[0..16]>-<názov>` a do registra
`aml:file:<cesta>` (firma, SHA-256). Pri uložení záznamu `sanitizeDocs` prijme len súbory, ktoré firma nahrala a sedí odtlačok
(`verifyFile`) – odtlačky príloh sú v odtlačku záznamu. Po uložení sa doklady dopĺňajú ako **dodatočné prílohy** (`aml:extra:<firma>:<id>`,
záznam sa nemení; počet chýbajúcich v zozname `aml:docsfix:<firma>`). `GET /api/aml/files?path=…` vydá súbor len firme, ktorej patrí
(audit „AML príloha otvorená“), `?status=1` – je úložisko nastavené. Vymazanie po uplynutí 5 rokov od skončenia vzťahu – doplní sa úloha.

**Zobudenie servera pred preverením (studený štart)** – `lib/warm.ts`, `app/components/useWarm.tsx`: po otvorení `/app` (a pri kliknutí
do vyhľadávania, ak od posledného zobudenia prešli 4 min) rozhranie zavolá `GET /api/check?warm=1`, na AML stránke `GET /api/aml/screen?warm=1`
– tá istá funkcia, ktorá potom preveruje, načíta do pamäte index sankčných zoznamov a PEP a stav indexu DPH; nič nezapisuje. Štítok
„Pripravujem zdroje… / Zdroje pripravené“ pri vyhľadávaní; „Preveriť“ pred spustením počká na zobudenie (najviac 12 s). Väčšina chýb
v zázname chýb zdrojov vznikala pri studenom štarte (načítanie indexov + súbežné dopyty → limit).

---

## 3. Registre bez API – rozhodovací strom

```mermaid
flowchart TD
  START(["Register bez API<br/>VšZP, Union, OV, ÚVO, diskvalifikácie"]) --> HTTP["1. Priamy HTTP dopyt servera<br/>public.ts – attemptsFor + judgeFor"]
  HTTP -->|"jednoznačné: tabuľka s IČO / hlásenie o prázdnom výsledku"| DONE["Výsledok automaticky<br/>bez záznamu alebo záznam"]
  HTTP -->|"neviem / 401 / 403"| BRW{"Je skript cez prehliadač?<br/>Union, OV"}
  BRW -->|áno| FLOW["2. Skript – flows.ts<br/>vyplní IČO, odošle, prečíta tabuľku,<br/>OV: rozsah 3 roky, 100 na stranu, všetky strany"]
  FLOW -->|"pevné pravidlá jednoznačné"| DONE
  FLOW -->|"pravidlá: neviem"| MAN["Manuálne overenie<br/>+ tlačidlo Overiť cez AI<br/>(Jev len orientačný odhad v zázname)"]
  BRW -->|nie| MAN
  OVX["OV: index z exportu MS SR<br/>(ak je prístup)"] -->|"ak existuje, má prednosť"| DONE
  PX["Proxy z administrácie<br/>pre justice.gov.sk"] -.->|"odblokuje 403"| HTTP
```

Pravidlo bezpečnosti: **„bez záznamu“ len vtedy, keď server videl odoslané hľadanie a výslovné prázdne výsledky.** Neúplné
čítanie (stránkovanie, chyba) bez nálezu = „neviem“.

---

## 4. Overenie cez AI – agent s prehliadačom

```mermaid
flowchart TD
  BTN(["Overiť cez AI"]) --> CFG{"spec.browser a prehliadač dostupný?"}
  CFG -->|"nie"| WEB["Webové vyhľadávanie<br/>Claude: web_search + web_fetch<br/>OpenAI: web_search"]
  CFG -->|"áno"| PRE["Úvod servera bez AI – searchPrelude<br/>cookies, pole IČO podľa popisu/name,<br/>prepínač dátumov, odoslanie"]
  BTN -->|"Obchodný vestník"| OVF["Pevný postup servera ovFlow<br/>všetky strany, druhy podaní"]
  OVF -->|"rozhodol"| OK
  OVF -->|"neviem"| CFG
  PRE -->|"odoslané"| JEV["Jev – len orientačný odhad<br/>pre model, nerozhoduje"]
  JEV --> LLM
  PRE -->|"pole nenájdené"| LLM["Model ovláda prehliadač<br/>open_page, fill, click, press_enter,<br/>select_option, wait, read_page"]
  LLM --> OUT["JSON: result, summary, findings, evidence, data"]
  WEB --> OUT
  OUT --> VER{"Kontrola servera<br/>verifyAgentClaims + dôkaz z oficiálnej domény"}
  VER -->|"prešla"| OK["Overené s dôkazom zo stránky<br/>a krokmi ľudskými slovami"]
  VER -->|"nie"| REJ["AI nevedela overiť – manuálne<br/>s dôvodom zamietnutia"]
  OK --> LOG[("Záznam AI overení")]
  REJ --> LOG
```

- Model je **predvolene štandardný** (Claude Sonnet 5 / GPT‑5.5); rýchly (Haiku 4.5 / GPT‑6 Luna) je voľba v administrácii
  s automatickým zopakovaním na štandardnom pri chybe modelu.
- Model nikdy nerozhoduje sám: „bez záznamu“ vyžaduje odoslaný formulár a IČO na stránke s výsledkom nesmie byť pri údajoch o dlhu;
  „nájdený“ vyžaduje IČO alebo názov na stránke, ktorú server naozaj videl.
- Priebeh sa streamuje (`/api/ai/fallback?stream=1`): akcie s názvom poľa, popis stránky, vety modelu, verdikt kontroly.
- **Právny dokument stojí na dôkaze, nie na istote modelu (v2.11.0):** Jev nikdy neuzatvára výsledok; Obchodný vestník najprv pevným
  postupom (`ovFlow`), „bez záznamu“ od AI sa pri OV neuzná. Kroky v protokole ľudskými slovami (`lib/browser/steps.ts`).

---

## 5. Kto čo rozhoduje

| Krok | Pevné pravidlá servera | Jev (TypeSafe) | Claude / OpenAI | Človek |
|---|---|---|---|---|
| Zdroje s API (RPO, RÚZ, FS, RPVS, REPLIK, Soc. poisťovňa) | **rozhoduje** | – | len záloha na tlačidlo pri výpadku | pri chybe |
| VšZP, ÚVO (priamy dopyt) | **rozhoduje** | – | tlačidlo, ak pravidlá nevedia | áno |
| Union, Obchodný vestník (skript v prehliadači) | **rozhoduje** | len orientačný odhad (nerozhoduje) | tlačidlo (OV: najprv pevný postup) | áno |
| Register diskvalifikácií | rozhoduje (s proxy) | v AI overení | agent (s proxy) | áno |
| Vyhodnotenie stránky po úvode servera (AI tlačidlo) | kontroluje tvrdenie (citát zo stránky) | orientačný odhad pre model | **výsledok s dôkazom**, navigácia | – |
| Navigácia neznámym formulárom | úvod (IČO, dátumy, odoslanie) | – | **agent** | – |
| Médiá – relevancia článkov | filtre mien, aliasov, štatutárov | – | – | posúdenie |
| CRE, Dôvera | – | – | – | **len manuálne** |
| Indikátory obchodu (SKDP 03/2024) | IBAN v zozname FS (`checkBankAccount`; posledný úspešný zoznam účtov partnera `fs:bank:{ičo}` 30 dní ako záloha s dátumom) | – | – | **vyplní zamestnanec** |
| Odporúčané otázky na partnera (`Finding.ask`, napr. chýbajúca závierka) | navrhne otázku | – | – | **zapíše dôvod** do protokolu (skóre nemení) |
| Verdikt a skóre | **lib/scoring.ts** | – | – | manuálne výsledky menia skóre |

Skóre = 100 − kritické − min(upozornenia, 40) + min(pozitíva, 10); akýkoľvek kritický nález ⇒ NEODPORÚČAME;
≥ 85 ODPORÚČAME, ≥ 60 S VÝHRADOU. Zistenie so stropom (`Finding.cap = "caution"`, napr. chýbajúca účtovná závierka) ⇒ najviac
S VÝHRADOU a skóre najviac 84 – pozitíva ho nevyvážia. Rovnako pri nedostupnej identifikácii (RPO) alebo 3+ nedostupných
zdrojoch – nič neoverené nesmie vyzerať ako „bezpečný partner“.

---

## 6. Zdroje a očakávané polia

### Automatické zdroje (API, indexy)

| id | Register | Ako získavame | Kľúčové polia (profil / `data`) | Hodnotenie | Test |
|---|---|---|---|---|---|
| `rpo` | RPO (ŠÚ SR), záloha orsr.sk | REST `api.statistics.sk/rpo/v1` – search + entity; záloha HTML ORSR (windows‑1250); keď RPO neuvádza žiadnu „ďalšiu právnu skutočnosť“, krížová kontrola sekcie vo výpise ORSR (`legalFactFindings`) | `name, address, legalForm, established, terminated, statutory[], owners[], registrationNumber, lastStatutoryChange, lastOwnershipChange, acting, actingSource, procurators[], procuraActing` (spôsob konania z RPO `authorizations`, prokuristi zo zainteresovaných osôb typu „prokurista“; keď RPO spôsob konania neuvádza, z výpisu ORSR – sekcie „Konanie menom spoločnosti“ a „Prokúra“; zobrazenie „Kto za spoločnosť koná a podpisuje“); `data.legalFacts, dissolution, via` | zánik −100, likvidácia −70, konkurz −90, časté zmeny, jurisdikcie | offline, retro, orsr |
| `persons` | Prepojenia osôb (`lib/sources/persons.ts`) – **zaparkované od v2.11.33** (`PERSONS_ENABLED = false` v `lib/scan.ts`; kód, mock aj tabuľka ostávajú, do preverenia sa nezapája) | RPO `search?statutoryBodyGivenName/FamilyName` a `stakeholderPersonGivenName/FamilyName` (fulltext bez diakritiky, dokumentácia rpo.minv.sk/rpo-api-doc.html) pre aktuálnych štatutárov, FO spoločníkov a bývalých štatutárov (≤ 3 r.), najviac 6 osôb; výpis každej nájdenej firmy (`entity/{id}?showHistoricalData=true`, odľahčený v Redise `rpo:slim:{id}` na deň, najviac 8 na osobu / 16 spolu, rozpočet 17 s, 4 súbežne); osoba sa uzná, len ak je vo výpise s rovnakým menom, priezviskom **a obcou bydliska** (RPO `address` osoby – od v2.11.31 v profile ako `given, family, residence`); menovci s iným bydliskom sa vylúčia, bez bydliska na porovnanie = „zhoda len podľa mena“ (info, bez skóre). Pri každej firme: zánik, „v konkurze / v likvidácii“ v mene, `otherLegalFacts` (`classifyLegalFact`), index dlžníkov SP (`spDebtorByIco`), index DPH exportov (`vatHistory`), daňoví dlžníci jedným dopytom podľa názvu (`taxDebtorQuick`, len s kľúčom FS) | `profile.statutory[].given/family/residence`; `data.persons[] {name, role, returned, examined, excluded, companies[] {ico, name, role, since, until, currentRole, terminated, verified, flags[], risky}}` | konkurz / reštrukturalizácia inej firmy −12 (ďalšie −5), likvidácia / konanie o zrušení −8, dlh SP / daňový −10, zrušená DPH −8, exekúcia v zápise −6, ≥ 3 zaniknuté firmy za 5 r. −8; všetko upozornenia (indikátor rizika, nie nález o subjekte); limit zdroja 45 s (`DEADLINE_BY_ID`), kľúčová otázka „Majú štatutári a spoločníci ďalšie firmy s negatívnym záznamom?“ | offline |
| `ruz` | Register účtovných závierok | REST `registeruz.sk/cruz-public/api` | `dic, ruzName, ruzAddress`; `data.metrics[] (revenue, profit, equity, liabilities), lastFiledYear, filedExpected, incomplete` | záporné VI −30; chýba závierka za minulý rok −15, verdikt najviac S VÝHRADOU + otázka na partnera (dôvod do protokolu); 2+ obdobia −40 | offline, scoring |
| `fs-debtors` | Daňoví dlžníci | FS OpenData `ds_dsdd` – prehľadateľné len `nazov_subjektu`, `obec` (zoznam nemá IČO); hľadá sa **celým obchodným menom s právnou formou** (varianty zápisu „s.r.o./s. r. o./spol. s r. o.“, „a.s./a. s.“, nakoniec meno bez formy), číta až 10 strán; zhoda = `companyKey` celého mena (adresa sa neporovnáva – v zozname FS môže byť iná) | `data.slug, rows[], searchedBy, trail[]` (podľa čoho, čo API vrátilo) | dlžník −45; nenájdené celým menom vo všetkých zápisoch = bez záznamu s uvedenou metódou (od v2.11.23; bez mena → kontrola počká na RPO/RÚZ) | offline; **pri chybe API** (napr. `ECONNRESET`) denná kópia exportu `FS_EXPORT_DEBTORS` (`fsx:debt` podľa IČO, `fsx:debtn` podľa mena, `debtorFromIndex`, ak nie je staršia ako `FS_COPY_MAX_DAYS`, predvolene 45 dní), až potom záloha; zhrnutie končí „Posledný záznam z …“ |
| `fs-vat` | DPH a dôvody na zrušenie | FS OpenData (IČ DPH, `ds_dphz`, IBAN zoznam) | `icDph`; `data.row` | dôvody na zrušenie −35 | offline + denný index exportu `ds_dphs.zip` (`fsexports.ts`): dátum/druh registrácie a **história zrušení** – subjekt, ktorý v snímke z predchádzajúceho dňa bol a dnes nie je, dostane okno zániku registrácie (Redis `fsx:vat:gone`); FS archív zoznamu nevedie, história sa buduje od spustenia úlohy; **záloha pri výpadku API FS** (bez odpovede do `FS_VAT_API_MS`, predvolene 14 s, alebo chyba): `vatFromIndex` – registrácia a zánik z indexu (ak nie je starší ako `FS_COPY_MAX_DAYS`, súhrn končí „Posledný záznam z …“) a **zoznam s dôvodmi na zrušenie registrácie z dennej kópie exportu `ds_dphz.zip`** (`fsx:vatrisk`, `vatRiskPart`, ak nie je starší ako `FS_COPY_MAX_DAYS` → výsledok je definitívny, inak „Overiť manuálne“); až potom EÚ VIES (tiež doplnené o kópiu zoznamu) a záloha FirmAPI (tiež) |
| `fs-ids` | Index daňovej spoľahlivosti | FS OpenData `ds_iz_ran` | `data.row.hodnotenie` | menej spoľahlivý −20 | offline; **pri chybe API** denná kópia exportu `FS_EXPORT_IDS` (`fsx:ids`, `idsFromIndex`, do `FS_COPY_MAX_DAYS`), až potom záloha |
| `fs-dppo` | Daňové priznanie PO | FS OpenData `ds_dppos` (len subjekty s nenulovou daňou); keď subjekt v zozname nie je, podanie podľa Registra účtovných závierok (`ctx.ruzDone`: posledná uložená závierka – ukladá sa s priznaním; riadok „Daň z príjmov“ výkazu ziskov a strát = `metrics.incomeTax`) | `data.filed, year, tax, via (ruz)` | závierka za očakávaný rok chýba – upozornenie (bez postihu, postih dáva RÚZ) | offline |
| `socpoist` | Dlžníci Sociálnej poisťovne | index v Redise z exportu (cron 04:20) | `data.row, amount, preparing` | dlžník −35 kritické | offline |
| `insolvency` | REPLIK | HTML vyhľadávanie konaní | `data.proceedings[], dissolution, asOf` | prebiehajúce konanie – kritické, minulé −8 | offline, retro |
| `convicted` | Odsúdené právnické osoby – zoznam právoplatne odsúdených (Generálna prokuratúra SR, otvorené údaje, licencia **CC0 1.0** (dielo, databáza aj osobitné právo k databáze), „neobsahuje osobné údaje“ – podľa katalógu data.slovensko.sk 1. 1. 2027; `lib/sources/convicted.ts`) | **Denná kópia** `lib/sources/convictedcopy.ts`, cron `/api/cron/convicted` 04:10 UTC: jeden CSV súbor `genpro.gov.sk/fileadmin/Otvorene_udaje/gpsr_zoznam_odsudenych_pravnickych_osob.csv` → `convx:ico` (hash IČO → JSON), `convx:meta`. Ukladá sa len názov, súd, spisová značka, dátumy, paragrafy a druhy trestov (bez voľného textu rozsudku). Nový súbor sa prijme, len ak má známu hlavičku, aspoň 300 firiem a aspoň 80 % predchádzajúceho počtu; inak ostáva posledný dobrý zoznam. Do prvého stiahnutia platí `lib/data/convicted.json`. Zhoda výlučne podľa IČO. Výsledok uvádza dátum poslednej právoplatnosti v zozname; „nenašla sa“ nie je „bez odsúdenia“. Ranná kontrola hlási kópiu staršiu ako 72 h, po 90 dňoch sa nepoužije (`manual`). Zo zálohy (`lib/backup.ts`) sa neberie | `data.convictions[] {court, date, ref, final, sections, penalties}, listUntil, listAt` | boduje sa len najzávažnejšie: trest zrušenia právnickej osoby −40 kritické; trestný čin v oblasti daní a poistného (§ 276 – 278a) právoplatný za posledných 5 rokov −35 kritické; ostatné −25 upozornenie so stropom S výhradou | convicted |
| `rpvs` | RPVS | OData v2 | `data.kuv[], partnerId, cisloVlozky, deleted` | informatívne / pozitívne | offline |
| `sanctions` | Sankčné zoznamy EÚ, OSN, USA, UK – **vlastný denný index, bez poplatkov** (`lib/aml/lists.ts`, kontrola `checkSanctions` v `lib/sources/aml.ts`, v každom preverení) | Nočná úloha `/api/cron/sanctions` (05:30 UTC) stiahne EÚ FSF XML 1.1 (`webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw`; `sanctionEntity` → `subjectType`, `nameAlias@wholeName`, `birthdate`, `citizenship`, `regulation@programme`), OSN `scsanctions.un.org/resources/xml/en/consolidated.xml` (`INDIVIDUAL`/`ENTITY`: `FIRST_NAME`…`FOURTH_NAME`, `*_ALIAS/ALIAS_NAME`, `INDIVIDUAL_DATE_OF_BIRTH`, `NATIONALITY`), OFAC `SDN.CSV` + `ALT.CSV` (`sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/`; bez hlavičky, „PRIEZVISKO, Meno“, DOB a národnosť z poznámky, lode a lietadlá vynechané) a UK Sanctions List CSV (`sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv`; stĺpce podľa hlavičky – `Unique ID`, `Name 1…6`, `Designation Type`, `D.O.B`, aliasy pod rovnakým ID, lode vynechané). Sťahovanie: 2 pokusy priamo, potom cez proxy z Administrácie (`fetchViaProxy`), chyba s príčinou (`errDetail`). Každý zoznam zvlášť v Redise `aml:list:{EU|UN|OFAC|UK}` (JSON → gzip → base64 po 200 000 znakov), stav `aml:lists:meta`; zlyhaný alebo podozrivo malý zoznam (EÚ < 1000, OSN < 300, OFAC < 3000, UK < 500) ponechá predchádzajúcu verziu (`lastError`). Preverenie: index v pamäti inštancie (1 h), kandidáti podľa prvých 3 znakov slova po prepise, `nameScore` ≥ 0,88, potom `classifyHits` | `data.subjects[]`, `data.matches[]` (ako `aml`), `data.lists` (počty a dátumy); záznam vyhľadávania so stavom k dátumu obnovy | subjekt ≥ 0,97 / osoba s rovnakým dátumom narodenia → kritické −100; osoba len podľa mena → `manual`; bez indexu „zoznamy sa pripravujú“ (`info`); zoznam starší ako 3 dni → poznámka; **chýba zoznam EÚ a je `DILISENSE_API_KEY`** → každé meno aj u dilisense, berú sa len sankčné záznamy (`withEuBackup`; pamäť 24 h a mesačný strop z `lib/aml/budget.ts`; chyba zálohy preverenie nezastaví, `data.euBackup {used, failed}`), vypnúť `AML_EU_BACKUP=0`; limit 40 s | sanctions |
| `pep` | Politicky exponované osoby – **vlastný zoznam z Wikidata (CC0), bez poplatkov** (`lib/aml/pep.ts`, kontrola `checkPep` v `lib/sources/aml.ts`, v každom preverení) | Úloha `/api/cron/pep` 3× denne (05:50, 07:20, 09:40 UTC): SPARQL najprv na QLever (`qlever.cs.uni-freiburg.de/api/wikidata`, rýchly, s PREFIX), pri zlyhaní na `query.wikidata.org` (vlastný User-Agent, dopyty postupne – súbežné Wikidata zo zdieľaných adries Vercelu odmieta 429/502 –, 50 s, pri 429/5xx jedno opakovanie; názov funkcie cez `rdfs:label`, bez pomalej služby `wikibase:label`; z diagnostiky beží na pozadí cez `after`). **Po častiach**: každá časť zvlášť v `aml:pep:part:{K}`, spustenie robí chýbajúce, zlyhané alebo staršie ako 20 h (najstaršie prvé) v rozpočte ~4 min, zvyšok dokončí ďalšie spustenie; zlyhaná časť alebo pokles pod 50 % ponechá jej predchádzajúcu verziu – žijúce osoby (`wdt:P31 wd:Q5`, bez `P570`) s funkciou `p:P39` bez konca alebo skončenou najviac pred 13 mesiacmi (§ 6 zákona 297/2008: PEP ešte 12 mesiacov po skončení); časti: `SK` (funkcie s `P1001`/`P17` = Slovensko), `SK-LOCAL` (`P1001` = obec / kraj na Slovensku), `SK-DIPLO` (veľvyslanci SR – funkcie `P279+` veľvyslanec s `P1001`/`P17`/`P642`/`P137` = Slovensko), `CZ`, `HU`, `PL`, `AT`, `DE`, `UA`, `RU`, `BY`, `EU` (`P1001` = krajina / EÚ) a `HEADS` (hlavy štátov `P35` a predsedovia vlád `P6` všetkých krajín). Mená `sk` + `en`, dátum narodenia `P569`, funkcie s rokmi. Stav `aml:pep:meta` (`parts{K: count, at, ms, error, errorAt}`); index zlúči všetky časti (tá istá osoba z viacerých častí = jeden záznam). Kategórie funkcií zodpovedajú zoznamu FSJ „Zoznam významných verejných funkcií“ (k § 6) | `data.matches[] {subject, roles, name, positions, dob …}`; záznam vyhľadávania s počtom osôb a dátumom | zhoda (len podľa mena – RPO dátum narodenia nezverejňuje) → upozornenie 0 b. s otázkou (zvýšená starostlivosť); porovnávajú sa len fyzické osoby; bez zoznamu „zoznam PEP sa pripravuje“; rodinných príslušníkov a blízke osoby nepokrýva (čestné vyhlásenie klienta) | pep |
| `aml` | PEP a kriminálne záznamy cez dilisense (`lib/sources/aml.ts`, voliteľné) – **len s kľúčom `DILISENSE_API_KEY`** (`amlEnabled`; bez neho sa kontrola nespúšťa a nie je v `META`); predvolene **na požiadanie** (`amlOnDemand`: položka `info` s `data.onDemand`, tlačidlo „Spustiť AML preverenie“ → `runOne("aml")`), automaticky s `AML_AUTO=1`; pamäť výsledkov podľa mena a mesačný strop volaní `lib/aml/budget.ts` | API dilisense `GET api.dilisense.com/v1/checkIndividual` / `checkEntity` (`names`, `fuzzy_search=1`, `dob` dd/mm/yyyy ak je známy; hlavička `x-api-key`; `lib/aml/dilisense.ts`, rozhranie poskytovateľa `lib/aml/provider.ts`). Mená (`amlSubjects`, najviac 12, bez duplicít bez diakritiky/titulov/právnej formy): subjekt, 2 predchádzajúce mená, štatutári, spoločníci, KUV z RPVS (`ctx.rpvsDone`, čaká najviac 15 s); po 4 súbežne. Zhody poskytovateľa sa prefiltrujú (`classifyHits`, `lib/aml/match.ts`: `nameScore` ≥ 0,9 – všetky slová kratšieho mena s Jaro-Winkler ≥ 0,9 aj po prepise, osoba aspoň meno + priezvisko; iný dátum narodenia alebo osoba ↔ subjekt = vylúčené) | `data.subjects[] {name, kind, roles}`, `data.matches[] {subject, roles, strength, score, type, list, name, dob, citizenship, pepType, positions, listedOn, details}`, `data.failed[]`; pri možnej zhode `penaltyIfFound 100, severityIfFound critical` | sankcia / kriminálny záznam: subjekt so skóre ≥ 0,97 alebo osoba ≥ 0,95 s rovnakým dátumom narodenia → kritické −100 (NEODPORÚČAME); len podľa mena → `manual` (posúdi zamestnanec); PEP → upozornenie 0 b. s otázkou (zvýšená starostlivosť); časť mien zlyhala → `error`; limit 40 s (`DEADLINE_BY_ID`); kľúčová otázka „Je subjekt alebo jeho osoby na sankčnom zozname…?“ | aml |
| `ares` (pomocný, nie je položka protokolu) | ARES – obchodný register ČR (MF ČR, `lib/sources/ares.ts`), bezplatne, bez registrácie | REST `GET {ARES_BASE_URL}/ekonomicke-subjekty-vr/{ičo}` (predvolene `https://ares.gov.cz/ekonomicke-subjekty-v-be/rest`; 404 = subjekt nie je vo VR); kľúče podľa technickej dokumentácie MF ČR „Katalog veřejných služeb“ (`ZaznamVr`): `primarniZaznam`, `obchodniJmeno[].hodnota`, `statutarniOrgany[].clenoveOrganu[]` (`fyzickaOsoba {jmeno, prijmeni, datumNarozeni, adresa.kodStatu}`, `pravnickaOsoba {obchodniJmeno, ico}`, `clenstvi.funkce.nazev`), `spolecnici[].spolecnik[]` (`osoba`, `podil[].velikostPodilu {typObnos, hodnota}` – percentá alebo zlomok), `akcionari[]`; položky s `datumVymazu`, zaniknutým členstvom (`clenstvi.clenstvi.zanikClenstvi`) alebo funkciou sa vynechajú. Použitie: 1) AML – česká materská spoločnosť (spoločník PO s krajinou Česko a IČO) → nepriami spoločníci a návrh KUV o úroveň nižšie (`ownershipOf`, `source: "ARES"`), preverenie nepriamych FO v sankciách a PEP; 2) AML klient – česká PO (prepínač „česká firma (ARES)“ alebo IČO, ktoré RPO nepozná) → profil z ARES (`registrationOffice` = „Obchodný register ČR (ARES)“, bez RPVS). Česká evidencia skutočných majiteľov nie je verejná – KUV potvrdzuje klient (vyhlásenie, výpis z ESM). Kľúče overiť v Diagnostike → ARES (surová odpoveď) | `AresCompany {ico, name, statutory[], owners[] {share, entity, ico, country}}` | bez skóre; nenájdená / neodpovedajúca česká matka → úloha „vlastníkov zistite z dokladov“ | ares |
| `news` | Médiá | Google News, Bing, slovenské weby | `data.articles[], rejected[], query, variants` | negatívne správy −10 upozornenie | offline |

### Registre bez API (`lib/sources/manual.ts`)

| id | Register | Ako získavame | Očakávaný výsledok stránky | Postih pri náleze | Test |
|---|---|---|---|---|---|
| `vszp` | VšZP – dlžníci | POST formulár (vypnutie ochrany + `typ, nazov, docid`) | tabuľka „Obchodné meno · Obec · Ulica · PSČ · Pohľadávka“ alebo „Nenašli sa žiadne záznamy.“ | −25 kritické | public |
| `union` | Union – dlžníci | API 401 → skript v prehliadači | pole „Zadajte priezvisko, IČO…“, tabuľka „… · IČO · Pohľadávka …“, „Žiadne data · 0–0 z 0“ | −25 kritické | public, agent |
| `ov` | Obchodný vestník | index z exportu MS SR (ak je prístup) → skript v prehliadači | prepínač „dňa / od–do“, pole „IČO:“, „Vyhľadať podania“, tabuľka „# · Typ podania · Dátum · Kapitola · Subjekt · OV“, stránkovanie | −30 upozornenie (konkurz/likvidácia/zrušenie/dražba/zníženie imania/výzva veriteľom) | public, ovflow |
| `uvo` | ÚVO – zákaz účasti – **MIMO POČTU ZDROJOV od v2.51.0** (`uvoReference` v `manual.ts`, `offCount: true`): ochrana ÚVO odmieta dopyty nášho servera, preto je v protokole len riadok „Overte ručne“ s odkazom na výsledok pre IČO – bez vplyvu na skóre, počet a predbežnosť. Automatický dopyt ostáva v kóde (diagnostika `?source=uvo`, test) a po povolení prístupu sa vráti do `MANUAL` | GET globálne vyhľadávanie `searchType=OSZ` (najprv IČO – rozhodujúci dopyt, potom názov; 14 s na dopyt, 30 s spolu); súbežne podľa mien osôb bez titulov (štatutári, spoločníci – FO, najviac 4) – zhoda mena = možná zhoda (upozornenie, strop S výhradou, otázka na totožnosť) | „Zadaný výraz nebol nájdený.“ / „N záznamov“ | −15 upozornenie | public |
| `diskv` | Register diskvalifikácií | justice.gov.sk – 403 z dátových centier → proxy Webshare (HTTP 200 od 6. 10. 2026). Stránka je len obal: zoznam vykresľuje aplikácia React (`obcan.justice.sk/pilot/isu`) s API `obcan.justice.sk/pilot/api/ress-isu-service/v1` – obe domény idú vždy cez proxy | `lib/sources/diskv.ts`: pri každom preverení dopyt `GET …/v1/diskvalifikacia?<param>=<výraz>&page=1&size=50` – raz podľa IČO a raz podľa priezviska každej preverovanej osoby – súčasní štatutári, bývalí štatutári za 3 roky (`profile.formerStatutory`), spoločníci – fyzické osoby; právnické osoby sa vynechávajú (`lib/names.ts`) (nič sa nesťahuje celé ani neukladá; pamätá sa len názov parametra vyhľadávania – zistí sa nezmyselným výrazom, ktorý musí vrátiť `numFound = 0`); vrátené záznamy sa porovnajú s IČO a menom + priezviskom (bez titulov a diakritiky). Overené na API 6. 10. 2026: parameter `query` (fulltext, ignoruje diakritiku), zoznam `diskvalifikaciaList`, záznam `{ registreGuid, meno, datumRozhodnutia, sud, adresa, suradnice }` – bez IČO a dátumu narodenia, preto pri zhode mena porovnať adresu s OR; pri viac ako 50 výsledkoch pre priezvisko ďalšie strany (najviac 4). IČO = kritické −25; zhoda mena = možná zhoda (−25, `cap` S výhradou, `ask` overiť totožnosť); bez zhody pri úplnom registri = ok | −25 | access, diskv |
| `cre` | CRE – exekúcie – **ZAPARKOVANÉ** (od v2.11.17 nie je v preverení; definícia `CRE_PARKED` v `manual.ts`): výpis je spoplatnený (1,60 €) a vyžaduje registráciu + certifikát; exekúcie overuje `exek`. Možný platený doplnok pre klienta (výpis CRE na vyžiadanie) | – | – | – | – |
| `exek` | Exekúcie – poverenia na vykonanie exekúcie (MS SR, Infosud `obcan.justice.sk/pilot/poverenia`) | `lib/sources/exek.ts`: 1. naučená adresa API (Redis `exek:api`, šablóna s `{ico}` zachytená z dopytov aplikácie pri behu prehliadača) – priamy dopyt cez proxy; 2. inak prehliadač na serveri `exekFlow` (`/api/browser/flow`, zdroj `exek`): prepínač „podľa IČO, resp. názvu povinného“, pole IČO, „Hľadať poverenie“, vyhodnotí JSON odpoveď aplikácie (`judgeExekJson`: numFound + záznamy s IČO) alebo tabuľku / hlásenie na stránke a adresu dopytu si zapamätá. Zoznam obsahuje LEN poverenia OS Banská Bystrica vydané od 1. 4. 2017 a len z prebiehajúcich konaní – „bez záznamu“ nesie túto výhradu vždy (skončené a staršie exekúcie dáva len CRE) | `data.rows, updateDate, coverageSince` | poverenie s IČO −25 upozornenie; bez záznamu = ok + informácia o rozsahu | offline |
| `courts` | Súdne konania – pojednávania a súdne rozhodnutia (MS SR, Infosud `obcan.justice.sk`) | `lib/sources/courts.ts`: REST `obcan.justice.sk/pilot/api/ress-isu-service/v1/{zdroj}?query={obchodné meno}&page=1&size=50` – názvy zdrojov overené 26. 12. 2026 z JS aplikácie Infosud: pojednávania `obcianPojednavania` (zoznam `obcianPojednavaniaList`), rozhodnutia `rozhodnutie`; hľadá sa obchodným menom bez právnej formy (`courtQueryName`) a úspešný sa zapamätá v Redise `courts:res`; obe súbežne, 12 s na dopyt, cez proxy (doména `obcan.justice.sk` je v predvolených doménach proxy). Zhoda = záznam obsahuje IČO alebo obchodné meno (`companyKey` bez právnej formy). Polia záznamu sa čítajú podľa názvu (`datum…`, `sud`, `spisovaZnacka`, `predmet`, `forma/druh`, `ecli` – `describeCourtItem`) | `data.hearings[]`, `data.decisions[]` (`date, court, fileNo, subject, kind, ecli, text`); vytýčené pojednávania (dátum ≥ dnes) s otázkou na partnera | **bez bodov** – stav `info` (účasť v konaní nie je sama osebe negatívna, subjekt môže byť navrhovateľom); bez záznamu = `ok`; zlyhanie = `manual` s dôvodom | courts |
| `dovera` | Dôvera – dlžníci | stránka Dôvery zakazuje automatizáciu (a chráni ju overením „nie som robot“) → **licencovaný agregátor FirmAPI.sk** (`lib/sources/firmapi.ts`: `GET https://firmapi.sk/v1/company/ico/{ico}?scope=debtor_status`, hlavička `X-API-Key`; kľúč z Administrácie → Prístupy alebo `FIRMAPI_KEY`); záznam so `source: dovera` = dlžník (`debt_amount`, `listed_since`), inak bez záznamu; v protokole poskytovateľ a `meta.enriched_at`. Bez kľúča / pri chybe FirmAPI (401 kľúč, 402 kredity, 403 plán, 429 limit) ostáva manuálne s dôvodom | `data.rows, via: firmapi` | −25 kritické | offline |

### Zadania pre AI (`lib/ai/specs.ts`)

Každé zadanie má `domains` (povolené domény a domény dôkazu), `urls` (vstupné stránky), `task`, `dataPoints`, pri registroch bez API
`browser: true`, `browserHint` a `jev` (popis registra a čo je negatívny záznam po anglicky). Zadania existujú pre:
`rpo`, `ruz`, `fs-debtors`, `fs-vat`, `fs-ids`, `fs-dppo`, `socpoist`, `insolvency`, `rpvs`, `vszp`, `union`, `ov`, `diskv`, `uvo`, `exek`;
`cre` a `dovera` sú vypnuté s vysvetlením.

---

## 7. Dátové štruktúry

```mermaid
classDiagram
  class ScanReport {
    scanId, ico, scannedAt, appVersion
    profile: CompanyProfile
    checks: CheckResult[]
    verdict: Verdict
    keyFacts: KeyFact[]
    asOf?, notFound?, scannedBy?, orgName?
  }
  class CheckResult {
    id, category, name, source, sourceUrl, verifyUrl?
    status: ok|warning|critical|info|manual|error|pending
    summary, findings: Finding[], data?
    checkedAt, durationMs, automated
    ai?: AiMeta
    manual?: answer + note
    search?: SearchLog[]
  }
  class SearchLog {
    dataset, total?, asOf?
    queries: by, value, url?, returned, matched, note?
    rule: pravidlo zhody
    sample?: nezhodné záznamy
  }
  class Finding {
    severity: critical|warning|info|positive
    text
    penalty
    ask?: otázka na partnera
    cap?: caution – strop verdiktu
  }
  class AiMeta {
    provider: anthropic|openai|typesafe
    model, at, mode: browser|web
    evidence: url + quote
    rawResult, rejected?, steps?, trace?, note?
  }
  class Verdict {
    level: recommended|caution|not_recommended
    label, score, reasons[], preliminary, pendingManual
  }
  ScanReport --> CheckResult
  ScanReport --> Verdict
  CheckResult --> Finding
  CheckResult --> AiMeta
  CheckResult --> SearchLog
```

**Záznam vyhľadávania** (`CheckResult.search`, `lib/searchlog.ts`, zobrazenie `app/components/SearchLogView.tsx`) – každá kontrola
uvádza, čo a kde hľadala, koľko záznamov zdroj vrátil, koľko sa zhodovalo a podľa akého pravidla; aj pri chybe (prečo výsledok nie je).
„Bez záznamu“ bez počtu prehľadaných záznamov sa neakceptuje – zle nastavený zdroj (0 vrátených pri každom dopyte, starý stav registra)
musí byť vidieť na prvý pohľad. Riadok „Prehľadané: …“ je na obrazovke (rozbalenie ukáže dopyty s odkazmi na zopakovanie) a v uloženom JSON protokolu; v tlačenom PDF sa od v2.11.34 neuvádza (`.search-log` skryté pri tlači). Tlačidlo „Overiť v zdroji“
(`app/components/VerifyLink.tsx`) otvorí register a skopíruje do schránky výraz na vloženie (IČO / celé meno pri FS / priezvisko pri
diskvalifikáciách) s pokynom, do ktorého poľa – stránky s formulárom POST sa z odkazu predvyplniť nedajú.

**Odpoveď modelu (Claude / OpenAI)** – vždy JSON medzi `<json>` a `</json>`:

```json
{
  "result": "clean | found | unknown",
  "summary": "1–2 vety",
  "findings": [{ "severity": "critical | warning | info | positive", "text": "…" }],
  "evidence": [{ "url": "https://oficiálna-doména/…", "quote": "citát zo stránky" }],
  "data": { "podľa spec.dataPoints, napr. amount, notices[], persons[]" }
}
```

**Jev** – `POST https://api.typesafe.ai/v1/systemone`, model `jev-latest`, otázka typu `choice`:

```json
{
  "state": { "register": "…", "searched_company_id": "IČO", "page_title": "…", "result_tables": [], "page_text": "…" },
  "questions": { "result": { "type": "choice", "instructions": { "question": "…", "focus": "…" },
    "criteria": { "clean": { "what": "…", "not_for": "…" }, "found": { "what": "…" }, "unknown": { "what": "…" } } } }
}
```

Odpoveď: `answers.result.choice`, `confidence`, `probabilities`. Prijíma sa len `clean` s istotou ≥ prah (predvolene 85 %).

**Záznam chýb zdrojov** (`lib/errlog.ts`, Redis `errlog`, posledných 300; Administrácia → Chyby zdrojov, `/api/admin/errlog`): každé
zlyhanie kontroly (`runCheck`, limit preverenia, registre bez API) a výsledok opakovania zo stránky (`retry-ok` / `retry-fail`) –
zdroj, IČO (z `icoStore`, AsyncLocalStorage v `lib/check.ts`), správa, trvanie, príznak studeného štartu inštancie. Chyba, ktorá sa
„sama opraví“, tak ostane dohľadateľná so skutočnou príčinou.

**Záznam behu** (`lib/ailog.ts`, Redis `ailog`, posledných 200): `kind (ai|flow), source, ico, provider, model, mode, result, status,
rejected, error, ms, steps, decidedBy, jev, evidence[], actions[] (action, ok, target {kind, name, label}, value), pages[] (url, title,
elements, tables, text), events[]`.

---

### Dotazník klienta vopred (AML)

**Od v2.42.2 vypnutý** (`INTAKE_ENABLED = false` v `lib/aml/intake-flag.ts`): API `/api/aml/intake*` a `/api/dotaznik/*` vracajú 404 s vysvetlením,
karta v `/app/aml` sa nezobrazuje a `?intake=` sa ignoruje. Dôvod: overenie totožnosti a zodpovednosť za starostlivosť sa na klienta preniesť
nedajú (§ 8, § 10 ods. 1, § 13 ods. 3 zákona č. 297/2008 Z. z.) – povinná osoba vypĺňa AML overenie s údajmi, ktoré sama získala a overila.
Už pripojené dotazníky sa v záznamoch zobrazujú ďalej. Pôvodné správanie:

`lib/aml/intake.ts`, verejná stránka `/dotaznik/{token}` (API `/api/dotaznik/{token}`, bez prihlásenia, 30 odoslaní / IP / hod.), v aplikácii karta
na `/app/aml` (`/api/aml/intake`). Klient vyplní identifikáciu (PO: IČO; FO: meno, dátum narodenia, doklad), kto koná, KUV, účel, hotovosť,
pôvod prostriedkov, PEP a konanie vo vlastnom mene a potvrdí (čas, IP, prehliadač, SHA-256). „Začať preverenie“ (`/app/aml?intake=…`)
spustí AML preverenie s predvyplnenými odpoveďami; pri uložení záznamu (`intakeToken`) sa dotazník pripojí (`aml:intake-of:{org}:{id}`) a zobrazí
v zázname. Odtlačok záznamu sa nemení. S nastaveným e-mailom sa odkaz pošle klientovi.

### Česká firma (preverenie partnera)

Ak IČO nie je v RPO SR, `scan()` skúsi ARES (`czScan` v `lib/scan.ts`, `lib/sources/cz.ts`): `cz-ares` (základné údaje `ekonomicke-subjekty`
+ obchodný rejstřík `ekonomicke-subjekty-vr`), `cz-vat` (MF ČR – `getStatusNespolehlivyPlatceRozsireny`, nespoľahlivý platiteľ = kritické,
zverejnené účty), `cz-isir` (ISIR – `getIsirWsCuzkData` podľa IČO; prebiehajúce konanie = kritické, skončené = upozornenie), spoločné
`sanctions`, `pep`, `news` a `cz-links` (Sbírka listin, CEE, RŽP – len odkazy, bez vplyvu). Výsledok má `country: "CZ"`. Diagnostika:
„Česká firma“. Tvar odpovedí MF ČR a ISIR je podľa ich dokumentácie – naostro ešte neoverený (sandbox ich nevidí).

### Lehoty uchovávania (automatické mazanie)

`lib/retention.ts`, denný cron `/api/cron/retention`. AML záznam (celá reťaz verzií cez `previousId`) sa vymaže 5 rokov od skončenia
obchodného vzťahu (`aml:ended`), kým vzťah trvá, nemaže sa; zapečatený protokol 5 rokov od poslednej pečate; nepoužitý dotazník klienta po
roku; audit starší ako 5 rokov. 30 dní vopred je položka v aplikácii (AML → „Lehoty uchovávania“, `/api/retention`), kde ju firma môže
ponechať s dôvodom (`org:{id}:retention:hold`). Prílohy sa mažú aj z Vercel Blob. Každé mazanie je v audite firmy (bez osobných údajov).

### Jednorazové overenia (účty bez balíka)

`lib/credits.ts`, `lib/oneoff.ts`, `/api/credits` (POST len správca platformy = predĺženie platnosti `extendCredit` na žiadosť zákazníka, 1 – 90 dní od neskoršieho z dátumov koniec platnosti / dnes, aj prepadnuté nevyužité; zapíše sa do auditu), `/api/admin/orders` (POST = sprístupniť), panel `OneOffPanel` (Prehľad, nad preverením a AML; správca vidí tlačidlo Predĺžiť aj pri prepadnutých).
Objednávka jednorazového overenia (vyžaduje IČO objednávateľa) → po zaplatení správca platformy klikne „Zaplatené – sprístupniť“ (neskôr
webhook platobnej brány volá tú istú `fulfillOneOff`). Jeden účet = jedna firma (IČO) a e-mail: nový e-mail → nová firma `oneOff: true`
so správcom a jednorazovým kódom (7 dní); ten istý e-mail → overenie sa pripíše; iný e-mail tej istej firmy → ďalší používateľ;
e-mail inej firmy → chyba, rieši sa ručne. Overenie (`org:{id}:credits`) platí 30 dní, druh `partner` / `aml` / `complete`; prvé spustenie
kontroly (`/api/check`, `/api/aml/screen`) ho priradí k subjektu (IČO, osoba = meno + dátum narodenia), opakované k tomu istému je zadarmo,
nenájdené IČO ho vráti; bez voľného overenia API vráti 402. Koncepty: jeden na každé platné overenie daného druhu. Strážca a hromadné
preverenie nie sú dostupné; po nastavení balíka sa `oneOff` zruší a dáta zostanú. Od 3 nákupov za 30 dní panel ponúkne balík.

### Strážca (opakovaná kontrola partnerov)

`lib/watch.ts`, stránka `/app/strazca`, prepínač v Databáze preverení, API `/api/watch`, denný cron `/api/cron/watch` (najviac 150
partnerov za beh). Denne: `fs-debtors`, `socpoist`, `sanctions`; raz za 30 dní aj `rpo`, `fs-vat`, `insolvency` (cez `runOne`). Zmena
oproti poslednej snímke = udalosť (`org:{id}:watch:events`) a záznam v audite; chyba zdroja sa ignoruje. Po dennom behu súhrn zmien
e-mailom (`mailWatchDigest`). Raz za 30 dní (prvý 30 dní po pridaní prvého partnera) **mesačný prehľad aj bez zmien** (`monthlyReport` →
`mailWatchMonthly`, text `watchMonthlyText`): počet sledovaných, zmeny za obdobie, partneri s aktuálnym rizikovým záznamom; čas posledného
odoslania v `org:{id}:watch:report` (posunie sa len po úspešnom odoslaní). Správca firmy ho vypne na stránke Strážca (`PUT /api/watch`
{ monthly }, `org.notify.watchMonthly`). Všetky e-maily klientom sú servisné (VOP Čl. 5, bez reklamy); novinky len so súhlasom.

### Týždenný prehľad prevádzkovateľa

`lib/weekly.ts`, cron `/api/cron/weekly` v pondelok 06:10 UTC (`?dry=1` len vráti JSON), e-mail na `ADMIN_EMAILS`: objednávky za 7 dní
podľa druhu a nevybavené, začaté objednávky (`POST /api/order/start` pri prvom vyplnení formulára, 5 / IP / hod.) a podiel dokončených,
náhľady podľa IČO (`/api/nahlad`), spustené preverenia a AML overenia (z `countUsage`), nové firmy a odbery noviniek (audit platformy),
firmy nad 80 % limitu balíka a výsledok rannej kontroly zdrojov. Počítadlá bez osobných údajov `metrics:{názov}:{deň}` (`lib/metrics.ts`,
120 dní).

### Ranná kontrola zdrojov

`lib/health.ts`, cron `/api/cron/health` 05:00 UTC (06:00 v zime v Bratislave), v Administrácii panel „Ranná kontrola zdrojov“
(`/api/health`, GET posledný výsledok a história, POST spustiť hneď). Celé preverenie testovacieho IČO `HEALTH_ICO` (predvolene 35757442,
`fresh`) – každý automatický zdroj dostane stav `ok`, `backup` (výsledok zo zálohy, `CheckResult.backup`), `manual` alebo `error`; k tomu vek
denných kópií (sankcie ≤ 36 h, PEP ≤ 72 h, exporty FS – DPH, dôvody zrušenia, dlžníci, index – ≤ 36 h, Obchodný vestník ≤ 72 h). Výsledok v
`health:last`, história 30 dní v `health:log`. Pri akomkoľvek probléme e-mail na `HEALTH_EMAIL` (inak `ADMIN_EMAILS`); `HEALTH_MAIL_ALWAYS=1`
pošle e-mail aj keď je všetko v poriadku. Pri výpadku registra môže kontrola minúť 1 kredit FirmAPI (záloha).

### Export údajov firmy a fyzické osoby v AML

- **Export** (`lib/exportorg.ts`, `/api/account/export`, tlačidlo v Môj účet – správca firmy a správca platformy): ZIP s JSON – preverené
  firmy, zapečatené protokoly s pečaťou (`getSealedDoc`), záznamy AML (`getRecord`), program a školenia, dotazníky, Strážca, protokol
  činností, `CITAJ-MA.txt`. Prílohy (Blob) sa neprikladajú. Audit `export`. VOP čl. 7 bod 3.
- **Fyzická osoba v AML** (`lib/aml/purpose.ts`): `/api/aml/screen` pri `type: "FO"` vyžaduje `purpose` (nový / existujúci klient,
  príležitostný obchod, KUV alebo štatutár klienta, osoba konajúca za klienta) a `confirmFo: true`, inak 400; dôvod je v `input.purpose`
  záznamu a v audite. Dotazník klienta → `new`, aktualizácia → pôvodný alebo `existing`. Jednorazová objednávka fyzickej osoby
  (`subject: "osoba"`) vyžaduje IČO objednávateľa, dôvod a potvrdenie (`lib/orders.ts`). VOP čl. 5.
- **Námietky preverených** – stránka `/oprava-udajov` (odpoveď do 30 dní, VOP čl. 6), podpora `/podpora` (e-mail, pracovné dni 8–17).

### Prihlásenie, roly a 2FA

- **Účty** zakladá správca platformy (firma + prvý používateľ = *správca firmy*) a ďalej správca firmy v časti Môj účet → Tím (`/api/team`), vždy v rámci počtu miest balíka. Pozvánka = jednorazový kód (7 dní); s nastaveným e-mailom ho dostane používateľ e-mailom (`lib/auth/invites.ts`), inak ho správca odovzdá sám.
- **Roly vo firme** (`orgRole`): `spravca` (spravuje kolegov a roly, preveruje), `preverovatel` (preveruje, vedie AML záznamy), `citatel` (len prehľad – spúšťanie preverení, AML zápisy, prílohy, pečať, kontakty a AI overenie vrátia 403). Oprávnenie sa kontroluje na serveri: `requireUser({ can: "check" | "team" })` v `lib/auth/guard.ts`. Účet bez roly (pred v2.25.0) = preverovateľ. Interné hlásenia NOO môže podať každý používateľ.
- **Zabudnuté heslo** (`/api/auth/forgot`): kód 60 min v poli `reset` – súčasné heslo platí, kým sa kód nepoužije; odpoveď nezávisí od existencie účtu; 3 žiadosti / e-mail / hod.
- **2FA (voliteľné)**: TOTP (aplikácia v telefóne), tajomstvo šifrované AES-256-GCM kľúčom zo `SESSION_SECRET` (pri zmene `SESSION_SECRET` treba 2FA zapnúť znova), 8 záložných kódov (SHA-256). Po hesle (aj po nastavení hesla kódom) server pri zapnutom 2FA nevydá reláciu, ale 5-minútový lístok (`signTicket`) pre `/api/auth/2fa`; ten istý kód nejde použiť dvakrát. Vypnúť ho môže používateľ (heslo + kód), správca firmy kolegovi alebo správca platformy (stratený telefón).

## 8. Testovanie a diagnostika

```mermaid
flowchart LR
  subgraph T["npm test – offline, v CI aj lokálne"]
    T1["mock.ts – falošné API registrov"] --> T2["offline / scoring / retro / deal"]
    T3["lokálne HTTP servery = kópie stránok<br/>VšZP, Union, OV, ASP.NET formulár"] --> T4["public / ovflow / agent"]
    T5["simulované API Claude, OpenAI, Jev"] --> T4
    T6["lokálna proxy"] --> T7["access"]
  end
  subgraph P["Produkcia – správca"]
    D1["Diagnostika zdrojov<br/>surové odpovede, Spustiť všetky"] --> D3["JSON → vývoj"]
    D2["Záznam AI overení<br/>Súhrn na zdieľanie"] --> D3
  end
  D3 --> FIX["úprava pravidiel / skriptu<br/>+ test s kópiou stránky"]
  FIX --> T
```

| Test | Čo overuje |
|---|---|
| `offline.test.ts` | celé preverenie nad mockom, kľúčové fakty, pomalé RPO nezdrží ostatné zdroje, pamäť výsledkov |
| `scoring.test.ts` | výpočet skóre, stropy, manuálne výsledky, `scoreIfResolved` (skóre po vyriešení zistenia) |
| `retro.test.ts` | spätné preverenie k dátumu |
| `public.test.ts` | rozpoznávanie VšZP, Union, ÚVO, OV (tabuľky, hlásenia) |
| `ovflow.test.ts` | OV v prehliadači: len IČO (bez prepínača dátumov / AutoPostBack), 100 na stranu, nález na 2. strane, hranica 3 rokov podľa dátumov v riadkoch, staré oznámenie |
| `pep.test.ts` | vlastný zoznam PEP: dopyty SPARQL (SK aj obce/kraje, susedné krajiny, hranica 13 mesiacov), spracovanie výsledkov (osoba so všetkými funkciami), obnova (chyba SK ponechá predchádzajúci zoznam), vyhľadávanie, kontrola `pep` (zhoda 0 b., len osoby) |
| `amlrecord.test.ts` | samostatné AML preverenie klienta – verejné overenie záznamu (`verifyAmlPublic`: kód, bez výsledkov a rizika, odhalenie zmeny obsahu), online vyhlásenie klienta (`lib/aml/declaration.ts`: odkaz, povinné polia, potvrdenie raz, rozdiely oproti dotazníku, oddelenie firiem), prílohy (`files.ts`: typy, veľkosť do 25 MB, nahrávanie po častiach `uploadChunk` – poradie, kontrola, spojenie, zmazanie dočasných častí, cesta, cudzia firma, overenie odtlačku pri uložení, dodatočné prílohy), doklady do spisu (`requiredDocs`, `missingDocs`), aktualizácia (verzie), ukončenie vzťahu, súhlas štatutára, § 11, § 15, platnosť dokladu; rodné číslo (`lib/aml/rc.ts`: tvar, kontrolný súčet, odvodenie dátumu narodenia; bez rodného čísla alebo označenia „nepridelené“ je záznam nedokončený), podnikateľ – IČO a miesto podnikania; negatívne správy v médiách (`lib/aml/media.ts`: celé meno, kategórie, 10 rokov, bez duplicít), vlastnícka štruktúra a návrh KUV z vkladov, (`lib/aml/record.ts`, `lib/aml/risk.ts`, `/app/aml`): hodnotenie rizika (zákaz pri zhode so sankciami, neposúdená zhoda = nedokončené, PEP/vysokoriziková krajina/neoverený KUV = vysoké, hotovosť/na diaľku = stredné, termín ďalšieho preverenia 1 / 3 / 5 rokov), preverenie FO s dátumom narodenia a PO z registra, posúdenie zhôd, záznam s odtlačkom SHA-256 (zmena obsahu sa prejaví), oddelenie firiem, spoločný protokol – pripojenie pečate partnera (firma, IČO, neporušenosť, súčasť odtlačku) |
| `suggest.test.ts` | návrhy firiem pri písaní (`lib/suggest.ts`, `/api/suggest`): IČO cez RPO `search?identifier`, názov najprv podľa začiatku z indexu `fsx:names` (export DPH, od 2 znakov), pri menej ako 3 návrhoch cez `search?fullName` (RPO hľadá celé slová – rozpísané posledné slovo sa hľadá bez neho a filtruje podľa začiatku slova), poradie (existujúce, začiatok mena, kratšie), pamäť 6 h |
| `sanctions.test.ts` | vlastné sankčné zoznamy: parsery EÚ (XML), OSN (XML), OFAC (CSV SDN + ALT), UK (CSV podľa hlavičky), denný index v Redise (zlyhaný zoznam ponechá predchádzajúcu verziu), vyhľadávanie s prepisom, kontrola `sanctions` (subjekt → kritické, osoba len podľa mena → manuálne) |
| `aml.test.ts` | AML: porovnanie mien (diakritika, tituly, právna forma, prepis z cyriliky, dátum narodenia), odpoveď a klient dilisense (hlavička, parametre, kvóta), zoznam mien zo subjektu a KUV, vyhodnotenie zhôd (sankcia subjektu → kritické, menovec → manuálne, PEP → 0 b., chyba poskytovateľa) |
| `backup.test.ts` | záloha posledného úspešného výsledku registra (`lib/backup.ts`): čo sa ukladá, vek, doplnenie profilu, výnimky (sankcie, PEP, AML), vypnutie; platená záloha FirmAPI (`firmapiFallback.ts`): jedno volanie na preverenie, mapovanie dlžníkov / indexu / DPH / RPO, 403 → len stav dlžníka, mesačný strop, vypnutie; v `offline.test.ts` výpadok FS a RÚZ → výsledok zo zálohy, spätné preverenie bez zálohy |
| `program.test.ts` | predvyplnenie povinnej osoby z registra (`lib/aml/firm.ts`: IČO firmy, inak jediná zhoda celého mena; `/api/aml/program?register=1`), potvrdenie pred tlačou (`confirmPrint`, kľúč `aml:pvcack:{org}`), program vlastnej činnosti (`lib/aml/program.ts`: určená osoba s e-mailom, oddelenie firiem), odborná príprava (povinné polia, stav ročného školenia), interné hlásenia NOO (vidí len oznamovateľ a určená osoba / zástupca, rozhoduje len určená osoba, odôvodnenie) |
| `policy.test.ts` | smernica o preverovaní partnerov (`lib/policy-text.ts` znenie, `lib/policy.ts` údaje `policy:{org}` a potvrdenia `policy:ack:{org}`, stránka `/app/smernica`, `/api/policy`): znenie podľa právnej formy, nárok (`hasPolicy` – Pro, Premium, na mieru, inak doplnok `addons.policy` 49 € jednorazovo), povinné „kto rozhoduje“, potvrdenie pred stiahnutím, spôsob konania z orsr.sk, objednávka |
| `courts.test.ts` | súdne konania: popis záznamu, zhoda podľa obchodného mena/IČO, skúšanie názvu zdroja a jeho zapamätanie, zlyhanie → manuálne; spôsob konania z ORSR (`actingText`); prechod API RPO na `rpoapi.minv.sk` k 1. 1. 2027 (`rpoHost.ts`: poradie adries, záloha pri chybe spojenia) |
| `ares.test.ts` | ARES: parser odpovede VR (platné obchodné meno, bez vymazaných a zaniknutých členov, podiel v percentách aj zlomkom), česká matka vo vlastníckej štruktúre (nepriami spoločníci, návrh KUV), nenájdený subjekt (404) |
| `fsexports.test.ts` | exporty FS (ZIP+XML): parser riadkov bez schémy, denný index platiteľov DPH, história zrušení (okno dní), záloha DPH `vatFromIndex` pri výpadku API (len index nie starší ako 3 dni, vždy „Overiť manuálne“) |
| `browserpool.test.ts` | prehliadače v jednej inštancii: limit súbežnosti, čakanie, uvoľnenie slotu |
| `loadtest.test.ts` | záťažová skúška: percentily, štatistika zdrojov, rozpoznanie obmedzovania (403/429/časový limit) |
| `diskv.test.ts` | Register diskvalifikácií cez API: tvar odpovede, zistenie parametra vyhľadávania, dopyt podľa IČO a priezvisk (bez sťahovania registra), mená s titulmi, bývalí štatutári a spoločníci, verdikty |
| `diskvcapture.test.ts` | Register diskvalifikácií: záznam dopytov XHR/fetch aplikácie React, hľadanie podľa IČO a priezviska |
| `agent.test.ts` | prehliadač, snímky, úvod servera (aj ASP.NET), agent pre Claude aj OpenAI, kontrola tvrdení, Jev, záložný model, živý priebeh |
| `orsr.test.ts` | záloha identifikácie z orsr.sk (windows‑1250, pomalé RPO), ďalšie právne skutočnosti – konanie o zrušení (krížová kontrola aj záloha) |
| `access.test.ts` | proxy pre server aj prehliadač, prístup k OV |
| `convicted.test.ts` | odsúdené právnické osoby: dátum zoznamu, zhoda IČO, postihy, spätné preverenie, stará kópia, čítanie CSV, denné sťahovanie (neúplný súbor neprepíše dobrý); ÚVO mimo počtu a skóre, web má 21 zdrojov |
| `ailog.test.ts` | záznam behov a súhrn (recept, posledný neúspech) |
| `ai.test.ts` | nastavenia AI, poskytovatelia, rýchlosť, šifrovanie kľúčov |
| `loadtest` | Administrácia → Záťažová skúška: vlny súbežných preverení cez `/api/check?loadtest=1` (len správca; naostro, bez zápisu do zoznamu firiem a auditu; `start` vracia inštanciu, studený štart a región), samozastavenie pri odmietaní registrami |
| `cz.test.ts` | preverenie českej firmy (`lib/sources/cz.ts`): ARES (základné údaje + obchodný rejstřík), spoľahlivosť platiteľa DPH a zverejnené účty (MF ČR, SOAP), insolvenčný register (ISIR, SOAP; WS2 = bez záznamu), zaniknutý subjekt, odkazy bez vplyvu na skóre |
| `retention.test.ts` | lehoty uchovávania (`lib/retention.ts`): AML 5 rokov od skončenia vzťahu pre všetky verzie klienta (prílohy, vyhlásenia, dotazník, verejné overenie, zoznam), protokoly 5 rokov od zapečatenia, upozornenie 30 dní vopred, ponechanie s dôvodom, audit starší ako 5 rokov, nepoužité dotazníky po roku |
| `watch.test.ts` | Strážca (`lib/watch.ts`): východisková snímka, denné zdroje (dlžníci FS a SP, sankcie) a mesačné (RPO, DPH, konkurzy), zmeny (dlh, konateľ, spoločník, zánik, právne skutočnosti), výpadok zdroja nie je zmena, denný beh s limitom, mesačný prehľad (až po 30 dňoch, aj bez zmien, text so zmenami a bez nich); nárok na Strážcu a spätné preverenie podľa balíka (Balík Plus: Strážca do 50 partnerov, `hasRetro`, `watchLimitOf`, limity 75 preverení) |
| `drafts.test.ts` | Koncepty (`lib/drafts.ts`): uloženie a prepis, oddelenie firiem, zoznam podľa druhu, limit veľkosti 900 kB, dočistenie konceptov bez úpravy 30 dní, zmazanie |
| `plans.test.ts` | Balíky a využitie (`lib/plans.ts`, `lib/usage.ts`): fakturačné obdobie od dňa aktivácie (kratší mesiac, prvé obdobie), limity s doplnkom AML a na mieru, počítanie preverení a AML, nad limit, neznámy balík, IČO zo súboru pre hromadné preverenie |
| `weekly.test.ts` | Týždenný prehľad prevádzkovateľa (`lib/weekly.ts`) a denné počítadlá (`lib/metrics.ts`): súčet za 7 dní, objednávky podľa druhu, začaté vs. odoslané, náhľady, preverenia z `countUsage`, firmy nad 80 % limitu, text e-mailu |
| `advisor.test.ts` | Odporúčanie balíka na stránke Cenník (`lib/advisor.ts`): jednorazovo pri 1 – 2 overeniach, AML 5/20, Štart 10/25/50, Plus (51 – 75 preverení alebo 3 používatelia), Pro (Excel, 4 – 5 používateľov, nad 75), Premium, AML k balíku, porovnanie s jednorazovou cenou |
| `credits.test.ts` | Jednorazové overenia (`lib/credits.ts`, `lib/oneoff.ts`): platnosť 30 dní, priradenie k subjektu (opakované spustenie zadarmo, IČO nenájdené = vrátenie), komplexné overenie k jednému subjektu, koncepty, ponuka balíka od 3 nákupov, predĺženie správcom (aj prepadnuté, nie celé spustené); sprístupnenie po zaplatení – nový účet s kódom, ďalší nákup do toho istého účtu, kolega z tej istej firmy, e-mail inej firmy sa nespojí |
| `obliged.test.ts` | test „Som povinná osoba?“ podľa IČO (`lib/obliged.ts`, verejné `/api/povinna-osoba`, 10 dopytov / IP / hod.): predmety podnikania z RPO → písmená § 5 ods. 1 zákona č. 297/2008 Z. z., bežné činnosti bez nálezu, upozornenie na hotovosť (§ 5 ods. 3) |
| `intake.test.ts` | dotazník klienta vopred (`lib/aml/intake.ts`): odkaz 14 dní, verejný pohľad bez internej poznámky a e-mailu, povinné polia (PO/FO, KUV, hotovosť, PEP, vlastné meno, potvrdenie, dátumy), jednorazové odoslanie s odtlačkom, expirácia, oddelenie firiem, pripojenie k AML záznamu len raz, predvyplnenie preverenia (`intakeToScreen`) |
| `twofactor.test.ts` | dvojstupňové overenie (`lib/auth/totp.ts`: TOTP podľa RFC 6238/4226 – testovacie vektory, ±1 krok, zákaz opakovania kódu, šifrovanie tajomstva, záložné kódy ako odtlačok), lístok druhého kroku (nezameniteľný s reláciou), roly vo firme (prvý používateľ = správca firmy, vždy aspoň jeden správca, oprávnenia `check` / `team`), zabudnuté heslo (súčasné heslo platí do použitia kódu, 60 min, raz, limit žiadostí), e-maily cez Resend (bez nastavenia sa neposiela, hlavička, telo, odkaz) |
| `auth`, `orgs`, `companies`, `orders`, `seal`, `deal` | prihlásenie, firmy, databáza preverení, objednávky, pečať protokolu (archív firmy, uložený obsah, prepočet odtlačku, doplnenie z auditu), indikátory obchodu |
| `docs.test.ts` | tento dokument pokrýva všetky zdroje, zadania AI a premenné prostredia |

Sandbox vývoja nevidí slovenské registre (allowlist) – **skutočné odpovede prinášajú diagnostika a záznam AI overení z produkcie**;
z nich sa robia lokálne kópie stránok do testov.

---

## 9. Od AI overenia k automatizácii

Takto vznikol skript pre Union a Obchodný vestník a takto sa má postupovať pri každom ďalšom registri:

```mermaid
flowchart LR
  A["Register len manuálne"] --> B["Overiť cez AI na 2–3 firmách<br/>aspoň 1 s nálezom"]
  B --> C["Záznam AI overení<br/>Súhrn na zdieľanie"]
  C --> D["recept: open → fill name=… → click …<br/>+ stránka s výsledkom"]
  D --> E["skript v flows.ts + judge*<br/>+ test s kópiou stránky"]
  E --> F["automaticky pri každom preverení<br/>(Jev len orientačne)"]
  F --> C
```

Kontrolný zoznam nového skriptu: pole nájdené podľa `name`/popisu (`fieldKey`), hlásenie o prázdnom výsledku, hlavička tabuľky
s IČO, stránkovanie, dátumový rozsah, neaktívne polia a prepínače, „neviem“ pri neúplnom čítaní.

---

## 10. Konfigurácia

| Premenná | Kde sa nastavuje | Účel |
|---|---|---|
| `SESSION_SECRET` | Vercel | relácie, šifrovanie kľúčov a hesiel v Redise |
| `ADMIN_EMAILS`, `ADMIN_SETUP_CODE` | Vercel | správcovia platformy (nikdy cez objednávku) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Vercel (verejná, pri builde) | číslo WhatsApp spoločnosti v medzinárodnom tvare (napr. 421900123456) – plávajúce tlačidlo vpravo dole na webe (`ContactFab`); bez neho sa zobrazí len tlačidlo e-mailu |
| `GOOGLE_SITE_VERIFICATION` | Vercel | kód z Google Search Console (spôsob overenia „Značka HTML“) – vloží sa ako `<meta name="google-site-verification">` do hlavičky všetkých stránok; bez neho sa nevkladá nič |
| `RESEND_API_KEY`, `MAIL_FROM`, `RESEND_BASE_URL`, `APP_URL` | Vercel (voliteľné) | e-maily cez Resend (`lib/mail.ts`): pozvánky s kódom, nový kód od správcu, zabudnuté heslo. `MAIL_FROM` napr. `Obozretne <noreply@obozretne.sk>` (doména overená v Resende – SPF/DKIM). Bez nich sa kódy zobrazia správcovi ako doteraz a „Zabudli ste heslo?“ odkáže na správcu. `APP_URL` = verejná adresa pre odkazy v e-mailoch (inak podľa požiadavky), `RESEND_BASE_URL` len testy |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` (alebo Upstash ekvivalent), `ALLOW_MEMORY_STORE` | Vercel | databáza; pamäťová len lokálne |
| `APP_MODE` | Vercel | predvolená verzia rozhrania (`firma` = Štandard, `advokat` = Rozšírené) |
| `FS_API_KEY` | Vercel | OpenData Finančnej správy |
| `FIRMAPI_KEY`, `FIRMAPI_BASE_URL` | voliteľné | kľúč FirmAPI.sk (inak z Administrácie → Prístupy, šifrovaný v Redise) a iná adresa API (testy) |
| `CRON_SECRET` | Vercel | ochrana cron úloh |
| `HEALTH_ICO` | Vercel (voliteľné) | IČO testovacej firmy pre rannú kontrolu zdrojov (predvolene 35757442) |
| `HEALTH_EMAIL` | Vercel (voliteľné) | kam poslať výsledok rannej kontroly pri probléme (čiarkou oddelené; predvolene `ADMIN_EMAILS`) |
| `HEALTH_MAIL_ALWAYS` | Vercel (voliteľné) | `1` = e-mail z rannej kontroly každý deň, aj keď všetko funguje |
| `ORDER_WEBHOOK_URL` | Vercel | upozornenie na objednávku |
| `PDF_ORIGIN` | Vercel (voliteľné) | adresa, ktorú otvorí serverový prehliadač pri tvorbe PDF protokolu (`/api/protocol/pdf`); predvolene pôvod požiadavky |
| `MAIL_REPLY_TO` | Vercel (voliteľné) | adresa pre odpovede na e-maily z aplikácie (napr. `podpora@obozretne.sk`), keď `MAIL_FROM` je noreply |
| `ORDER_NOTIFY_EMAIL` | Vercel (voliteľné) | kam poslať e-mail o novej objednávke (čiarkou oddelené, inak `ADMIN_EMAILS`); zákazník dostane potvrdenie objednávky – oboje len s nastaveným Resendom |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_WORKSPACE_ID`, `ANTHROPIC_BETA`, `ANTHROPIC_BASE_URL` | Vercel | Claude (workspace pre kľúč organizácie; base URL pre testy) |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL` | Vercel | OpenAI |
| `AI_PROVIDER`, `AI_MODEL`, `AI_SPEED`, `AI_AUTO_FALLBACK`, `AI_NO_API_SOURCES`, `AI_ALLOW_ADMIN_KEY` | Vercel / Administrácia | východiskové voľby AI; administrácia má prednosť |
| `TYPESAFE_API_KEY`, `TYPESAFE_MODEL`, `TYPESAFE_BASE_URL` | Vercel / Administrácia | Jev |
| `BROWSER_DISABLED`, `BROWSER_WS_ENDPOINT`, `CHROMIUM_PATH`, `BROWSER_MAX_PER_INSTANCE` | Vercel / lokálne | prehliadač: vypnúť, vzdialený (CDP), lokálny; najviac N prehliadačov naraz v jednej inštancii (predvolene 4 – jedno preverenie má 3 behy: OV, Union, exekúcie; ďalšie čakajú) |
| `REGISTRY_PROXY_URL`, `REGISTRY_PROXY_DOMAINS` | Vercel / Administrácia | proxy pre blokované registre |

**Web – odber noviniek, poradca, odvetvia, poradňa** – `lib/newsletter.ts` (`news:subs`, súhlas, 5 / IP / hod., potvrdzujúci e-mail s odkazom
na odhlásenie s HMAC `/odhlasenie-noviniek`), `/api/newsletter`, formulár v päte, na teste povinnej osoby a v poradni, Administrácia → Odber
noviniek s exportom CSV (`/api/admin/newsletter?format=csv`), audit `newsletter`. Poradca balíka `lib/advisor.ts` (Cenník, `#poradca`),
rozcestník „Čo potrebujete?“ na úvode, stránky `/pre/[odvetvie]` (`industries.ts`) a poradňa `/poradna/[slug]` (`articles.ts`, JSON-LD Article),
všetko v mape stránok. Zálohy posledného výsledku: ÚVO, diskvalifikácie, RPVS a exekúcie 30 dní.

**Nočná kópia RPVS** – `lib/sources/rpvscopy.ts`, cron `/api/cron/rpvs`: celý zoznam `PartneriVerejnehoSektora` (`$expand=Partner`, po 1000, `@odata.nextLink` alebo `$skip`) → `rpvsx:ico` (IČO → id partnera | vložka | platnosť), `rpvsx:meta`; pri chybe ostáva posledný stav. `checkRpvs` pri chybe API použije kópiu (do 45 dní, „Posledný záznam z …“). Diagnostika `rpvs-copy`, `rpvs-copy-build`; ranná kontrola sleduje vek kópie.

**VšZP v prehliadači** – formulár hľadania je na vszp.sk zašifrovaný v JavaScripte (WebJET `wjFrmJSTag`), priamy dopyt ho nevidí.
`vszpFlow` (`lib/browser/flows.ts`, `/api/browser/flow` so `source: "vszp"`) otvorí stránku v prehliadači na serveri cez slovenskú proxy
(blokuje štýly a cudzie domény), vyplní `nazov` = IČO, `typ` = 1 (zamestnávatelia a SZČO), odošle a vyhodnotí `judgeFor("vszp")`.
Preverenie: 1 priamy pokus, potom prehliadač (nie pri vypršaní ani keď web vráti vlastnú chybu „nastala chyba pri vykonávaní komponenty“ – pokus dostane `error` „mimo prevádzky“, ide záloha a prestávka 12 h); diagnostika VšZP vracia `browserFlow` s HTML výsledku.

**VšZP a platená proxy** – zoznam sa zverejňuje k 20. dňu: výsledok overený po poslednom zverejnení sa použije znova (`vszpm:{ičo}`, 40 dní, `lastPublication`); mimo diagnostiky len 2 pokusy; odpoveď bez rozpoznaného výsledku → prestávka `cb:vszp` 12 h (vypršanie 6 h). Diagnostika ukazuje `mainHtml` (obsah stránky bez skriptov) a `frames`.

**Prestávka API Finančnej správy** – `fsJson` v `lib/sources/fs.ts`: keď API OpenData zhodí spojenie (ECONNRESET, `UND_ERR_SOCKET`) aj po opakovaní, kľúč `cb:fsapi` na 1 h – kontroly FS idú rovno na dennú kópiu exportu alebo zálohu (12/2026 API zhadzuje spojenie zo serverov aj cez slovenskú proxy).

**Poznámka k rozsahu zdroja** – `CheckResult.note`: čo zdroj nepokrýva (exekúcie: len poverenia od 1. 4. 2017; RPVS: zápis len nad limity). V súhrne kontroly je len výsledok a číslo, text poznámky je malým pod protokolom („Poznámky k rozsahu zdrojov“). Súhrny registrov bez API sú bez technickej odpovede registra (tá je v „Ako sme hľadali“).

**Slovenská proxy (domáce adresy)** – len v Administrácii → Prístupy (`settings:access.proxySk`, šifrovane): druhá proxy s vlastnými doménami (predvolene `vszp.sk`), ktorá má prednosť pred hlavnou (`proxyForHost` v `lib/access.ts`, používa ju `fetchWithTimeout` aj prehliadač). Uloženie zruší prestávku VšZP `cb:vszp`. Test `/api/admin/access/test?sk=1` skúša zoznam dlžníkov VšZP.

| `OV_EXPORT_URL`, `OV_USER`, `OV_PASSWORD` | Vercel / Administrácia | export Obchodného vestníka |
| `AML_EU_BACKUP` | Vercel | `0` vypne zálohu za nedostupný zoznam EÚ cez dilisense (predvolene zapnutá, ak je `DILISENSE_API_KEY`) |
| `AML_AUTO`, `AML_CACHE_HOURS`, `AML_MONTHLY_LIMIT` | Vercel | AML: `1` = v každom preverení (inak na požiadanie); pamäť výsledkov podľa mena v hodinách (predvolene 24); mesačný strop spoplatnených volaní (predvolene 90) |
| `DILISENSE_API_KEY` | Vercel | AML poskytovateľ dilisense (sankcie, PEP, kriminálne zoznamy) – bez kľúča sa kontrola `aml` nespúšťa |
| `CHECK_CACHE_MIN` | Vercel | pamäť výsledkov (predvolene vypnutá) |
| `FRANKFURT_STORE_ID`, `AML_BLOB_STORE_ID` | Vercel (Storage → Blob, store vo Frankfurte pripojený s predponou `FRANKFURT`) | úložisko príloh AML vo `fra1` – má prednosť pred `BLOB_STORE_ID` (pôvodný store `e-m-blob` vo Washingtone); `AML_BLOB_STORE_ID` = ručne zadané ID storu |
| `BLOB_STORE_ID`, `BLOB_READ_WRITE_TOKEN` | Vercel (Storage → Blob, nastaví sa pripojením úložiska) | súkromné úložisko príloh AML (`lib/aml/files.ts`); prihlásenie cez Vercel OIDC (`BLOB_STORE_ID`), statický token len mimo Vercelu |
| `RPO_BASE_URL` | voliteľné | pevná adresa API RPO (bez zálohy); od 26. 12. 2026 najprv `rpoapi.minv.sk/rpo/v1` (stará `api.statistics.sk/rpo/v1` vracala údaje zo 7/2026), stará len ako záloha (zmena podľa rpo.minv.sk/rpo-api-doc.html), pri chybe spojenia / 404 sa skúsi druhá (`lib/sources/rpoHost.ts`) |
| `CZ_VAT_URL`, `CZ_ISIR_URL` | testy / voliteľné | adresy SOAP rozhraní MF ČR (registr plátců DPH – `rozhraniCRPDPH`) a ISIR (`IsirWsCuzkService`) pre preverenie českej firmy (`lib/sources/cz.ts`) |
| `ARES_BASE_URL` | voliteľné | adresa REST rozhrania ARES (predvolene `https://ares.gov.cz/ekonomicke-subjekty-v-be/rest`; testy ju prepíšu) |
| `FIRMAPI_FALLBACK`, `FIRMAPI_FALLBACK_MAX_MONTH` | Vercel (voliteľné) | tretia úroveň zálohy cez FirmAPI: `FIRMAPI_FALLBACK=0` vypne, strop záložných volaní za mesiac (predvolene 300) |
| `BACKUP_DISABLED`, `BACKUP_MAX_HOURS` | Vercel (voliteľné) | záloha posledného úspešného výsledku registra: `BACKUP_DISABLED=1` vypne, `BACKUP_MAX_HOURS` = najvyšší vek použiteľnej zálohy (predvolene 168 h, daňové priznanie a závierky 720 h) |
| `FS_DPPO_API_MS` | Vercel (voliteľné) | po koľkých ms bez odpovede API Finančnej správy rozhodne kontrola dane z príjmov podľa Registra účtovných závierok (predvolene 12000) |
| `FS_VAT_API_MS` | Vercel (voliteľné) | po koľkých ms bez odpovede API Finančnej správy prejde kontrola DPH na zálohu – denný index zoznamu platiteľov (predvolene 14000) |
| `FS_COPY_MAX_DAYS` | Vercel (voliteľné) | koľko dní sa denná kópia exportov FS (DPH, dôvody zrušenia, dlžníci, index) používa pri výpadku API, s dátumom posledného záznamu (predvolene 45); nočná obnova pri chybe jedného exportu ponechá jeho posledný úspešný stav a ostatné obnoví |
| `FS_EXPORT_DEBTORS` | Vercel (voliteľné) | adresa ZIP exportu zoznamu daňových dlžníkov pre nočnú kópiu (predvolene `https://report.financnasprava.sk/ds_dsdd.zip`); chyba je v diagnostike `fs-exports` ako `debtError` |
| `FS_EXPORT_IDS` | Vercel (voliteľné) | adresa ZIP exportu indexu daňovej spoľahlivosti pre nočnú kópiu (predvolene `https://report.financnasprava.sk/ds_ids.zip`); chyba ako `idsError` |
| `DISKV_API_URL` | testy | iná adresa API registra diskvalifikácií (len testy) |
| `MANUAL_DEADLINE_MS` | testy | limit pre registre bez API (predvolene 55 000 ms) |
| `SELF_ORIGIN`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL`, `VERCEL_REGION`, `AWS_LAMBDA_FUNCTION_NAME`, `NODE_ENV` | automaticky / lokálne | interné volania (/api/edgefetch, /api/browser/flow), detekcia prostredia, región v záťažovej skúške |

Plánované úlohy (vercel.json → `schedules`, Vercel Schedules; predtým legacy `crons`, hlavička `Authorization: Bearer CRON_SECRET` rovnaká): `/api/cron/retention` 03:30 (mazanie po lehotách), `/api/cron/convicted` 04:10, `/api/cron/socpoist` 04:20, `/api/cron/ov` 04:40, `/api/cron/fs-exports` 05:10, `/api/cron/sanctions` 05:30, `/api/cron/pep` 05:50, 07:20 a 09:40, `/api/cron/watch` 06:20 (Strážca), `/api/cron/health` 05:00 (ranná kontrola zdrojov), `/api/cron/rpvs` 04:00 (nočná kópia RPVS) (UTC).

### Externé služby (účty mimo kódu)

| Služba | Na čo | Kde je nastavená | Stav |
|---|---|---|---|
| Vercel (projekt `e-m`, región `fra1` vo `vercel.json`) | beh aplikácie | `vercel.json`, Vercel → Settings | funkcie bežia v AWS Frankfurt; zmena regiónu blokáciu justice.gov.sk nerieši (403 overené 6. 10. 2026 aj z `fra1`, priamo aj cez Edge) |
| Upstash Redis | databáza | Vercel → Storage (`upstash-kv-gray-lantern`) | primárny región Dublin, Írsko (EÚ) |
| **Webshare** – [zoznam proxy](https://dashboard.webshare.io/14492237/proxy/list?authenticationMethod=%22username_password%22&connectionMethod=%22direct%22&proxyControl=%220%22&removeType=%22refresh_all%22) | proxy pre registre, ktoré blokujú dátové centrá (Register diskvalifikácií na justice.gov.sk) | Administrácia → Prístupy (tvar `http://meno:heslo@IP:port`, prihlásenie meno/heslo, pripojenie „direct“) | **funguje** – proxy Poľsko (Varšava), 6. 10. 2026 „Otestovať proxy“: Register diskvalifikácií HTTP 200 za 1,1 s (výstupná IP sa nezobrazila). Ak by register v budúcnosti vrátil 403 aj cez Webshare, treba rezidenčnú proxy alebo VPS u slovenského hostingu (tinyproxy). Pri výmene proxy vo Webshare (refresh) treba novú adresu uložiť v Prístupoch. |
| dilisense (dilisense GmbH, Švajčiarsko) | AML: sankcie, PEP, kriminálne zoznamy (100 volaní mesačne zadarmo, potom 0,10 €) | Vercel env `DILISENSE_API_KEY` | účet zakladá prevádzkovateľ; na protokoly pre zákazníkov treba dohodu o ďalšom predaji |
| Anthropic / OpenAI / TypeSafe (Jev) | AI overenie | Vercel env alebo Administrácia → AI | – |

Prihlasovacie údaje sa do repozitára ani dokumentov nezapisujú – sú len v Administrácii (šifrované v Redise) alebo vo Vercel env.

---

## 11. Ako tento dokument udržiavať

Pri každej zmene, ktorá mení **odkiaľ berieme dáta, kto rozhoduje alebo čo sa nastavuje**, sa v tom istom commite upraví tento súbor:

- nový / zmenený zdroj → tabuľka v kapitole 6 (spôsob, polia, hodnotenie, test) a prípadne diagram 3;
- nové zadanie AI, zmena Jev alebo modelov → kapitoly 4, 5 a 7;
- nový skript v prehliadači → kapitoly 3, 6 a 9;
- nová premenná prostredia alebo nastavenie v administrácii → kapitola 10;
- nový test → tabuľka v kapitole 8;
- riadok „Stav k verzii“ hore = `APP_VERSION` v `lib/scan.ts`.

`test/docs.test.ts` zlyhá, ak tu chýba zdroj z `META` / `MANUAL`, zadanie z `AI_SPECS` alebo premenná prostredia použitá v kóde,
alebo ak verzia v hlavičke nesedí s `APP_VERSION`. Pravidlo je aj v `CLAUDE.md`, aby ho dodržiavali aj AI asistenti pri vývoji.
