/** Obsah verejného webu na jednom mieste – zdieľajú ho úvodná strana, podstránky a objednávka. */

export const REGISTERS: { name: string; src: string }[] = [
  { name: "Obchodný register a Register právnických osôb – štatutári, spoločníci, zmeny, predmet podnikania", src: "Štatistický úrad SR, Ministerstvo spravodlivosti SR" },
  { name: "Zoznam daňových dlžníkov", src: "Finančná správa SR" },
  { name: "Registrácia pre DPH a zoznam platiteľov s dôvodmi na zrušenie registrácie", src: "Finančná správa SR, EÚ VIES" },
  { name: "Index daňovej spoľahlivosti", src: "Finančná správa SR" },
  { name: "Podanie daňového priznania k dani z príjmov", src: "Finančná správa SR" },
  { name: "Register účtovných závierok – tržby, zisk, vlastné imanie, záväzky", src: "Ministerstvo financií SR" },
  { name: "Dlžníci Sociálnej poisťovne", src: "Sociálna poisťovňa" },
  { name: "Dlžníci Všeobecnej zdravotnej poisťovne", src: "VšZP" },
  { name: "Dlžníci zdravotnej poisťovne Dôvera", src: "Dôvera" },
  { name: "Dlžníci zdravotnej poisťovne Union", src: "Union" },
  { name: "Konkurz, reštrukturalizácia, likvidácia", src: "Register úpadcov REPLIK" },
  { name: "Obchodný vestník – právne skutočnosti a oznámenia", src: "Ministerstvo spravodlivosti SR" },
  { name: "Exekúcie – poverenia na vykonanie exekúcie", src: "Ministerstvo spravodlivosti SR" },
  { name: "Súdne konania – pojednávania a rozhodnutia", src: "Ministerstvo spravodlivosti SR" },
  { name: "Register diskvalifikácií štatutárov", src: "Ministerstvo spravodlivosti SR" },
  { name: "Register partnerov verejného sektora a koneční užívatelia výhod", src: "Ministerstvo spravodlivosti SR" },
  { name: "Zákaz účasti vo verejnom obstarávaní", src: "Úrad pre verejné obstarávanie" },
  { name: "Sankčné zoznamy EÚ, OSN, USA (OFAC) a Spojeného kráľovstva", src: "denne obnovovaný vlastný index oficiálnych zoznamov" },
  { name: "Politicky exponované osoby", src: "denne obnovovaný zoznam (Wikidata, CC0)" },
  { name: "Sankcie a PEP pri osobách vo firme – štatutári, spoločníci, koneční užívatelia", src: "sankčné zoznamy a zoznam PEP" },
  { name: "Médiá a internet – správy o spoločnosti a jej štatutároch", src: "slovenské a zahraničné spravodajské weby" },
];

/** Počet zdrojov pri jednom preverení – rovnaký ako počítadlo „x / 21 zdrojov“ v aplikácii. */
export const SOURCE_COUNT = REGISTERS.length;

export interface Feature {
  name: string;
  note?: string;
  ext: boolean;
  std: boolean;
  /** Zobraziť aj v skrátenej tabuľke na úvodnej strane */
  key?: boolean;
}

export const FEATURES: Feature[] = [
  { name: "Všetkých 21 registrov a zdrojov", note: "obchodný register, Finančná správa (dlžníci, DPH, index spoľahlivosti, daň z príjmov), Sociálna a zdravotné poisťovne, závierky, konkurzy, Obchodný vestník, exekúcie, súdne konania, diskvalifikácie, RPVS, sankcie, PEP, médiá", ext: true, std: true, key: true },
  { name: "Výsledok, skóre a 9 kľúčových otázok k partnerovi", note: "vrátane chýbajúcich závierok za 2+ období ako dôvodu na zrušenie súdom", ext: true, std: true },
  { name: "Indikátory rizika", note: "podľa Bulletinu SKDP 03/2024: predmet obchodu vs. predmet podnikania, overenie IBAN v zozname účtov Finančnej správy, posúdenie indikátorov povereným zamestnancom", ext: true, std: true, key: true },
  { name: "Dvojstranový PDF protokol s pečaťou", note: "čas preverenia, meno povereného zamestnanca, odtlačok SHA-256 a verejná overovacia stránka s kódom z protokolu", ext: true, std: true, key: true },
  { name: "Databáza preverených spoločností s pripomienkou po 180 dňoch", note: "zdieľaná v rámci firmy, opakované preverenie jedným klikom", ext: true, std: true, key: true },
  { name: "Karta kontaktu", note: "s kým u partnera komunikujete, kto od vás, overenie oprávnenia konať", ext: true, std: true },
  { name: "Neobmedzený počet preverení", ext: true, std: true },
  { name: "Exekúcie, zdravotné poisťovne, Obchodný vestník, diskvalifikácie a verejné obstarávanie v skóre", note: "overené automaticky spolu s ostatnými registrami; keď register neodpovedá, aplikácia ponúkne manuálne overenie s odkazom", ext: true, std: true },
  { name: "Spätné preverenie existujúcej spolupráce k rozhodnému dátumu", note: "čo bolo z registrov zistiteľné pri začiatku spolupráce; protokol je vždy vyhotovený k dnešku", ext: true, std: false, key: true },
  { name: "Úvodné školenie poverených zamestnancov", ext: true, std: false },
  { name: "Komunikácia s advokátom obratom pri rizikovom náleze", note: "prednostný kontakt na advokátske kancelárie poskytujúce odbornú záštitu; právne služby nie sú v cene a účtujú sa osobitne", ext: true, std: false, key: true },
];

export const CASES: { title: string; text: string }[] = [
  { title: "Kittel a Recolta Recycling (C‑439/04, C‑440/04)", text: "Odpočet DPH možno odoprieť, ak platiteľ vedel alebo mal vedieť, že sa plnením zúčastňuje na podvode; kto prijme opatrenia, ktoré od neho možno rozumne požadovať, je chránený." },
  { title: "Mahagében a Dávid (C‑80/11, C‑142/11)", text: "Dôkazné bremeno o vedomosti nesie správca dane; od podnikateľa nemožno žiadať kontrolu namiesto úradu, pri indíciách nezrovnalostí sa však očakáva, že sa o partnerovi informuje." },
  { title: "PPUH Stehcemp (C‑277/14)", text: "Formálne nedostatky dodávateľa (neaktívna registrácia, chýbajúce sídlo) samy osebe odpočet nevylučujú – rozhoduje, čo odberateľ vedel a mohol zistiť." },
  { title: "Vikingo (C‑610/19), Ferimet (C‑281/20)", text: "Správca dane musí preukázať účasť na podvode objektívnymi skutočnosťami; nezrovnalosti v reťazci sú indíciou, nie automatickým dôvodom na odopretie odpočtu." },
  { title: "Aquila Part Prod Com (C‑512/21)", text: "Náležitú starostlivosť nemožno preniesť na tretiu osobu; platiteľ má vedieť preukázať vlastné overenie partnera." },
  { title: "§ 69 ods. 13 a § 69b zákona č. 222/2004 Z. z. o DPH", text: "Ručenie odberateľa za daň nezaplatenú dodávateľom, ak „vedel alebo vedieť mal a mohol“ – predpokladá sa pri neprimeranej cene (písm. a)), personálnom prepojení (písm. b)) a platbe na účet, ktorý nie je v zozname Finančnej správy (písm. c))." },
  { title: "Kemwater ProChemie (C‑154/20)", text: "Dodávateľom môže byť aj iná zdaniteľná osoba než tá na faktúre, musí však byť zistená natoľko, aby bolo zrejmé, že ide o zdaniteľnú osobu – inak odpočet nevzniká." },
  { title: "NSS SR 1Sfk/78/2023 (rozsudok z 22. 5. 2025)", text: "Daňový subjekt má predložiť doklady, ktoré zadovažuje a uchováva primerane obozretný podnikateľ – s ohľadom na okolnosti obchodu, osobu dodávateľa, históriu vzťahu a prax v odvetví. Osobitne sa skúma totožnosť a oprávnenie osoby, ktorá za dodávateľa obchod uzavrela a realizovala. Tento test obozretnosti (dôkazné bremeno) nie je totožný s testom Kittel; § 265 a § 135a Obchodného zákonníka slúžia len ako výkladová pomôcka." },
  { title: "NSS SR 1Sfk/5/2023 (rozhodnutie z 30. 1. 2025)", text: "Pri nedbanlivostnej účasti na podvode sa skúmajú dva aspekty: či podnikateľ pred obchodom vykonal úkony, ktoré možno očakávať od priemerného zodpovedného podnikateľa (a čo z nich vtedy vyplývalo), a čo vedel o okolnostiach obchodu, ktoré mohli vyvolať podozrenie. Do úvahy sa berú aj preukázané opatrenia a garancie, ktoré prijal (nadväzuje na 3Sfk/131/2022, body 58 – 59)." },
  { title: "NSS SR 4Sfk/4/2023 (rozsudok z 27. 3. 2024)", text: "Preverenie partnera vo verejných registroch je len jednou zo zložiek obozretnosti, nie jedinou: podozrenie môžu vyvolať aj mimoriadne neobvyklé obchodné podmienky a okolnosti obchodu – preto aplikácia vedie aj indikátory rizika obchodu." },
  { title: "NS SR 5Sžf/97/2009", text: "Štatutárny orgán má vedieť, s akými subjektmi spoločnosť spolupracuje; pri živnostníkovi alebo malej firme, ktorá obchod uzaviera sama, sa očakáva, že vie označiť osobu, s ktorou rokovala, a preukázať jej oprávnenie konať za dodávateľa (u veľkých spoločností podľa okolností)." },
  { title: "NS SR 6Sžfk/52/2020, NSS SR 10Sžfk/26/2021", text: "Slovenské súdy uplatňujú kritériá Súdneho dvora: očakáva sa obozretnosť primeraná okolnostiam obchodu a schopnosť preukázať ju dokumentáciou z času pred obchodom." },
];

export const STEPS: { title: string; text: string }[] = [
  { title: "Zadáte IČO", text: "Dodávateľa, odberateľa alebo iného partnera. Stačí IČO – názov, DIČ a IČ DPH si aplikácia doplní z registrov. Ak IČO v registri neexistuje, preverenie sa zastaví a aplikácia poradí, čo skontrolovať." },
  { title: "Registre odpovedajú priebežne", text: "Výsledky sa zobrazujú, ako jednotlivé registre odpovedajú. Celé preverenie trvá zvyčajne 10 – 30 sekúnd; zdroj, ktorý neodpovie, sa dá zopakovať jedným klikom." },
  { title: "Dostanete prehľadný výsledok", text: "Bez rizikových zistení · S výhradou · Rizikové zistenia, so skóre a odpoveďami na kľúčové otázky: podaná závierka, likvidácia, nedoplatky, spoľahlivý platiteľ DPH, zmeny vlastníkov. Doplníte predmet obchodu a IBAN partnera a posúdite indikátory rizika podľa SKDP." },
  { title: "Uložíte protokol", text: "Dvojstranový PDF protokol s časom preverenia, menom zamestnanca a odkazmi na zdroje, zapečatený odtlačkom, ktorý si ktokoľvek overí na verejnej stránke s kódom z protokolu. Spoločnosť sa uloží do databázy preverení s pripomienkou po 180 dňoch." },
];

export const AUDIENCES: { title: string; text: string; more: string }[] = [
  { title: "Nový dodávateľ", text: "Pred prvou objednávkou alebo zmluvou. Protokol založíte k zmluve ako doklad náležitej starostlivosti.", more: "Najčastejšia situácia pri daňovej kontrole: dodávateľ neodviedol DPH a správca dane sa pýta, čo ste o ňom vedeli. Protokol z času pred obchodom ukáže, že ste si overili registráciu pre DPH, zoznam dlžníkov, konkurzy aj účet, na ktorý ste platili." },
  { title: "Odberateľ na faktúru", text: "Pred dodaním tovaru alebo služby s odloženou splatnosťou – nedoplatky, konkurz a záporné imanie uvidíte vopred.", more: "Pri odberateľovi nejde len o dane, ale o to, či vám zaplatí. Záporné vlastné imanie, strata dva roky po sebe, chýbajúce závierky alebo začaté konkurzné konanie sú signály, ktoré vidno skôr, než príde prvá neuhradená faktúra." },
  { title: "Pravidelná kontrola", text: "Databáza preverených spoločností pripomenie, komu sa blíži 180 dní od posledného overenia. Jedným klikom preveríte znova.", more: "Partner, ktorý bol v poriadku pred rokom, v poriadku byť nemusí. Databáza preverení je spoločná pre celú firmu – vidíte, kto a kedy partnera preveril, a po 180 dňoch dostanete pripomienku." },
  { title: "Daňová kontrola", text: "Predložíte protokoly s časom preverenia, menom zamestnanca a pečaťou, ktorú si kontrolór overí na verejnej stránke.", more: "Každý protokol má odtlačok a overovaciu stránku, kde si správca dane sám overí, kedy preverenie prebehlo a že obsah nebol zmenený. Pri partneroch, s ktorými spolupracujete dlhšie, než máte aplikáciu, vyhotovíte spätné preverenie k dátumu začiatku spolupráce – protokol pritom vždy uvádza skutočný dátum vyhotovenia." },
];

/** Porovnávacia tabuľka verzií; `compact` zobrazí len kľúčové riadky. */
export function CompareTable({ compact = false, moreHref }: { compact?: boolean; moreHref?: string }) {
  const rows = compact ? FEATURES.filter((f) => f.key) : FEATURES;
  return (
    <>
      <div className={`s-compare-wrap${compact ? " compact" : ""}`}>
        <table className="s-compare">
          <thead>
            <tr>
              <th className="feat"><span>Čo je súčasťou</span></th>
              <th className="plan hi">
                <span className="pn">Rozšírené</span>
                <span className="pd">pre väčšie obchody a regulované odvetvia</span>
                <a className="s-btn gold" href="/objednavka?plan=rozsirene">{compact ? "Objednať" : "Objednať Rozšírené"}</a>
              </th>
              <th className="plan">
                <span className="pn">Štandard</span>
                <span className="pd">pre bežný obchodný styk</span>
                <a className="s-btn ghost" href="/objednavka?plan=standard">{compact ? "Objednať" : "Objednať Štandard"}</a>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.name}>
                <td className="feat">{f.name}{!compact && f.note && <small>{f.note}</small>}</td>
                <td className="plan hi">{f.ext ? <span className="yes">✓</span> : <span className="no">–</span>}</td>
                <td className="plan">{f.std ? <span className="yes">✓</span> : <span className="no">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {compact && moreHref && (
        <p className="s-compare-more" style={{ marginTop: 14, fontSize: 15 }}>
          <a href={moreHref}>Úplné porovnanie verzií ({FEATURES.length} položiek) →</a>
        </p>
      )}
    </>
  );
}
