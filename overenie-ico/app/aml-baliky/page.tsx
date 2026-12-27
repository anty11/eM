import type { Metadata } from "next";
import { FIRMS, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { Acc, PageHero, SecHead } from "../components/site/ui";

export const metadata: Metadata = {
  title: "AML balíky pre povinné osoby – program, školenia, preverenie klientov",
  description:
    "Kompletné AML pre účtovníkov, daňových poradcov, realitné kancelárie a ďalšie povinné osoby: program vlastnej činnosti, školenia, dotazník klienta, preverenie klientov, interné hlásenia a záznamy na 5 rokov. Cena na vyžiadanie.",
  alternates: { canonical: "/aml-baliky" },
};

const TIERS: { key: string; name: string; tag: string; lead: string; items: string[]; plus?: string; dark?: boolean }[] = [
  {
    key: "start",
    name: "AML Štart",
    tag: "pre menšie kancelárie",
    lead: "Všetko, čo zákon od povinnej osoby očakáva, v jednej aplikácii.",
    items: [
      "Program vlastnej činnosti podľa šablóny, vyplnený údajmi vašej firmy",
      "Určená osoba a zástupca, evidencia schválenia a verzií programu",
      "Podklady na ročné školenie zamestnancov a prezenčná listina",
      "Interné hlásenia neobvyklých obchodných operácií s dôverným prístupom",
      "Dotazník klienta vopred a AML preverenie klientov – sankcie, PEP, koneční užívatelia výhod, hodnotenie rizika",
      "Záznamy so SHA-256 pečaťou, uchovanie 5 rokov a automatické vymazanie po lehote",
    ],
  },
  {
    key: "standard",
    name: "AML Štandard",
    tag: "najčastejšia voľba",
    lead: "Pre kancelárie s viacerými zamestnancami a pravidelnými klientmi.",
    plus: "Všetko z balíka Štart a navyše:",
    items: [
      "Viac používateľov s rolami (správca, preverovateľ, len na čítanie) a voliteľné dvojstupňové overenie",
      "Preverenie obchodných partnerov v 21 registroch a zdrojoch s protokolom",
      "Strážca – opakovaná kontrola klientov a partnerov (dlžníci a sankcie denne, register mesačne)",
      "Upozornenia v aplikácii: školenie po termíne, klient na opätovné preverenie, chýbajúce doklady",
      "Aktualizácia šablóny programu na nariadenie (EÚ) 2024/1624 (AMLR) od 10. 7. 2027",
    ],
  },
  {
    key: "advokat",
    name: "AML s advokátom",
    tag: "s odborným dohľadom",
    lead: "Keď chcete mať program a postupy skontrolované advokátom.",
    plus: "Všetko z balíka Štandard a navyše:",
    items: [
      `Úprava programu vlastnej činnosti na mieru advokátskou kanceláriou (${FIRMS.urban.legal} alebo ${FIRMS.lexnera.legal})`,
      "Kontrola nastavenia hodnotenia rizika a postupov pred kontrolou Finančnej spravodajskej jednotky",
      "Prednostný kontakt na advokáta pri rizikovom klientovi alebo zhode so sankčným zoznamom",
    ],
    dark: true,
  },
];

export default function AmlPackagesPage() {
  return (
    <div className="n-site">
      <SiteHeader active="aml" />
      <PageHero eyebrow="AML balíky pre povinné osoby" title="Nielen overenie –" accent="celé AML v poriadku."
        lead="Program vlastnej činnosti, školenia, dotazník klienta, preverenie klientov, interné hlásenia a záznamy na 5 rokov. Pre účtovníkov, daňových poradcov, realitné kancelárie, audítorov a ďalšie povinné osoby podľa zákona č. 297/2008 Z. z.">
        <div className="n-actions" style={{ marginTop: 24 }}>
          <a className="n-btn" href="/objednavka?balik=aml#objednavka">Nezáväzná ponuka</a>
          <a className="n-btn ghost" href="/som-povinna-osoba">Som povinná osoba?</a>
        </div>
      </PageHero>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="Tri úrovne," accent="cena na vyžiadanie." side="Cenu pripravíme podľa počtu zamestnancov a klientov. Ceny sú bez DPH; komunikácia s advokátom nad rámec balíka sa účtuje podľa hodinovej sadzby advokáta." />
          <div className="aml-tiers">
            {TIERS.map((t) => (
              <article key={t.key} className={`aml-tier${t.dark ? " dark" : ""}`}>
                <span className="n-eyebrow">{t.tag}</span>
                <h3>{t.name}</h3>
                <p className="lead">{t.lead}</p>
                {t.plus && <p className="plus">{t.plus}</p>}
                <ul>{t.items.map((x) => <li key={x}>{x}</li>)}</ul>
                <a className={`n-btn${t.dark ? "" : " ghost"}`} href={`/objednavka?balik=aml-${t.key}#objednavka`}>Chcem ponuku →</a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="n-sec last">
        <div className="n-wrap">
          <div className="n-split">
            <div>
              <span className="n-eyebrow">Prečo teraz</span>
              <h2 className="n-h2 sm">AMLR mení pravidlá<br /><Acc>od 10. 7. 2027.</Acc></h2>
              <p>Starostlivosť o klienta sa v celej EÚ bude riadiť priamo nariadením (EÚ) 2024/1624. Program vlastnej činnosti treba aktualizovať a rizikových klientov preverovať opakovane – balík s ročnou aktualizáciou to vyrieši za vás.</p>
            </div>
            <div>
              <span className="n-eyebrow" style={{ color: "var(--b-muted)" }}>Dôležité</span>
              <p style={{ fontSize: 16, lineHeight: 1.55 }}>Aplikácia je nástroj a šablóny – za splnenie povinností, obsah programu a rozhodnutia o klientoch zodpovedá povinná osoba. Úpravu programu na mieru robí advokát (v balíku AML s advokátom alebo na objednávku).</p>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
