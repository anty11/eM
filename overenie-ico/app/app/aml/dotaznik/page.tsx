"use client";

import { useEffect, useState } from "react";
import Header, { useMe } from "../../../components/Header";
import { withOrg } from "../../../components/org";
import type { ProgramSettings } from "@/lib/aml/program";

const L = "________________________________________";
const YN = <span className="dq-yn">☐ áno &nbsp; ☐ nie</span>;
const rows = (items: (string | [string, React.ReactNode])[]) => (
  <table className="mini dq-table"><tbody>
    {items.map((x) => { const [k, v] = Array.isArray(x) ? x : [x, ""]; return <tr key={k}><th>{k}</th><td>{v}</td></tr>; })}
  </tbody></table>
);

/**
 * Dotazník pre klienta na tlač – pomôcka, ktorou povinná osoba zbiera údaje potrebné na starostlivosť (§ 10 ods. 5: klient je povinný
 * ich poskytnúť). Overenie a posúdenie robí povinná osoba; záznam o starostlivosti vedie v aplikácii. Vlastné znenie, nie vzor tretej strany.
 */
export default function ClientQuestionnaire() {
  const me = useMe();
  const [p, setP] = useState<ProgramSettings>({});
  useEffect(() => {
    if (!me) return;
    fetch(withOrg("/api/aml/program")).then((x) => (x.ok ? x.json() : null)).then((j) => j?.program && setP(j.program)).catch(() => {});
  }, [me]);
  const firm = p.orgName || me?.orgName || "";
  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml-doc dq-doc">
        <div className="no-print aml-doc-actions">
          <a href="/app/aml" className="btn ghost">← AML overenie</a>
          <button className="btn" onClick={() => window.print()}>Vytlačiť / PDF</button>
        </div>
        <div className="no-print dq-note">
          <b>Pomôcka na zber údajov od klienta.</b> Rozsah otázok prispôsobte riziku – pri nízkom riziku nemusíte vyžadovať všetko, pri vysokom
          doplňte doklady o pôvode prostriedkov. Dotazník starostlivosť nenahrádza: údaje od klienta overíte (doklad totožnosti, registre, konečného
          užívateľa výhod nielen z registra) a posúdenie zapíšete v AML overení. Tento rámček sa netlačí.
        </div>

        <header className="aml-doc-head">
          <div>
            <div className="eyebrow">Zákon č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti</div>
            <h1>Dotazník pre klienta</h1>
            <p>identifikácia klienta a údaje potrebné na starostlivosť vo vzťahu ku klientovi</p>
            <p>Povinná osoba: <b>{firm || L}</b>{p.ico ? `, IČO ${p.ico}` : ""}{p.address ? `, ${p.address}` : ""}</p>
          </div>
        </header>

        <section className="card">
          <p className="dq-intro">Podľa zákona sme pred obchodom povinní vás identifikovať, zistiť, kto vás vlastní a ovláda, aký je účel obchodu a odkiaľ
            pochádzajú prostriedky. Poskytnúť tieto údaje je vaša zákonná povinnosť (§ 10 ods. 5); bez nich obchod uzavrieť nesmieme. Vyplňte, prosím,
            časť A1 alebo A2 podľa toho, či ste firma alebo fyzická osoba. Dátum: <b>______________</b></p>

          <h2>A1. Klient – právnická osoba</h2>
          {rows(["Obchodné meno", "Právna forma", "Sídlo", "Skutočné miesto podnikania (len ak je iné ako sídlo)", "IČO", "Register a číslo zápisu (pri zahraničnej firme aj štát)", "Predmet činnosti / odvetvie", "Členovia štatutárneho orgánu (mená)", "Kontakt (e-mail, telefón)"])}

          <h2>A2. Klient – fyzická osoba</h2>
          {rows(["Meno a priezvisko", "Rodné číslo (ak nebolo pridelené, dátum narodenia)", "Adresa trvalého alebo iného pobytu", "Štátna príslušnosť", "Doklad totožnosti – druh, číslo, platnosť", "Ak podnikáte: IČO, miesto podnikania, skutočné miesto výkonu činnosti, register", "Kontakt (e-mail, telefón)"])}

          <h2>A3. Osoba, ktorá za klienta koná</h2>
          <p className="dq-hint">Vyplňte, ak za klienta koná štatutár, prokurista, splnomocnenec alebo zákonný zástupca.</p>
          {rows(["Meno a priezvisko", "Rodné číslo (ak nebolo pridelené, dátum narodenia)", "Adresa pobytu", "Štátna príslušnosť", "Doklad totožnosti – druh, číslo, platnosť", ["Na akom základe koná", "☐ štatutár  ☐ prokurista  ☐ splnomocnenec  ☐ zákonný zástupca"], "Rozsah oprávnenia (pri plnej moci dátum a rozsah)"])}
        </section>

        <section className="card">
          <h2>B. Vlastníci a koneční užívatelia výhod</h2>
          <p className="dq-hint">Konečný užívateľ výhod je vždy človek, ktorý firmu skutočne vlastní alebo ovláda – spravidla má aspoň 25 % podielu alebo hlasov,
            môže menovať vedenie, ovláda ju inak alebo má aspoň 25 % z jej zisku. Ak taký človek nie je, uveďte členov vrcholového vedenia.</p>
          {rows([["Prikladáte schému vlastníctva až po fyzické osoby?", YN], ["Sú akcie klienta obchodované na regulovanom trhu?", YN]])}
          {[1, 2].map((n) => (
            <div key={n}>
              <h3 className="dq-sub">Konečný užívateľ výhod č. {n}</h3>
              {rows(["Meno a priezvisko", "Rodné číslo (ak nebolo pridelené, dátum narodenia)", "Adresa pobytu", "Štátna príslušnosť", "Ako firmu vlastní alebo ovláda (podiel / hlasy v %, menovanie orgánov, iné)", "Priamo alebo nepriamo – cez ktoré firmy", ["Je politicky exponovanou osobou?", YN]])}
            </div>
          ))}
          <p className="dq-hint">Ak je klient zvereneckým fondom alebo podobnou štruktúrou, uveďte zriaďovateľa, správcu, protektora, príjemcov a ďalšie osoby, ktoré ju kontrolujú.</p>
        </section>

        <section className="card">
          <h2>C. Politicky exponované osoby</h2>
          <p className="dq-hint">Politicky exponovaná osoba je človek vo významnej verejnej funkcii (napr. člen vlády, poslanec, sudca vyššieho súdu, veľvyslanec,
            člen vedenia štátnej firmy alebo politickej strany) alebo v nej bol za posledných 12 mesiacov, ako aj jeho rodina a blízki spolupracovníci.</p>
          {rows([["Je klient politicky exponovanou osobou?", YN], ["Je ňou osoba, ktorá za klienta koná?", YN], ["Je ňou niektorý konečný užívateľ výhod?", YN], ["Ide o rodinného príslušníka alebo blízkeho spolupracovníka takej osoby?", YN], "Ak áno: meno, funkcia, štát a obdobie", "Pôvod majetku a prostriedkov tejto osoby"])}
        </section>

        <section className="card">
          <h2>D. Medzinárodné sankcie a rizikové krajiny</h2>
          {rows([["Vzťahujú sa na klienta, jeho zástupcu alebo konečného užívateľa výhod medzinárodné sankcie?", YN], ["Má klient sídlo, pobyt alebo podstatné väzby vo vysokorizikovej krajine? (ak áno, ktorej)", YN], ["Budú v súvislosti s obchodom platby do takej krajiny alebo z nej?", YN]])}
        </section>

        <section className="card">
          <h2>E. Obchod</h2>
          {rows(["Predmet obchodu alebo služby", ["Povaha vzťahu", "☐ jednorazový obchod  ☐ dlhodobá spolupráca"], "Účel – na čo obchod slúži", "Predpokladaná hodnota obchodu (€)", "Pôvod prostriedkov, ktorými sa obchod zaplatí (príjem z podnikania, predaj majetku, úver, dedičstvo …)", ["Bude sa platiť v hotovosti? (ak áno, približná suma)", YN], ["Konáte vo vlastnom mene a na vlastný účet? (ak nie, uveďte za koho)", YN]])}
        </section>

        <section className="card">
          <h2>F. Doklady, ktoré, prosím, predložte</h2>
          <ul className="dq-list">
            <li>☐ doklad totožnosti klienta a osoby, ktorá za neho koná (originál na nahliadnutie; kópiu si môžeme vyhotoviť)</li>
            <li>☐ aktuálny výpis z obchodného alebo iného registra (pri zahraničnej firme s prekladom)</li>
            <li>☐ doklad o oprávnení konať za klienta (plná moc, rozhodnutie súdu …)</li>
            <li>☐ schéma vlastníckej štruktúry až po fyzické osoby, prípadne zakladateľská listina alebo stanovy</li>
            <li>☐ pri vyššom riziku doklady o pôvode prostriedkov alebo majetku (zmluva, výpis z účtu, daňové priznanie …)</li>
          </ul>
        </section>

        <section className="card">
          <h2>G. Vyhlásenie klienta</h2>
          <p>Vyhlasujem, že údaje v tomto dotazníku a v predložených dokladoch sú pravdivé, úplné a aktuálne; že konám vo vlastnom mene a na vlastný účet,
            ak som vyššie neuviedol inak; a že každú ich zmenu počas trvania vzťahu bez zbytočného odkladu oznámim. Beriem na vedomie, že poskytnúť tieto
            údaje je zákonná povinnosť a že bez nich povinná osoba vzťah neuzavrie ani v ňom nebude pokračovať.</p>
          <table className="mini dq-sign"><tbody>
            <tr><th>Miesto a dátum</th><td /></tr>
            <tr><th>Meno, priezvisko a funkcia</th><td /></tr>
            <tr><th>Podpis</th><td /></tr>
          </tbody></table>
        </section>

        <section className="card">
          <h2>H. Spracúvanie osobných údajov</h2>
          <p className="dq-small">Osobné údaje z dotazníka a z dokladov spracúva {firm || "povinná osoba"} ako prevádzkovateľ na plnenie povinností podľa zákona
            č. 297/2008 Z. z. Právnym základom je zákonná povinnosť (čl. 6 ods. 1 písm. c) GDPR); zákon (§ 19) dovoľuje údaje získavať a spracúvať aj bez súhlasu
            dotknutých osôb, súhlas sa preto nevyžaduje. Údaje sa uchovávajú 5 rokov od skončenia vzťahu alebo vykonania obchodu, na žiadosť Finančnej
            spravodajskej jednotky aj dlhšie. Poskytujú sa len orgánom, ktorým to ukladá zákon. Podrobnosti o vašich právach nájdete v informácii
            o spracúvaní osobných údajov prevádzkovateľa.</p>
        </section>

        <p className="hint dq-small">Záznam o vykonanej starostlivosti (overenie údajov, sankčné zoznamy, politicky exponované osoby, hodnotenie rizika) vedie povinná osoba samostatne.</p>
      </main>
    </>
  );
}
