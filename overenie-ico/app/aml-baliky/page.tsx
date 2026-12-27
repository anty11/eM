import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { Acc, PageHero, SecHead } from "../components/site/ui";

export const metadata: Metadata = {
  title: "AML balíky pre povinné osoby – program, školenia, preverenie klientov",
  description:
    "Kompletné AML pre účtovníkov, daňových poradcov, realitné kancelárie a ďalšie povinné osoby: program vlastnej činnosti, školenia, dotazník klienta, preverenie klientov, interné hlásenia a záznamy na 5 rokov. AML od 29 € mesačne, program vlastnej činnosti 199 € jednorazovo.",
  alternates: { canonical: "/aml-baliky" },
};

const CARDS: { key: string; name: string; price: string; lead: string; items: string[]; href: string; dark?: boolean }[] = [
  {
    key: "aml-5",
    name: "AML 5",
    price: "29 € mesačne",
    lead: "Pre menšie kancelárie, ktoré prijímajú pár klientov mesačne.",
    items: ["5 AML overení mesačne, 2 používatelia", "Dotazník klienta vopred, sankcie, PEP, koneční užívatelia výhod, hodnotenie rizika", "Záznamy so SHA-256 pečaťou na 5 rokov, evidencia interných hlásení a školení"],
    href: "/objednavka?plan=aml&variant=aml-5#objednavka",
  },
  {
    key: "aml-20",
    name: "AML 20",
    price: "49 € mesačne",
    lead: "Pre kancelárie s pravidelným prílevom klientov.",
    items: ["20 AML overení mesačne, 2 používatelia", "Všetko z AML 5", "AML overenie nad limit 1,90 €"],
    href: "/objednavka?plan=aml&variant=aml-20#objednavka",
    dark: true,
  },
  {
    key: "aml-docs",
    name: "AML podklady",
    price: "199 € jednorazovo",
    lead: "Keď ešte nemáte program vlastnej činnosti.",
    items: ["Program vlastnej činnosti podľa šablóny vyplnený údajmi vašej firmy", "Hodnotenie rizík, určená osoba, schválenie a verzie v aplikácii", "Aktualizácia pri zmene zákona v rámci AML predplatného"],
    href: "/objednavka?plan=aml&variant=aml-docs#objednavka",
  },
];

export default function AmlPackagesPage() {
  return (
    <div className="n-site">
      <SiteHeader active="aml" />
      <PageHero eyebrow="AML balíky pre povinné osoby" title="Nielen overenie –" accent="celé AML v poriadku."
        lead="Program vlastnej činnosti, školenia, dotazník klienta, preverenie klientov, interné hlásenia a záznamy na 5 rokov. Pre účtovníkov, daňových poradcov, realitné kancelárie, audítorov a ďalšie povinné osoby podľa zákona č. 297/2008 Z. z.">
        <div className="n-actions" style={{ marginTop: 24 }}>
          <a className="n-btn" href="/objednavka?plan=aml#objednavka">Objednať AML</a>
          <a className="n-btn ghost" href="/som-povinna-osoba">Som povinná osoba?</a>
        </div>
      </PageHero>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="AML od" accent="29 € mesačne." side="Overovanie klientov mesačne, program vlastnej činnosti jednorazovo. K balíku Štart alebo Pro pridáte AML za 39 € mesačne; v balíku Premium je AML aj s podkladmi v cene. Ceny bez DPH." />
          <div className="aml-tiers">
            {CARDS.map((t) => (
              <article key={t.key} className={`aml-tier${t.dark ? " dark" : ""}`}>
                <span className="n-eyebrow">{t.price}</span>
                <h3>{t.name}</h3>
                <p className="lead">{t.lead}</p>
                <ul>{t.items.map((x) => <li key={x}>{x}</li>)}</ul>
                <a className={`n-btn${t.dark ? "" : " ghost"}`} href={t.href}>Objednať →</a>
              </article>
            ))}
          </div>
          <p className="n-note" style={{ marginTop: 18 }}>
            Školenie AML s právnikom (60 minút, vo firme alebo online) od 199 €, bez balíka 399 € – môže slúžiť ako ročná odborná príprava zamestnancov.{" "}
            <a href="/objednavka#skolenia">Školenia →</a> · <a href="/objednavka#balik">Balíky preverenia partnerov →</a>
          </p>
        </div>
      </section>

      <section className="n-sec last">
        <div className="n-wrap">
          <div className="n-split">
            <div>
              <span className="n-eyebrow">Prečo teraz</span>
              <h2 className="n-h2 sm">AMLR mení pravidlá<br /><Acc>od 10. 7. 2027.</Acc></h2>
              <p>Starostlivosť o klienta sa v celej EÚ bude riadiť priamo nariadením (EÚ) 2024/1624. Program vlastnej činnosti treba aktualizovať a rizikových klientov preverovať opakovane – s AML predplatným program aktualizujeme za vás.</p>
            </div>
            <div>
              <span className="n-eyebrow" style={{ color: "var(--b-muted)" }}>Dôležité</span>
              <p style={{ fontSize: 16, lineHeight: 1.55 }}>Aplikácia je nástroj a šablóny – za splnenie povinností, obsah programu a rozhodnutia o klientoch zodpovedá povinná osoba. V prípade potreby program právne prispôsobia advokáti podľa svojej hodinovej sadzby.</p>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
