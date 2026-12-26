"use client";

import { useEffect, useState } from "react";
import Header, { useMe } from "../../../../components/Header";
import { withOrg } from "../../../../components/org";
import { NOO_FORMS, type ProgramSettings } from "@/lib/aml/program";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");
const RISK: Record<string, string> = { low: "nízke", medium: "stredné", high: "vysoké" };
const blank = (v?: string, w = "______________________") => v || w;

/**
 * Program vlastnej činnosti na tlač – text šablóny (návrh na posúdenie advokátom) s údajmi firmy z nastavení programu.
 */
export default function PvcPrint() {
  const me = useMe();
  const [p, setP] = useState<ProgramSettings | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!me) return;
    fetch(withOrg("/api/aml/program")).then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); setP(j.program || {}); }).catch((e) => setErr(e.message));
  }, [me]);
  if (err || !p) return (<><Header me={me} active="aml" /><main className="wrap">{err ? <div className="err">{err}</div> : <p className="hint">Načítavam…</p>}</main></>);
  const name = p.orgName || me?.orgName || "";
  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml-doc pvc-doc">
        <div className="no-print aml-doc-actions">
          <a href="/app/aml/program" className="btn ghost">← Program, školenia a hlásenia</a>
          <button className="btn" onClick={() => window.print()}>Vytlačiť / PDF</button>
        </div>
        <header className="aml-doc-head">
          <div>
            <div className="eyebrow">Zákon č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti a o ochrane pred financovaním terorizmu</div>
            <h1>Program vlastnej činnosti</h1>
            <p>{blank(name)}, so sídlom {blank(p.address)}, IČO {blank(p.ico, "________")} · verzia {blank(p.version, "____")} · účinnosť od {blank(d(p.effectiveFrom), "__________")}</p>
          </div>
        </header>
        <section className="card">
          <h2>Čl. 1 Účel a rozsah</h2>
          <ol>
            <li>Program upravuje postupy povinnej osoby {blank(name)} (ďalej „povinná osoba“) pri predchádzaní a odhaľovaní legalizácie príjmov z trestnej činnosti a financovania terorizmu podľa zákona č. 297/2008 Z. z. (ďalej „zákon“), najmä podľa § 20.</li>
            <li>Program sa vzťahuje na všetkých zamestnancov a osoby, ktoré pre povinnú osobu vykonávajú činnosť pri styku s klientmi{p.scope ? ` (${p.scope})` : ""}.</li>
            <li>Povinná osoba vykonáva túto činnosť: {blank(p.activity, "______________________________________________")}.</li>
          </ol>
          <h2>Čl. 2 Určená osoba a zodpovednosť</h2>
          <ol>
            <li>Za plnenie programu zodpovedá štatutárny orgán {blank(p.statutory)}.</li>
            <li>Určenou osobou, ktorá zabezpečuje hlásenie neobvyklých obchodných operácií (ďalej „NOO“) a priebežný styk s Finančnou spravodajskou jednotkou (ďalej „FSJ“), je {blank(p.designated?.name)}{p.designated?.role ? `, ${p.designated.role}` : ""}{p.designated?.email ? `, ${p.designated.email}` : ""}; zástupca {blank(p.deputy?.name)}.</li>
            <li>Určená osoba má prístup ku všetkým údajom a dokladom potrebným na plnenie svojich úloh a pri tejto činnosti nie je viazaná pokynmi, ktoré by bránili hláseniu.</li>
          </ol>
          <h2>Čl. 3 Hodnotenie rizík</h2>
          <ol>
            <li>Povinná osoba identifikuje a hodnotí riziká podľa § 20a zákona so zreteľom na rizikové faktory klienta, krajiny, produktu, služby, obchodu a distribučného kanála a na výsledky národného hodnotenia rizík.</li>
            <li>Celkové riziko činnosti povinnej osoby je {p.riskLevel ? RISK[p.riskLevel] : "__________"}{p.riskNote ? `. Odôvodnenie: ${p.riskNote}` : ""}. Hodnotenie sa aktualizuje najmenej raz ročne (ďalšia revízia {blank(d(p.reviewDate), "__________")}) a pri podstatnej zmene činnosti; dokumentuje sa a na požiadanie predkladá FSJ.</li>
          </ol>
          <h2>Čl. 4 Starostlivosť vo vzťahu ku klientovi</h2>
          <ol>
            <li>Povinná osoba vykonáva základnú starostlivosť (§ 10 zákona) najmä pri uzatváraní obchodného vzťahu, pri príležitostnom obchode mimo obchodného vzťahu v hodnote najmenej 15 000 €, pri podozrení z NOO a pri pochybnostiach o pravdivosti predtým získaných údajov.</li>
            <li>Starostlivosť zahŕňa identifikáciu klienta a overenie jeho identifikácie, identifikáciu konečného užívateľa výhod a primerané opatrenia na overenie jeho identifikácie vrátane vlastníckej a riadiacej štruktúry, zistenie účelu a povahy obchodu, zistenie, či klient alebo konečný užívateľ výhod nie je politicky exponovanou osobou alebo osobou, voči ktorej sú uplatňované medzinárodné sankcie, a priebežné monitorovanie obchodného vzťahu.</li>
            <li>Zjednodušenú starostlivosť (§ 11) povinná osoba uplatní len pri nízkom riziku zistenom podľa hodnotenia rizík; dôvod zaznamená.</li>
            <li>Zvýšenú starostlivosť (§ 12) uplatní pri vysokom riziku, najmä pri politicky exponovanej osobe (súhlas štatutárneho orgánu, zistenie pôvodu majetku a finančných prostriedkov), pri klientovi z vysokorizikovej tretej krajiny a pri identifikácii bez fyzickej prítomnosti.</li>
            <li>Ak povinná osoba nemôže vykonať starostlivosť v potrebnom rozsahu, obchodný vzťah neuzatvorí, obchod nevykoná alebo vzťah ukončí (§ 15) a posúdi, či ide o NOO.</li>
            <li>Starostlivosť sa vykonáva preverením klienta v aplikácii Obozretne (registre, sankčné zoznamy, zoznam politicky exponovaných osôb, médiá) a uložením záznamu o vykonaní starostlivosti s dotazníkom, prílohami a odtlačkom; vyhlásenie klienta sa získava písomne alebo online.</li>
          </ol>
          <h2>Čl. 5 Priebežné monitorovanie a aktualizácia</h2>
          <ol>
            <li>Údaje o klientovi sa aktualizujú podľa úrovne rizika: vysoké riziko najmenej raz ročne, stredné najmenej raz za 3 roky, nízke najmenej raz za 5 rokov, a vždy pri zmene okolností.</li>
            <li>Termíny aktualizácie sleduje aplikácia (zoznam „Na aktualizáciu a doplnenie“).</li>
          </ol>
          <h2>Čl. 6 Spôsob zisťovania NOO</h2>
          <ol>
            <li>Zamestnanci posudzujú každý obchod podľa foriem NOO uvedených nižšie a podľa okolností prípadu: {NOO_FORMS.slice(0, -1).join("; ")}.</li>
            <li>Zamestnanec, ktorý zistí možnú NOO, ju bez zbytočného odkladu oznámi určenej osobe interným hlásením (v aplikácii alebo písomne).</li>
          </ol>
          <h2>Čl. 7 Postup od zistenia NOO po nahlásenie FSJ</h2>
          <ol>
            <li>Určená osoba posúdi interné hlásenie, vyžiada si potrebné podklady a rozhodne o nahlásení; rozhodnutie a dôvody zaznamená.</li>
            <li>NOO sa hlási FSJ bez zbytočného odkladu (§ 17 zákona) spôsobom podľa aktuálnych pokynov FSJ; hlásenie obsahuje údaje podľa § 17 ods. 3 zákona.</li>
            <li>Hlásenie sa podáva aj o odmietnutej alebo nevykonanej NOO.</li>
          </ol>
          <h2>Čl. 8 Zdržanie NOO</h2>
          <ol>
            <li>Povinná osoba zdrží NOO, ak hrozí, že jej vykonaním môže byť zmarené alebo podstatne sťažené zaistenie príjmov z trestnej činnosti, alebo ak o to FSJ písomne požiada (§ 16 zákona).</li>
            <li>O zdržaní rozhoduje určená osoba a zaznamená ho v internom hlásení.</li>
          </ol>
          <h2>Čl. 9 Zákaz upozornenia a mlčanlivosť</h2>
          <ol>
            <li>Povinná osoba ani zamestnanci neupozornia klienta ani tretiu osobu na nahlásenie NOO ani na to, že FSJ vykonáva v tejto veci úkony (§ 18 zákona).</li>
            <li>Zamestnanec, ktorý NOO oznámi, je chránený pred postihom; interné hlásenia vidí v aplikácii len oznamovateľ a určená osoba.</li>
          </ol>
          <h2>Čl. 10 Uchovávanie údajov</h2>
          <ol>
            <li>Údaje a doklady získané pri starostlivosti a o obchodoch sa uchovávajú 5 rokov od skončenia obchodného vzťahu alebo vykonania príležitostného obchodu (§ 19 zákona), na žiadosť FSJ dlhšie.</li>
            <li>Miesto a spôsob uchovávania: {blank(p.storage, "aplikácia Obozretne – záznamy AML s prílohami a odtlačkom; listinné doklady v sídle")}.</li>
          </ol>
          <h2>Čl. 11 Odborná príprava zamestnancov</h2>
          <ol>
            <li>Zamestnanci, ktorí môžu prísť do styku s NOO, absolvujú odbornú prípravu pred zaradením na prácu a najmenej raz za kalendárny rok, zameranú najmä na formy NOO a postup pri ich zistení.</li>
            <li>Odbornú prípravu zabezpečuje {blank(p.trainer)}; záznamy sa vedú v aplikácii. Zamestnanec písomne potvrdí oboznámenie s programom.</li>
          </ol>
          <h2>Čl. 12 Kontrola plnenia a záverečné ustanovenia</h2>
          <ol>
            <li>Plnenie programu kontroluje určená osoba a štatutárny orgán najmenej raz ročne; výsledok sa zaznamená.</li>
            <li>Program sa aktualizuje pri zmene zákona, činnosti alebo hodnotenia rizík.</li>
          </ol>
        </section>
        <section className="card aml-foot">
          <p className="aml-sign" style={{ marginTop: 24 }}>Schválil: {blank(p.approvedBy)} &nbsp;&nbsp; dňa {blank(d(p.approvedAt), "__________")} &nbsp;&nbsp; podpis: ______________________</p>
          <p className="hint">Text vychádza zo šablóny Obozretne (návrh na posúdenie advokátom); nenahrádza právne posúdenie.</p>
        </section>
      </main>
    </>
  );
}
