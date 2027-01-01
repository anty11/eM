"use client";

import { useEffect, useState } from "react";
import Header, { useMe } from "../../../../components/Header";
import { withOrg } from "../../../../components/org";
import { NOO_FORMS, type ProgramSettings } from "@/lib/aml/program";
import { PVC_CONFIRM_TEXT } from "@/lib/aml/pvc-confirm";
import { COMMON_RISKS, LEVEL_LABEL, SECTORS, programGaps, type RiskFactor, type SectorKey } from "@/lib/aml/sectors";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");
const blank = (v?: string, w = "______________________") => v || w;
const AREA: Record<RiskFactor["area"], string> = { klient: "Klient", služba: "Služba / produkt", krajina: "Krajina", kanál: "Distribučný kanál", obchod: "Obchod" };

/**
 * Program vlastnej činnosti na tlač (§ 20 zákona č. 297/2008 Z. z.) – text šablóny (návrh na posúdenie advokátom) s údajmi firmy
 * a s obsahom podľa odvetvia: typické neobvyklé obchodné operácie (§ 20 ods. 2 písm. a) a rizikové faktory (§ 20a) v prílohách.
 * Štruktúra článkov sleduje § 20 ods. 2 písm. a) až l).
 */
export default function PvcPrint() {
  const me = useMe();
  const [p, setP] = useState<ProgramSettings | null>(null);
  const [err, setErr] = useState("");
  // pred prvým vytlačením používateľ potvrdí, že ide o vzor na vlastné riziko (uloží sa kto a kedy)
  const [confirmed, setConfirmed] = useState(false);
  const [agree, setAgree] = useState(false);
  const [ackErr, setAckErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!me) return;
    fetch(withOrg("/api/aml/program")).then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); setP(j.program || {}); setConfirmed(Boolean(j.confirmed)); }).catch((e) => setErr(e.message));
  }, [me]);
  if (err || !p) return (<><Header me={me} active="aml" /><main className="wrap">{err ? <div className="err">{err}</div> : <p className="hint">Načítavam…</p>}</main></>);
  async function print() {
    if (confirmed) return window.print();
    setBusy(true); setAckErr("");
    try {
      const x = await fetch(withOrg("/api/aml/program"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm", agree }) });
      if (!x.ok) throw new Error((await x.json().catch(() => ({}))).error || `Chyba ${x.status}`);
      setConfirmed(true);
      setTimeout(() => window.print(), 200); // až po prekreslení – nepotvrdený program sa netlačí
    } catch (e) { setAckErr((e as Error).message); } finally { setBusy(false); }
  }
  const name = p.orgName || me?.orgName || "";
  const sectors = (p.sectors || []).filter((k): k is SectorKey => k in SECTORS);
  const sectorNoo = sectors.flatMap((k) => SECTORS[k].noo.map((t) => ({ t, s: SECTORS[k].label })));
  const customNoo = (p.customNoo || "").split("\n").filter(Boolean);
  const risks: (RiskFactor & { src: string })[] = [
    ...COMMON_RISKS.map((r) => ({ ...r, src: "všeobecný faktor (Príloha č. 2 zákona)" })),
    ...sectors.flatMap((k) => SECTORS[k].risks.map((r) => ({ ...r, src: SECTORS[k].label }))),
  ];
  const customRisks = (p.customRisks || "").split("\n").filter(Boolean);
  const gaps = programGaps(p);
  let a = 0;
  const art = (title: string) => <h2>Čl. {++a} {title}</h2>;

  return (
    <>
      <Header me={me} active="aml" />
      <main className={`wrap aml-doc pvc-doc${confirmed ? "" : " pvc-locked"}`}>
        <div className="no-print aml-doc-actions">
          <a href="/app/aml/program" className="btn ghost">← Program, školenia a hlásenia</a>
          <button className="btn" onClick={print} disabled={busy || (!confirmed && !agree)}>{busy ? "Ukladám potvrdenie…" : "Vytlačiť / PDF"}</button>
        </div>
        {!confirmed && (
          <div className="no-print pvc-confirm">
            <label className="check-row"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{PVC_CONFIRM_TEXT}</span></label>
            <small>Potvrdenie je potrebné pred vytlačením alebo uložením do PDF. Uložíme, kto a kedy ho dal.</small>
            {ackErr && <div className="err">{ackErr}</div>}
          </div>
        )}
        <p className="pvc-lock-note">Program sa vytlačí až po potvrdení na stránke (tlačidlo „Vytlačiť / PDF“).</p>
        {gaps.length > 0 && (
          <div className="no-print pvc-gaps">
            <b>Na doplnenie pred schválením:</b> {gaps.join(", ")}. Prázdne miesta sú v texte označené čiarou. <a href="/app/aml/program">Doplniť v nastaveniach programu →</a>
          </div>
        )}
        <header className="aml-doc-head">
          <div>
            <div className="eyebrow">Zákon č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti a o ochrane pred financovaním terorizmu</div>
            <h1>Program vlastnej činnosti</h1>
            <p>zameranej proti legalizácii príjmov z trestnej činnosti a financovaniu terorizmu (§ 20 zákona)</p>
            <p>{blank(name)}, so sídlom {blank(p.address)}, IČO {blank(p.ico, "________")} · verzia {blank(p.version, "____")} · účinnosť od {blank(d(p.effectiveFrom), "__________")}</p>
          </div>
        </header>

        <section className="card">
          {art("Účel, rozsah a činnosť povinnej osoby")}
          <ol>
            <li>Program upravuje postupy povinnej osoby {blank(name)} (ďalej „povinná osoba“) pri predchádzaní a odhaľovaní legalizácie príjmov z trestnej činnosti a financovania terorizmu podľa zákona č. 297/2008 Z. z. (ďalej „zákon“). Je vypracovaný v štátnom jazyku so zreteľom na štruktúru, veľkosť a predmet činnosti povinnej osoby (§ 20 ods. 1).</li>
            <li>Povinná osoba je povinnou osobou z dôvodu tejto činnosti: {blank(p.activity, "______________________________________________")}{sectors.length ? ` (${sectors.map((k) => `${SECTORS[k].label}, ${SECTORS[k].ref} zákona`).join("; ")})` : ""}.</li>
            <li>Program sa vzťahuje na štatutárny orgán, všetkých zamestnancov a osoby, ktoré pre povinnú osobu vykonávajú činnosť v styku s klientmi{p.scope ? ` (${p.scope})` : ""}. Každý z nich potvrdí oboznámenie s programom podpisom (Príloha 4).</li>
            <li>Program schvaľuje štatutárny orgán. Aktualizuje sa pri zmene zákona, predmetu činnosti, ponúkaných služieb alebo výsledku hodnotenia rizík, najmenej raz ročne pri revízii hodnotenia rizík.</li>
          </ol>

          {art("Základné pojmy")}
          <ol>
            <li><b>Legalizácia</b> je úmyselné zakrývanie alebo zmena pôvodu majetku z trestnej činnosti – jeho prevod, ukrytie, nadobudnutie alebo užívanie s vedomím, odkiaľ pochádza, aj účasť na takom konaní (§ 2 zákona). <b>Financovanie terorizmu</b> je poskytnutie alebo zhromažďovanie prostriedkov s úmyslom použiť ich na terorizmus alebo jeho podporu (§ 3).</li>
            <li><b>Neobvyklá obchodná operácia (NOO)</b> je úkon, ktorý nasvedčuje, že môže ísť o legalizáciu alebo financovanie terorizmu – napríklad nezvyčajne zložitý alebo veľký obchod bez zrejmého ekonomického účelu, klient, ktorý odmieta poskytnúť údaje, alebo prostriedky v nepomere k jeho činnosti (§ 4). Konkrétne príklady pre našu činnosť sú v Prílohe 3.</li>
            <li><b>Konečný užívateľ výhod</b> je fyzická osoba, ktorá klienta skutočne vlastní alebo ovláda (spravidla podiel alebo hlasovacie práva aspoň 25 %, právo menovať orgány, iné ovládanie alebo prospech aspoň 25 %), prípadne v prospech ktorej sa obchod robí; ak taká osoba nie je, sú to členovia vrcholového manažmentu (§ 6a).</li>
            <li><b>Politicky exponovaná osoba</b> je osoba vo významnej verejnej funkcii alebo v nej bola, ako aj jej blízke osoby a blízki spolupracovníci; povinnosti voči nej trvajú najmenej 12 mesiacov od skončenia funkcie (§ 6).</li>
            <li><b>Identifikácia</b> je zistenie údajov podľa § 7 – pri fyzickej osobe meno, priezvisko, rodné číslo (dátum narodenia, ak nebolo pridelené), trvalý pobyt, štátna príslušnosť a doklad totožnosti, pri podnikateľovi aj miesto podnikania a IČO; pri právnickej osobe názov, sídlo, skutočné miesto podnikania, ak je iné, IČO, register, osoba oprávnená konať a členovia štatutárneho orgánu. <b>Overenie identifikácie</b> je porovnanie týchto údajov s dokladom totožnosti alebo inými spoľahlivými zdrojmi (§ 8).</li>
          </ol>

          {art("Štatutárny orgán a určená osoba (§ 20 ods. 2 písm. h)")}
          <ol>
            <li>Za plnenie programu zodpovedá štatutárny orgán {blank(p.statutory)}.</li>
            <li>Určenou osobou, ktorá zabezpečuje hlásenie neobvyklých obchodných operácií (ďalej „NOO“) a priebežný styk s Finančnou spravodajskou jednotkou (ďalej „FSJ“), je {blank(p.designated?.name)}{p.designated?.role ? `, ${p.designated.role}` : ""}{p.designated?.email ? `, ${p.designated.email}` : ""}; jej zástupcom je {blank(p.deputy?.name)}{p.deputy?.email ? `, ${p.deputy.email}` : ""}.</li>
            <li>Určená osoba má priamy prístup k štatutárnemu orgánu, prístup ku všetkým údajom a dokladom potrebným na plnenie úloh a pri hlásení NOO nie je viazaná pokynmi, ktoré by mu bránili. Jej meno a telefón sa uvádzajú v hlásení NOO (§ 17 ods. 3).</li>
            <li>Povinná osoba je zaregistrovaná v informačnom systéme FSJ podľa § 21 ods. 2 zákona (goAML) od {blank(d(p.goamlRegistered), "__________")}; zmeny kontaktných údajov a určenej osoby v systéme aktualizuje bez zbytočného odkladu.</li>
          </ol>

          {art("Hodnotenie rizík (§ 20 ods. 2 písm. c), § 20a)")}
          <ol>
            <li>Povinná osoba identifikuje, posudzuje, vyhodnocuje a aktualizuje riziká legalizácie a financovania terorizmu so zreteľom na rizikové faktory klienta, krajiny alebo geografickej oblasti, produktu, služby, obchodu a distribučného kanála (Príloha č. 2 zákona) a na výsledky národného hodnotenia rizík. Rizikové faktory a ich váha sú v Prílohe 1.</li>
            <li>Celkové riziko činnosti povinnej osoby je <b>{p.riskLevel ? LEVEL_LABEL[p.riskLevel] : "__________"}</b>. Odôvodnenie: {blank(p.riskNote, "______________________________________________")}.</li>
            <li>Hodnotenie sa revíduje najmenej raz ročne (ďalšia revízia {blank(d(p.reviewDate), "__________")}) a vždy pri podstatnej zmene činnosti; je písomné a na požiadanie sa predkladá FSJ.</li>
          </ol>

          {art("Starostlivosť vo vzťahu ku klientovi (§ 20 ods. 2 písm. b), § 10 až § 12)")}
          <ol>
            <li>Povinná osoba vykonáva základnú starostlivosť najmä pri uzatváraní obchodného vzťahu; pri príležitostnom obchode mimo obchodného vzťahu v hodnote najmenej 15 000 € a pri obchode v hotovosti v hodnote najmenej 10 000 €, aj ak ide o viac spojených obchodov; pri podozrení z NOO bez ohľadu na hodnotu obchodu; pri pochybnostiach o pravdivosti alebo úplnosti predtým získaných údajov; a priebežne podľa rizika a pri podstatnej zmene okolností u klienta (§ 10 ods. 2). Identifikácia klienta sa vykonáva aj pri obchode v hodnote najmenej 1 000 € (§ 10 ods. 3).</li>
            <li>Základná starostlivosť zahŕňa: a) identifikáciu klienta a overenie jeho identifikácie; b) identifikáciu konečného užívateľa výhod a primerané opatrenia na overenie jeho identifikácie zo spoľahlivých zdrojov vrátane vlastníckej a riadiacej štruktúry – povinná osoba sa nesmie spoliehať výlučne na údaje z registra; c) získanie informácií o účele a povahe obchodného vzťahu alebo obchodu; d) zistenie, či klient alebo konečný užívateľ výhod nie je politicky exponovanou osobou alebo osobou, voči ktorej sú uplatňované medzinárodné sankcie; e) zistenie pôvodu prostriedkov a majetku podľa rizika; f) zistenie, či klient koná vo vlastnom mene; g) priebežné monitorovanie obchodného vzťahu (§ 10 ods. 1).</li>
            <li>Identifikácia fyzickej osoby sa overuje za jej fyzickej prítomnosti podľa dokladu totožnosti (občiansky preukaz alebo cestovný doklad), alebo kvalifikovaným elektronickým podpisom či úradným autentifikátorom, prípadne technickými prostriedkami s porovnateľnou úrovňou dôveryhodnosti (§ 8). Pri klientovi, ktorý nie je fyzicky prítomný, povinná osoba podľa hodnotenia rizík uplatní dodatočné opatrenia (§ 12 ods. 2 písm. a). Údaje, ktoré klient poskytne sám (§ 10 ods. 5), sú podkladom; overenie a posúdenie robí povinná osoba.</li>
            <li>Zjednodušenú starostlivosť (§ 11) povinná osoba uplatní len pri nízkom riziku odôvodnenom v hodnotení rizík; dôvod zaznamená.</li>
            <li>Zvýšenú starostlivosť (§ 12) uplatní vždy pri obchode alebo obchodnom vzťahu s politicky exponovanou osobou (súhlas štatutárneho orgánu, zistenie pôvodu majetku a prostriedkov, zvýšené monitorovanie) a s osobou usadenou vo vysokorizikovej tretej krajine, a ďalej vždy, keď je riziko podľa hodnotenia vysoké.</li>
            <li>Ak povinná osoba nemôže vykonať starostlivosť v potrebnom rozsahu alebo klient odmietne preukázať, v mene koho koná, obchodný vzťah neuzatvorí, obchod nevykoná alebo vzťah ukončí (§ 15) a posúdi, či nejde o NOO.</li>
            <li>Povinná osoba môže prevziať identifikáciu klienta a údaje o konečnom užívateľovi výhod a účele obchodu od banky alebo finančnej inštitúcie, ktorá starostlivosť už vykonala (§ 13). Zodpovednosť za starostlivosť tým na ňu neprechádza; od inštitúcie vo vysokorizikovej krajine údaje nepreberá.</li>
            <li>Postup starostlivosti krok za krokom je v Prílohe 2. Starostlivosť sa vykonáva a zaznamenáva v aplikácii Obozretne (registre, register konečných užívateľov výhod, sankčné zoznamy, zoznam politicky exponovaných osôb, médiá); záznam obsahuje spôsob overenia totožnosti, dôvod overenia, hodnotenie rizika, prílohy a časovú pečať.</li>
          </ol>

          {art("Politicky exponované osoby a medzinárodné sankcie (§ 20 ods. 2 písm. l)")}
          <ol>
            <li>Povinná osoba overuje každého klienta, konečného užívateľa výhod a osobu konajúcu v mene klienta voči sankčným zoznamom Európskej únie, OSN, Spojených štátov a Spojeného kráľovstva a voči zoznamu politicky exponovaných osôb. Zoznamy sa v aplikácii obnovujú denne.</li>
            <li>Možnú zhodu posúdi zamestnanec podľa dátumu narodenia, štátnej príslušnosti a ďalších údajov a rozhodnutie zaznamená. Potvrdenú zhodu so sankčným zoznamom alebo politicky exponovanú osobu bezodkladne oznámi určenej osobe; obchod sa do jej rozhodnutia nevykoná.</li>
          </ol>

          {art("Priebežné monitorovanie a aktualizácia údajov")}
          <ol>
            <li>Údaje o klientovi sa aktualizujú podľa úrovne rizika: vysoké riziko najmenej raz ročne, stredné najmenej raz za 3 roky, nízke najmenej raz za 5 rokov, a vždy pri zmene vlastníka, štatutárneho orgánu, sídla, predmetu činnosti alebo pri neobvyklej zmene obchodov.</li>
            <li>Termíny aktualizácie sleduje aplikácia (zoznam „Na aktualizáciu a doplnenie“).</li>
          </ol>

          {art("Príklady a posudzovanie NOO (§ 20 ods. 2 písm. a) a d)")}
          <ol>
            <li>Zamestnanci posudzujú každý obchod podľa všeobecných znakov NOO: {NOO_FORMS.slice(0, -1).join("; ")}.</li>
            <li>Typické NOO pre činnosť povinnej osoby sú uvedené v Prílohe 3; zamestnanci ich poznajú a pri obchode na ne prihliadajú.</li>
            <li>Posudzuje sa vždy celkový obraz obchodu – jeden znak sám osebe nemusí znamenať NOO, viac znakov naraz alebo nevysvetlený rozpor zvyšuje podozrenie.</li>
          </ol>

          {art("Postup od zistenia NOO po nahlásenie FSJ (§ 20 ods. 2 písm. e), § 17)")}
          <ol>
            <li>Zamestnanec, ktorý zistí možnú NOO, ju bez zbytočného odkladu oznámi určenej osobe interným hlásením v aplikácii alebo písomne. Klienta neinformuje a obchod podľa možnosti nevykoná.</li>
            <li>Určená osoba posúdi interné hlásenie, vyžiada si potrebné podklady a rozhodne o nahlásení; rozhodnutie a jeho dôvody zaznamená aj vtedy, keď sa rozhodne NOO nehlásiť.</li>
            <li>NOO alebo pokus o jej vykonanie sa hlási FSJ bez zbytočného odkladu prostredníctvom systému podľa § 21 ods. 2 zákona (goAML); ak systém nefunguje, inou elektronickou formou zaručujúcou utajenie (§ 17 ods. 1 a 2).</li>
            <li>Hlásenie obsahuje údaje podľa § 17 ods. 3 (povinná osoba, identifikácia klienta, údaje o operácii a dôvody neobvyklosti, tretie osoby, meno a telefón určenej osoby). Nesmie obsahovať údaje o zamestnancovi, ktorý NOO zistil (§ 17 ods. 4).</li>
            <li>Hlásenie sa podáva aj o odmietnutej alebo nevykonanej NOO.</li>
            {sectors.includes("adv") && <li>Advokát nehlási NOO ani neposkytuje FSJ údaje, ak ide o informácie o klientovi získané pri právnom rozbore (okrem prípadu, keď rozbor slúži na legalizáciu alebo financovanie terorizmu), pri obhajobe v trestnom konaní, pri zastupovaní pred súdom alebo pri právnej rade k takému konaniu (§ 22 ods. 1). Notár len pri informáciách súvisiacich s právnou radou k obhajobe alebo k súdnemu konaniu (§ 22 ods. 2). Starostlivosť vo vzťahu ku klientovi a mlčanlivosť tým nie sú dotknuté.</li>}
            {sectors.includes("uct") && <li>Audítor, účtovník a daňový poradca nehlási NOO ani neposkytuje FSJ údaje, ak ide o informácie o klientovi získané pri právnej rade k obhajobe v trestnom konaní alebo k zastupovaniu pred súdom (§ 23). Starostlivosť vo vzťahu ku klientovi a mlčanlivosť tým nie sú dotknuté.</li>}
          </ol>

          {art("Zdržanie NOO (§ 20 ods. 2 písm. f), § 16)")}
          <ol>
            <li>Povinná osoba zdrží NOO do jej nahlásenia FSJ, ak hrozí, že jej vykonaním môže byť zmarené alebo podstatne sťažené zaistenie príjmov z trestnej činnosti, alebo ak o to FSJ písomne požiada.</li>
            <li>Zdržanie trvá najviac 120 hodín; ak FSJ vec odovzdá orgánom činným v trestnom konaní, najviac ďalších 72 hodín. Do doby zdržania sa nepočíta sobota a deň pracovného pokoja.</li>
            <li>Ak zdržanie nie je možné alebo by zmarilo spracovanie NOO, povinná osoba NOO nahlási ihneď po vykonaní. O zdržaní rozhoduje určená osoba a zaznamená ho v internom hlásení.</li>
          </ol>

          {art("Zákaz upozornenia a ochrana zamestnanca (§ 20 ods. 2 písm. i), § 18)")}
          <ol>
            <li>Povinná osoba ani zamestnanci neupozornia klienta ani tretiu osobu na nahlásenie NOO ani na to, že FSJ vykonáva v tejto veci úkony.</li>
            <li>Zamestnanec, ktorý NOO oznámi, je chránený pred postihom; jeho totožnosť sa neuvádza v hlásení FSJ. Interné hlásenia vidí v aplikácii len oznamovateľ, určená osoba a jej zástupca.</li>
            <li>Mlčanlivosť platí aj pre osoby, ktoré pre povinnú osobu pracujú na základe inej zmluvy, a trvá aj po skončení spolupráce. Zbaviť jej môže FSJ – najmä na účely trestného konania alebo konania pred súdom.</li>
            <li>Povinná osoba ani zamestnanec nezodpovedajú za škodu, ktorá vznikne ohlásením alebo zdržaním NOO, ak postupovali v dobrej viere.</li>
          </ol>

          {art("Uchovávanie údajov (§ 20 ods. 2 písm. g), § 19)")}
          <ol>
            <li>Údaje a doklady získané pri starostlivosti a o obchodoch sa uchovávajú 5 rokov od skončenia zmluvného vzťahu s klientom alebo od vykonania príležitostného obchodu; na žiadosť FSJ dlhšie, najviac o ďalších 5 rokov.</li>
            <li>Pri uzatváraní vzťahu povinná osoba klienta upozorní, že jeho osobné údaje spracúva na plnenie povinností podľa zákona (bez jeho súhlasu, § 19). Kópie dokladov musia byť čitateľné a fotografia v doklade totožnosti rozpoznateľná.</li>
            <li>Povinnosť uchovávať údaje trvá aj po skončení činnosti povinnej osoby. Na žiadosť FSJ poskytne povinná osoba údaje a doklady bez zbytočného odkladu.</li>
            <li>Miesto a spôsob uchovávania: {blank(p.storage, "aplikácia Obozretne – záznamy AML s prílohami a časovou pečaťou; listinné doklady v sídle povinnej osoby")}.</li>
          </ol>

          {art("Odborná príprava zamestnancov (§ 20 ods. 2 písm. j), § 20 ods. 3)")}
          <ol>
            <li>Zamestnanci, ktorí môžu prísť do styku s NOO, absolvujú odbornú prípravu pred pridelením na takú prácu a najmenej raz za kalendárny rok. Obsah a harmonogram sú v Prílohe 4.</li>
            <li>Odbornú prípravu zabezpečuje {blank(p.trainer)}; záznamy o nej (dátum, obsah, účastníci, výsledok) sa vedú v aplikácii.</li>
          </ol>

          {art("Preverovanie zamestnancov a kontrola plnenia (§ 20 ods. 2 písm. k)")}
          <ol>
            <li>Pred zaradením na prácu v styku s klientmi povinná osoba primerane overí bezúhonnosť a spoľahlivosť zamestnanca.</li>
            <li>Plnenie programu kontrolujú určená osoba a štatutárny orgán najmenej raz ročne (posledná kontrola {blank(d(p.lastControl), "__________")}); kontrola zahŕňa najmä úplnosť záznamov o starostlivosti, dodržiavanie termínov aktualizácie, odbornú prípravu a vybavenie interných hlásení. Výsledok a prijaté opatrenia sa zaznamenajú.</li>
          </ol>

          {art("Následky porušenia povinností")}
          <ol>
            <li>Za porušenie základných povinností (najmä starostlivosť, posudzovanie a hlásenie NOO, zdržanie, uchovávanie údajov a poskytovanie informácií FSJ) môže FSJ uložiť pokutu až do 1 000 000 € alebo do dvojnásobku získaného prospechu, ak je vyšší; za ostatné porušenia až do 200 000 €. Porušenie mlčanlivosti je priestupok s pokutou až do 3 319 €.</li>
            <li>Pokutu možno uložiť do 3 rokov od zistenia porušenia, najneskôr do 7 rokov od jeho spáchania. Pri opakovanom alebo dlhodobom porušovaní môže FSJ navrhnúť odobratie oprávnenia na podnikanie.</li>
            <li>Trestný zákon postihuje legalizáciu príjmu z trestnej činnosti (§ 233), jej neoznámenie osobou, ktorej to ukladá zamestnanie alebo funkcia (§ 234), a financovanie terorizmu (§ 419c).</li>
            <li>Porušenie programu zamestnancom je porušením pracovnej disciplíny a povinná osoba voči nemu postupuje podľa pracovnoprávnych predpisov.</li>
          </ol>

          {art("Záverečné ustanovenia")}
          <ol>
            <li>Program je záväzný pre povinnú osobu a všetkých jej zamestnancov. Každý zamestnanec, ktorý plní úlohy podľa zákona, má k aktuálnemu programu nepretržitý prístup (v aplikácii Obozretne a v sídle povinnej osoby).</li>
            <li>Od 10. 7. 2027 sa starostlivosť riadi priamo nariadením (EÚ) 2024/1624 (AMLR); povinná osoba program do tohto dátumu zosúladí.</li>
            <li>Program nadobúda účinnosť dňom {blank(d(p.effectiveFrom), "__________")}{p.version ? ` (verzia ${p.version})` : ""}.</li>
          </ol>
        </section>

        <section className="card aml-foot">
          <p className="aml-sign" style={{ marginTop: 16 }}>Schválil štatutárny orgán: {blank(p.approvedBy)} &nbsp;&nbsp; dňa {blank(d(p.approvedAt), "__________")} &nbsp;&nbsp; podpis: ______________________</p>
        </section>

        <section className="card pvc-annex">
          <h2>Príloha 1 – Hodnotenie rizík: rizikové faktory</h2>
          <table className="mini pvc-table">
            <thead><tr><th>Oblasť</th><th>Rizikový faktor</th><th>Riziko</th><th>Zdroj</th></tr></thead>
            <tbody>
              {risks.map((r, i) => <tr key={i}><td>{AREA[r.area]}</td><td>{r.text}</td><td>{LEVEL_LABEL[r.level]}</td><td className="src">{r.src}</td></tr>)}
              {customRisks.map((t, i) => <tr key={`c${i}`}><td>vlastný</td><td>{t}</td><td>podľa posúdenia</td><td className="src">povinná osoba</td></tr>)}
              {!sectors.length && !customRisks.length && <tr><td colSpan={4}><i>Doplňte odvetvie v nastaveniach programu – faktory pre vašu činnosť sa doplnia automaticky.</i></td></tr>}
            </tbody>
          </table>
          <p className="src">Pri geografickom riziku vychádzajte vždy z aktuálneho zoznamu vysokorizikových tretích krajín (Európska komisia, FATF), ktorý zverejňuje FSJ – nie z príkladov v tomto programe.</p>
          <p>Celkové riziko činnosti: <b>{p.riskLevel ? LEVEL_LABEL[p.riskLevel] : "__________"}</b>. Riziko konkrétneho klienta sa určuje pri každom AML overení v aplikácii (záznam o vykonaní starostlivosti) a od neho sa odvíja rozsah starostlivosti a termín aktualizácie.</p>
        </section>

        <section className="card pvc-annex">
          <h2>Príloha 2 – Postup starostlivosti krok za krokom</h2>
          <ol>
            <li>Pred uzavretím obchodného vzťahu alebo obchodu: zistiť, či ide o prípad podľa § 10 ods. 2 (nový vzťah, príležitostný obchod od 15 000 €, hotovosť od 10 000 €, podozrenie, pochybnosti).</li>
            <li>Identifikovať klienta a osobu, ktorá koná v jeho mene (pri fyzickej osobe meno, dátum narodenia, rodné číslo, adresa, štátna príslušnosť, doklad totožnosti; pri právnickej osobe názov, sídlo, IČO, členovia štatutárneho orgánu).</li>
            <li>Overiť totožnosť: osobne podľa dokladu, kvalifikovaným elektronickým podpisom alebo úradným autentifikátorom, prípadne technickými prostriedkami; zaznamenať spôsob overenia.</li>
            <li>Zistiť konečného užívateľa výhod a vlastnícku štruktúru a overiť ich zo spoľahlivých zdrojov (register partnerov verejného sektora, obchodný register, doklady klienta) – nie len zo záznamu v registri.</li>
            <li>Preveriť klienta, konečného užívateľa výhod a konajúcu osobu v sankčných zoznamoch, zozname politicky exponovaných osôb a v médiách; posúdiť a zaznamenať každú možnú zhodu.</li>
            <li>Zistiť účel a povahu obchodu, pôvod prostriedkov (pri vyššom riziku aj majetku) a či klient koná vo vlastnom mene.</li>
            <li>Určiť riziko klienta (nízke, stredné, vysoké) a podľa neho rozsah starostlivosti; pri politicky exponovanej osobe vyžiadať súhlas štatutárneho orgánu.</li>
            <li>Uložiť záznam o vykonaní starostlivosti s prílohami; ak starostlivosť nemožno dokončiť, obchod nevykonať a posúdiť NOO.</li>
            <li>Priebežne monitorovať vzťah a aktualizovať údaje v termíne podľa rizika.</li>
          </ol>
        </section>

        <section className="card pvc-annex">
          <h2>Príloha 3 – Typické neobvyklé obchodné operácie pre činnosť povinnej osoby</h2>
          {sectorNoo.length || customNoo.length ? (
            <ol>
              {sectorNoo.map((x, i) => <li key={i}>{x.t}{sectors.length > 1 ? <span className="src"> ({x.s})</span> : null}</li>)}
              {customNoo.map((t, i) => <li key={`c${i}`}>{t}</li>)}
            </ol>
          ) : (
            <p><i>Doplňte odvetvie v nastaveniach programu – typické neobvyklé operácie pre vašu činnosť sa doplnia automaticky. Vlastné príklady môžete pridať tamtiež.</i></p>
          )}
          <p className="src">Zoznam nie je úplný; NOO môže byť aj obchod, ktorý tu nie je uvedený, ak vykazuje znaky podľa § 4 zákona.</p>
        </section>

        <section className="card pvc-annex">
          <h2>Príloha 4 – Odborná príprava: obsah, harmonogram a potvrdenie oboznámenia</h2>
          <p><b>Harmonogram:</b> vstupná odborná príprava pred pridelením na prácu v styku s klientmi; ročná odborná príprava raz za kalendárny rok; mimoriadna pri zmene zákona alebo programu (napr. nariadenie EÚ 2024/1624 – AMLR od 10. 7. 2027).</p>
          <p><b>Obsah:</b> 1. povinnosti podľa zákona a tohto programu; 2. starostlivosť vo vzťahu ku klientovi a overenie totožnosti; 3. konečný užívateľ výhod, politicky exponované osoby a sankcie; 4. hodnotenie rizika klienta; 5. typické NOO pre našu činnosť (Príloha 3); 6. interné hlásenie, zdržanie a zákaz upozornenia; 7. uchovávanie údajov a mlčanlivosť; 8. pokuty a trestné činy (legalizácia, neoznámenie, financovanie terorizmu); 9. praktické príklady a test. Z každej prípravy sa vyhotoví záznam s miestom a dátumom, obsahom, lektorom a podpismi účastníkov.</p>
          <p><b>Potvrdenie oboznámenia s programom</b> – podpisom potvrdzujem, že som sa s programom oboznámil(a) a budem ho dodržiavať:</p>
          <table className="mini pvc-table pvc-sign">
            <thead><tr><th>Meno a priezvisko</th><th>Funkcia</th><th>Dátum</th><th>Podpis</th></tr></thead>
            <tbody>{Array.from({ length: 8 }, (_, i) => <tr key={i}><td>&nbsp;</td><td /><td /><td /></tr>)}</tbody>
          </table>
        </section>

        <section className="card aml-foot">
          <p className="hint">Text vychádza zo šablóny Obozretne (návrh na posúdenie advokátom); nenahrádza právne posúdenie. Odkazy na paragrafy podľa zákona č. 297/2008 Z. z. v znení účinnom od 17. 8. 2026.</p>
        </section>
      </main>
    </>
  );
}
