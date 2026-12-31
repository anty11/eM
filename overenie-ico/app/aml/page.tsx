import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { Acc, PageHero, PartnerAmlNote, PriceCards, SecHead } from "../components/site/ui";

export const metadata: Metadata = {
  title: "AML overenie klienta pre povinné osoby",
  description:
    "Starostlivosť vo vzťahu ku klientovi podľa zákona č. 297/2008 Z. z.: sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby, koneční užívatelia výhod, hodnotenie rizika a záznam na 5 rokov.",
};

const CHECKS = [
  ["Identifikácia klienta", "Právnická osoba z Registra právnických osôb (štatutári, spoločníci, sídlo, vznik), fyzická osoba z dokladu – meno, dátum narodenia, štátna príslušnosť, pobyt."],
  ["Koneční užívatelia výhod", "Z Registra partnerov verejného sektora a z vlastníckej štruktúry v registri; overenie vyhlásenia klienta podľa novely č. 73/2026 Z. z. – nie len z jedného výpisu."],
  ["Sankčné zoznamy", "EÚ, OSN, USA (OFAC SDN) a Spojené kráľovstvo – vlastný denne obnovovaný index oficiálnych zoznamov. Porovnáva sa firma, štatutári, spoločníci aj koneční užívatelia výhod."],
  ["Politicky exponované osoby", "Slovensko vrátane primátorov a starostov, susedné krajiny, inštitúcie EÚ a hlavy štátov a vlád sveta; k tomu čestné vyhlásenie klienta (aj rodinní príslušníci a blízke osoby)."],
  ["Hodnotenie rizika", "Krajina, predmet obchodu, hotovosť, identifikácia na diaľku, zložitá štruktúra, politicky exponovaná osoba (PEP) – výsledok nízke / stredné / vysoké riziko, typ starostlivosti (§ 10 – § 12 zákona č. 297/2008 Z. z.) a termín ďalšieho preverenia."],
  ["Záznam na 5 rokov", "Záznam o vykonaní starostlivosti s odtlačkom SHA-256, archív s termínmi ďalšieho preverenia – na preukázanie pri kontrole Finančnej spravodajskej jednotky (§ 19 zákona č. 297/2008 Z. z.)."],
];

export default function AmlPage() {
  return (
    <div className="n-site">
      <SiteHeader active="aml" />
      <PageHero eyebrow="AML pre povinné osoby" title="Starostlivosť o klienta" accent="za pár minút."
        lead="Účtovníci, daňoví poradcovia, audítori, realitné kancelárie, advokáti a ďalšie povinné osoby musia klienta identifikovať, zistiť konečného užívateľa výhod, preveriť sankcie a PEP a výsledok zaznamenať. Obozretne to urobí v jednom kroku a pripraví záznam podľa § 10 a § 19 zákona č. 297/2008 Z. z.">
        <div className="n-actions" style={{ marginTop: 32 }}>
          <a className="n-btn" href="/objednat?plan=jednorazove&druh=aml">Overiť klienta · 9,90 €</a>
          <a className="n-btn ghost" href="/aml-baliky">AML balíky so smernicou a školeniami</a>
        </div>
        <div className="n-sublinks">
          <a href="/pravny-zaklad#aml">Právny základ AML →</a>
          <a href="/som-povinna-osoba">Neviete, či ste povinná osoba? Urobte si test za minútu →</a>
        </div>
      </PageHero>
      <section style={{ paddingTop: 0 }}>
        <div className="n-wrap"><PartnerAmlNote on="aml" /></div>
      </section>
      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="Čo obsahuje" accent="AML záznam." side={<>Každý bod nájdete v zázname s odkazom na paragraf zákona. <a href="/ukazka-aml-zaznamu.pdf" target="_blank" rel="noreferrer">Pozrite si ukážku záznamu (PDF, 2 strany) ↗</a></>} />
          <div className="n-ruled">
            {CHECKS.map(([h, p], i) => <div key={h}><span className="num">{i + 1}</span><h3>{h}</h3><p>{p}</p></div>)}
          </div>
        </div>
      </section>
      <section style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <div className="n-split">
            <div className="n-now">
              <span className="n-eyebrow">Prečo práve teraz</span>
              <h3>Pravidlá sa sprísňujú – a kontrola sa pýta na záznamy.</h3>
              <div className="n-now-item">
                <div className="d"><b>1. 6. 2026</b><span className="st on">už platí</span></div>
                <p><b>Novela č. 73/2026 Z. z.</b> – povinné osoby evidujú aj <b>členov štatutárneho orgánu klienta</b>, konečného užívateľa výhod overujú <b>zo spoľahlivých zdrojov</b> (nielen z registra) a <b>registrujú sa v systéme goAML</b>.</p>
              </div>
              <div className="n-now-item">
                <div className="d"><b>10. 7. 2027</b><span className="st">blíži sa</span></div>
                <p>Starostlivosť sa v celej EÚ riadi priamo <b>nariadením (EÚ) 2024/1624 (AMLR)</b> – <b>rizikových klientov treba opätovne preveriť každý rok</b>.</p>
              </div>
            </div>
            <div>
              <span className="n-eyebrow" style={{ color: "var(--b-muted)" }}>Kto za čo zodpovedá</span>
              <p style={{ fontSize: 16, lineHeight: 1.55, margin: 0 }}>Za starostlivosť vo vzťahu ku klientovi zodpovedá podľa zákona vždy povinná osoba – to žiadna aplikácia nezmení. Preto robíme všetko okolo:</p>
              <ul style={{ fontSize: 16, lineHeight: 1.5, margin: "4px 0", paddingLeft: 20, display: "grid", gap: 6 }}>
                <li><b>Obozretne</b> preverí klienta v sankčných zoznamoch, zozname politicky exponovaných osôb, registri konečných užívateľov výhod a médiách, pripraví záznam s pečaťou a bezpečne ho uchová 5 rokov.</li>
                <li><b>Vy</b> overíte totožnosť klienta (osobne podľa dokladu alebo elektronickým podpisom), zadáte údaje, posúdite riziko a rozhodnete, či obchodný vzťah nadviažete.</li>
              </ul>
              <p style={{ fontSize: 15, lineHeight: 1.55, margin: 0, color: "var(--b-body)" }}>Program vlastnej činnosti (§ 20) si pripravíte podľa šablóny, hlásenie neobvyklej obchodnej operácie podáva povinná osoba. Pri zhode so sankčným zoznamom odporučíme právne posúdenie.</p>
            </div>
          </div>
        </div>
      </section>
      <section className="n-sec last">
        <div className="n-wrap">
          <SecHead title="Platíte" accent="za overenie." side="Jednorazové overenie bez zmluvy. Ak overujete pravidelne, vyjde vám lacnejšie AML balík od 29 € mesačne. Ceny sú bez DPH." />
          <PriceCards cta highlight="aml" />
          <div className="n-strip n-strip-prices">
            <div className="lead"><span className="n-eyebrow">Balíky na zmluvu</span><b>Pravidelné overovanie a <span style={{ whiteSpace: "nowrap" }}><Acc>program vlastnej činnosti.</Acc></span></b></div>
            <div className="pp"><span className="n-eyebrow">AML balík</span><span className="big">od 29 €</span><small>mesačne · 5 alebo 20 overení</small></div>
            <div className="pp gold"><span className="n-eyebrow">Program vlastnej činnosti</span><span className="big">199 €</span><small>jednorazovo · vyplnený údajmi vašej firmy</small></div>
            <a className="n-btn dark" href="/aml-baliky">AML balíky →</a>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
