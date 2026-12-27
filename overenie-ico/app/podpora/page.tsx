import type { Metadata } from "next";
import { OPERATOR, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { PageHero } from "../components/site/ui";

export const metadata: Metadata = {
  title: "Podpora – ako nás kontaktovať",
  description: "Podpora Obozretne e-mailom v pracovné dni. Čo robiť, keď register neodpovedá, a kam písať s otázkou k prevereniu alebo AML.",
  alternates: { canonical: "/podpora" },
};

/** Podpora: e-mail (bez telefónu), pracovná doba, výpadok registra. */
export default function SupportPage() {
  const mail = OPERATOR.email;
  return (
    <div className="n-site">
      <SiteHeader />
      <PageHero eyebrow="Podpora" title="Napíšte nám," accent="ozveme sa." lead={`Podporu poskytujeme e-mailom na ${mail} v pracovné dni od 8:00 do 17:00. Odpovedáme najneskôr nasledujúci pracovný deň.`} />
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <article className="n-article" style={{ maxWidth: 760 }}>
            <h2>Register neodpovedá</h2>
            <p>
              Aplikácia sa pri výpadku registra pokúsi o zálohu a pri výsledku uvedie, z akého dňa je posledný záznam. Ak výsledok chýba alebo vám
              nestačí, napíšte na <a href={`mailto:${mail}?subject=Výpadok registra`}>{mail}</a> s predmetom „Výpadok registra“ a uveďte IČO a názov registra.
              Overenie dokončíme a doplníme do protokolu. Stav zdrojov kontrolujeme každý deň o 6:00 ráno.
            </p>
            <h2>Otázka k prevereniu alebo AML</h2>
            <p>
              Postup krok za krokom je v návodoch <a href="/navod-preverenie-partnera.pdf" target="_blank" rel="noreferrer">Preverenie partnera (PDF)</a> a{" "}
              <a href="/navod-aml-overenie.pdf" target="_blank" rel="noreferrer">AML overenie (PDF)</a>, pri každom poli v aplikácii je aj vysvetlivka „i“.
              Ak si neviete rady, napíšte nám – pri otázke uveďte IČO alebo číslo záznamu (nie osobné údaje klienta).
            </p>
            <h2>Faktúra, balík, používatelia</h2>
            <p>Zmenu balíka, pridanie používateľa alebo kópiu faktúry vybavíme e-mailom. Stav balíka a čerpanie vidíte v aplikácii v časti Účet.</p>
            <h2>Týka sa vás výstup Obozretne?</h2>
            <p>Ak ste firma alebo osoba, ktorej sa protokol týka, a záznam považujete za nesprávny, postup je na stránke <a href="/oprava-udajov">Oprava údajov</a>.</p>
          </article>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
