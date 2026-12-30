import type { Metadata } from "next";
import { PRODUCT, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { CASES } from "../components/site/content";
import { PageHero } from "../components/site/ui";

export const metadata: Metadata = {
  title: "Právny základ – prečo si podnikateľ musí overiť dodávateľa a odberateľa",
  description:
    "Judikatúra Súdneho dvora EÚ (Kittel, Mahagében a Dávid, Aquila), § 69 ods. 13 zákona o DPH a povinnosti povinných osôb podľa AML zákona č. 297/2008 Z. z.: čo sa od podnikateľa očakáva pri overení partnera a klienta.",
};

export default function LawPage() {
  return (
    <div className="n-site">
      <SiteHeader active="law" />
      <PageHero eyebrow="Právny základ" title="Prečo overovať partnera" accent="aj klienta."
        lead="Dva právne dôvody: ručenie za DPH pri obchode s partnerom a povinnosti povinných osôb podľa AML zákona. Zhrnutie pre podnikateľov, nie právne stanovisko – konkrétny prípad vždy posúdi advokát alebo daňový poradca." />
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap n-article-wrap">
          <nav className="n-toc" aria-label="Obsah">
            <span className="n-eyebrow">Obsah</span>
            <div style={{ marginTop: 12 }}>
              <a href="#odpocet">1. Právo na odpočet DPH a dobrá viera</a>
              <a href="#rucenie">2. Ručenie za daň a zoznamy FS</a>
              <a href="#sudy">3. Rozhodovacia prax slovenských súdov</a>
              <a href="#rozhodnutia">4. Kľúčové rozhodnutia v skratke</a>
              <a href="#prax">5. Čo z toho vyplýva pre prax</a>
              <span className="n-toc-sep">AML – povinné osoby</span>
              <a href="#aml">6. Povinnosti podľa AML zákona</a>
              <a href="#aml-prax">7. Ako to pokrýva aplikácia</a>
            </div>
          </nav>
          <article className="n-article">

            <h2 id="odpocet">1. Právo na odpočet DPH a dobrá viera podnikateľa</h2>
            <p>
              Odpočet DPH je základom neutrality dane a nemožno ho odoprieť len preto, že iný článok dodávateľského reťazca daň neodviedol.
              Súdny dvor EÚ však od rozhodnutia vo veciach <b>Kittel a Recolta Recycling (C‑439/04 a C‑440/04)</b> ustálene uvádza, že právo na odpočet
              stráca platiteľ, ktorý <b>vedel alebo mal vedieť</b>, že sa svojím nákupom zúčastňuje na plnení, ktoré je súčasťou podvodu na DPH.
            </p>
            <blockquote>
              Hospodárskym subjektom, ktoré prijmú všetky opatrenia, ktoré od nich možno rozumne požadovať, aby sa uistili, že ich plnenia nie sú súčasťou podvodu,
              musí byť umožnené spoľahnúť sa na zákonnosť týchto plnení.
              <small>Kittel, C‑439/04, bod 51; potvrdené v Mahagében a Dávid, C‑80/11 a C‑142/11, bod 53</small>
            </blockquote>
            <p>
              Vo veciach <b>Mahagében a Dávid (C‑80/11 a C‑142/11)</b> Súdny dvor dodal dve veci, ktoré sú pre podnikateľa kľúčové. Po prvé, dôkazné bremeno
              o tom, že platiteľ vedel alebo mal vedieť o podvode, nesie správca dane na základe objektívnych skutočností. Po druhé, od platiteľa nemožno
              všeobecne vyžadovať, aby vykonával kontrolu dodávateľa namiesto daňového úradu – <b>ak však existujú indície o nezrovnalostiach, obozretný
              podnikateľ sa o svojom partnerovi informuje</b>. Práve preto rozhoduje, čo bolo v čase obchodu z verejných zdrojov zistiteľné a či ste to zistili.
            </p>
            <p>
              Nadväzujúca judikatúra – <b>PPUH Stehcemp (C‑277/14)</b>, <b>Vikingo (C‑610/19)</b>, <b>Ferimet (C‑281/20)</b> – spresnila, že formálne nedostatky na strane
              dodávateľa (neaktívna registrácia, chýbajúce zamestnanci či prevádzka) samy osebe odpočet nevylučujú, ale sú presne tými indíciami, ktoré
              si obozretný odberateľ má všimnúť. Vo veci <b>Aquila Part Prod Com (C‑512/21)</b> Súdny dvor uviedol, že platiteľ nemôže zodpovednosť za náležitú
              starostlivosť presunúť na tretiu osobu a že správca dane môže skúmať, aké opatrenia platiteľ sám prijal.
            </p>

            <h2 id="rucenie">2. Slovenská úprava: ručenie za daň a zoznamy Finančnej správy</h2>
            <p>
              Zákon č. 222/2004 Z. z. o dani z pridanej hodnoty v <b>§ 69 ods. 13</b> ustanovuje, že platiteľ, ktorému je alebo má byť dodaný tovar alebo služba,
              <b> ručí za daň z predchádzajúceho stupňa</b>, ak dodávateľ daň nezaplatil a odberateľ v čase vzniku daňovej povinnosti <b>vedel alebo na základe
              dostatočných dôvodov vedieť mal alebo vedieť mohol</b>, že daň nebude zaplatená; postup pri uplatnení ručenia upravuje § 69b. Zákon uvádza, kedy sa
              to predpokladá: ak je protihodnota bez ekonomického opodstatnenia <b>neprimerane vysoká alebo nízka</b> (písm. a)), ak je dodávateľ s odberateľom
              <b>personálne prepojený</b> cez štatutárny orgán alebo spoločníkov (písm. b)), alebo ak odberateľ platí na <b>bankový účet, ktorý nie je zverejnený
              v zozname účtov oznámených Finančnej správe</b> (písm. c)). Dôležitým varovným signálom je aj <b>zoznam platiteľov DPH, u ktorých nastali dôvody
              na zrušenie registrácie</b>, ktorý zverejňuje Finančná správa SR. Odberateľ sa ručeniu môže vyhnúť osobitným spôsobom úhrady dane priamo
              správcovi dane (§ 69c).
            </p>
            <p>
              Inými slovami: slovenský zákon priamo spája ručenie odberateľa s informáciami, ktoré sú verejne dostupné. Kto si zoznamy Finančnej správy nepozrie,
              „vedieť mohol“ a ručí. Podobne sa na náležitú starostlivosť pozerá správca dane pri posudzovaní daňových výdavkov podľa zákona o dani z príjmov,
              kde sa skúma skutočné dodanie plnenia deklarovaným dodávateľom.
            </p>

            <h2 id="sudy">3. Rozhodovacia prax slovenských súdov</h2>
            <p>
              Najvyšší súd SR a od roku 2021 Najvyšší správny súd SR uplatňujú kritériá Súdneho dvora EÚ v desiatkach rozhodnutí (napríklad sp. zn. 6Sžfk/52/2020 či
              10Sžfk/26/2021). Súdy opakovane konštatujú, že od podnikateľa sa očakáva <b>primeraná miera obozretnosti zodpovedajúca okolnostiam obchodu</b> – čím
              väčší objem, neznámejší partner a neobvyklejšie podmienky, tým dôkladnejšie overenie. Zároveň platí, že obozretnosť treba vedieť <b>preukázať</b>:
              rozhoduje dokumentácia z času pred obchodom, nie dodatočné vysvetlenia pri kontrole.
            </p>
            <p>
              Najvyšší správny súd SR v rozsudku <b>sp. zn. 1Sfk/78/2023 z 22. 5. 2025</b> spresnil, že dôkazné bremeno daňového subjektu nie je absolútne:
              požadovať možno doklady, ktoré sa uchovávajú povinne, alebo ktoré by si zadovážil a uchoval <b>primerane obozretný podnikateľ</b> – s prihliadnutím
              na okolnosti obchodu, osobu dodávateľa, históriu vzťahu a obchodnú prax v odvetví. Osobitne sa skúma <b>totožnosť a oprávnenie osoby</b>, ktorá
              obchod za dodávateľa uzavrela a realizovala: medzi dodávateľom na faktúre a skutočným dodávateľom musí byť preukázaná zhoda (pozri aj
              Kemwater ProChemie, C‑154/20). Súd zároveň odlíšil túto obozretnosť od testu Kittel (či subjekt prijal všetky rozumné opatrenia proti účasti na
              podvode) a uviedol, že § 265 a § 135a Obchodného zákonníka môžu daňové orgány použiť len ako výkladovú pomôcku.
            </p>
            <p>
              V rozhodnutí <b>sp. zn. 1Sfk/5/2023 z 30. 1. 2025</b> (s odkazom na 3Sfk/131/2022, body 58 a 59) súd pomenoval dva aspekty, ktoré sú pri
              nedbanlivostnej účasti na podvode rozhodujúce: <b>úkony vykonané pred obchodom</b>, ktoré možno očakávať od priemerného zodpovedného
              podnikateľa, spolu s informáciami, ktoré z nich v tom čase vyplývali, a <b>vedomosť o okolnostiach obchodu</b>, ktoré mohli vyvolať podozrenie.
              Do úvahy treba vziať aj preukázané <b>opatrenia, protiopatrenia a garancie</b>, ktoré podnikateľ prijal, aby sa do podvodného reťazca nezapojil –
              preto je podstatný datovaný záznam o overení a o posúdení indikátorov rizika.
            </p>
            <p>
              Rozsudok <b>sp. zn. 4Sfk/4/2023 z 27. 3. 2024</b> pripomína, že preverenie partnera vo verejných registroch je <b>len jednou zo zložiek</b>
              primeranej obozretnosti, nie jedinou. Podozrenie nemusia vyvolať len záznamy v registroch, ale aj <b>mimoriadne neobvyklé obchodné podmienky
              či okolnosti obchodu</b>. Overenie v registroch preto treba vždy doplniť posúdením samotného obchodu.
            </p>

            <h2 id="rozhodnutia">4. Kľúčové rozhodnutia a ustanovenia v skratke</h2>
            <div style={{ borderBottom: "1px solid var(--b-line)", marginBottom: 18 }}>
              {CASES.map((c) => (
                <div key={c.title} style={{ padding: "16px 0", borderTop: "1px solid var(--b-line)", display: "flex", flexDirection: "column", gap: 6 }}>
                  <b style={{ fontSize: 17 }}>{c.title}</b><span style={{ fontSize: 15, lineHeight: 1.55, color: "var(--b-body)" }}>{c.text}</span>
                </div>
              ))}
            </div>

            <h2 id="prax">5. Čo z toho vyplýva pre prax</h2>
            <p>Náležitá starostlivosť má v praxi tri zložky, ktoré aplikácia {PRODUCT} pokrýva:</p>
            <ul>
              <li><b>Kto za partnera koná</b> – štatutári, spôsob konania a prokúra z obchodného registra; pri obchode si overte totožnosť osoby, ktorá rokuje a podpisuje, a jej oprávnenie (NSS SR 1Sfk/78/2023).</li>
              <li><b>Overenie v registroch pred obchodom</b> – obchodný register, registrácia pre DPH a zoznamy Finančnej správy (dlžníci, dôvody na zrušenie registrácie, index spoľahlivosti), Sociálna poisťovňa, konkurzy a likvidácie, účtovné závierky, register partnerov verejného sektora, médiá.</li>
              <li><b>Vyhodnotenie indícií</b> – záporné vlastné imanie, nepodaná závierka, čerstvá zmena konateľa či vlastníka, veľmi mladá spoločnosť, negatívne správy v médiách o spoločnosti alebo jej štatutároch.</li>
              <li><b>Posúdenie indikátorov rizika obchodu</b> podľa Bulletinu Slovenskej komory daňových poradcov 03/2024 – cena, platby v hotovosti, preprava, sprostredkovatelia, tlak na čas, zapojenie ďalších osôb; overenie účtu partnera v zozname bankových účtov Finančnej správy (§ 69 ods. 13 písm. c) ZDPH).</li>
              <li><b>Preukázateľný záznam</b> – protokol s časom preverenia, menom povereného zamestnanca, výsledkami a odkazmi na zdroje, zapečatený odtlačkom SHA-256 s verejnou overovacou stránkou; databáza preverení s pripomienkou po 180 dňoch. Pri existujúcej spolupráci spätné preverenie k dátumu jej začiatku – protokol vždy uvádza skutočný dátum vyhotovenia.</li>
            </ul>
            <p>
              Overenie vykonáva spoločnosť sama prostredníctvom poverených zamestnancov – tak, ako to judikatúra predpokladá: starostlivosť podnikateľa je jeho vlastná
              a nemožno ju delegovať. Rozsah overenia nastavili advokátske kancelárie poskytujúce projektu odbornú záštitu podľa toho, na čo sa pri kontrolách a v súdnych konaniach
              skutočne pýta.
            </p>
            <h2 id="aml">6. AML: povinnosti povinných osôb</h2>
            <p>
              Zákon č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti ukladá povinnosti <b>povinným osobám podľa § 5</b> – okrem bánk
              napríklad účtovníkom, daňovým poradcom, audítorom, realitným kanceláriám, advokátom a notárom pri vybraných činnostiach, ale aj každému
              podnikateľovi pri obchode v hotovosti od 10 000 €. Či sa vás to týka, zistíte v teste <a href="/som-povinna-osoba">Som povinná osoba?</a>
            </p>
            <ul>
              <li><b>Starostlivosť vo vzťahu ku klientovi (§ 10)</b> – identifikácia a overenie klienta, zistenie konečného užívateľa výhod, účel a povaha obchodného vzťahu, pôvod prostriedkov a priebežné sledovanie vzťahu; podľa rizika zjednodušená (§ 11) alebo zvýšená (§ 12), napríklad pri politicky exponovanej osobe alebo klientovi z vysokorizikovej krajiny.</li>
              <li><b>Medzinárodné sankcie</b> – overenie, či klient alebo jeho konečný užívateľ výhod nie je osobou, voči ktorej platia sankcie (zákon č. 289/2016 Z. z.).</li>
              <li><b>Neobvyklá obchodná operácia (§ 14 a § 17)</b> – posúdenie a hlásenie Finančnej spravodajskej jednotke bez zbytočného odkladu, elektronicky cez systém goAML; klientovi sa o hlásení nesmie povedať (§ 18).</li>
              <li><b>Uchovávanie (§ 19)</b> – údaje a doklady o klientovi a obchode päť rokov od skončenia obchodného vzťahu.</li>
              <li><b>Program vlastnej činnosti a odborná príprava zamestnancov (§ 20)</b> – písomný program s hodnotením rizík a určenou osobou, pravidelné školenie zamestnancov.</li>
              <li><b>Registrácia v goAML (§ 21 ods. 2)</b> – do 30 dní odo dňa, keď sa subjekt stal povinnou osobou.</li>
            </ul>
            <p>
              Za porušenie povinností môže Finančná spravodajská jednotka uložiť pokutu až do 200 000 € (§ 33). Od <b>10. 7. 2027</b> sa starostlivosť o klienta
              v celej EÚ bude riadiť priamo nariadením (EÚ) 2024/1624 (AMLR).
            </p>

            <h2 id="aml-prax">7. Ako to pokrýva aplikácia</h2>
            <ul>
              <li><b>AML overenie klienta</b> – identifikácia, koneční užívatelia výhod, sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby, negatívne správy a návrh úrovne rizika; dotazník, ktorý klient vyplní vopred.</li>
              <li><b>Záznam o vykonaní starostlivosti</b> zapečatený odtlačkom SHA-256 a uchovaný 5 rokov s automatickým vymazaním po lehote.</li>
              <li><b>Interné hlásenia</b> neobvyklých operácií určenej osobe a evidencia rozhodnutí o nahlásení FSJ.</li>
              <li><b>AML podklady</b> – program vlastnej činnosti podľa šablóny vyplnený údajmi firmy; <b>školenie AML</b> s právnikom ako odborná príprava zamestnancov.</li>
            </ul>
            <p>Za splnenie povinností zodpovedá povinná osoba – aplikácia je nástroj, ktorý ich pomáha splniť a zdokumentovať.</p>
            <div className="n-actions" style={{ marginTop: 28 }}>
              <a className="n-btn" href="/objednavka">Cenník a objednávka</a>
              <a className="n-btn ghost" href="/aml">AML overenie →</a>
              <a className="n-btn ghost" href="/co-overujeme">Preverenie partnera →</a>
            </div>
            <p style={{ fontSize: 13, color: "var(--b-muted)", marginTop: 28, lineHeight: 1.55 }}>
              Zdroje: rozsudky Súdneho dvora EÚ C‑439/04 a C‑440/04 (Kittel a Recolta Recycling), C‑80/11 a C‑142/11 (Mahagében a Dávid), C‑277/14 (PPUH Stehcemp),
              C‑610/19 (Vikingo), C‑281/20 (Ferimet), C‑512/21 (Aquila Part Prod Com); zákon č. 222/2004 Z. z. o DPH, § 49 – 51, § 69 ods. 13, § 69b a § 69c (znenie účinné od 1. 1. 2026); rozhodnutia NS SR / NSS SR
              sp. zn. 6Sžfk/52/2020 a 10Sžfk/26/2021; zákon č. 297/2008 Z. z. (§ 5, § 10 – 12, § 14, § 17 – 21, § 33), zákon č. 289/2016 Z. z., nariadenie (EÚ) 2024/1624; usmernenia Finančnej spravodajskej jednotky. Text je informatívny a zodpovedá stavu právnej úpravy k dátumu zverejnenia.
            </p>
          </article>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
