import type { Metadata } from "next";
import { FIRMS, OPERATOR, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { CtaBand, PageHero, SecHead } from "../components/site/ui";

export const metadata: Metadata = {
  title: "O nás a kontakt",
  description: "Kto stojí za Obozretne, s kým spolupracujeme a ako nás kontaktovať. Preverenie obchodných partnerov a AML overenie klientov s protokolom pre kontrolu.",
  alternates: { canonical: "/o-nas" },
};

/**
 * Tím a údaje prevádzkovateľa – texty v hranatých zátvorkách doplniť pred spustením (mená, funkcie, IČO, sídlo).
 * Fotografie len so súhlasom; bez nich sa ukážu iniciály.
 */
const TEAM: { name: string; role: string; text: string }[] = [
  { name: "[Meno Priezvisko]", role: "zakladateľka · obchod a klienti", text: "[Dve vety o skúsenostiach – napríklad prax s klientmi, ktorí riešili daňové kontroly a preverovanie dodávateľov.]" },
  { name: "[Meno Priezvisko]", role: "spoluzakladateľ · technológie a dáta", text: "[Dve vety o skúsenostiach – napríklad vývoj aplikácie a napojenie na verejné registre.]" },
];

const initials = (n: string) => (n.startsWith("[") ? "•" : n.split(" ").map((x) => x[0]).join("").slice(0, 2));

export default function AboutPage() {
  return (
    <div className="n-site">
      <SiteHeader active="about" />
      <PageHero eyebrow="O nás" title="Obozretnosť, ktorú" accent="viete preukázať."
        lead="Obozretne vzniklo z jednej opakovanej skúsenosti: pri daňovej kontrole sa podnikateľ nepýta len, s kým obchodoval, ale musí ukázať, čo o partnerovi vedel pred obchodom. Preverenie v registroch preto spájame s datovaným protokolom, ktorý si kontrolór overí sám." />

      <section className="n-sec" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <SecHead title="Kto za tým" accent="stojí." />
          <div className="n-about-team">
            {TEAM.map((t) => (
              <div key={t.role} className="n-about-person">
                <span className="n-about-ini" aria-hidden>{initials(t.name)}</span>
                <div>
                  <h3>{t.name}</h3>
                  <span className="n-eyebrow">{t.role}</span>
                  <p className="n-just">{t.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="S kým" accent="spolupracujeme." side="Metodiku preverenia a AML postupy pripravujeme s advokátskymi kanceláriami. Výstup aplikácie nie je právnou službou – pri rizikovom náleze vám odporučíme advokáta." />
          <div className="n-about-team">
            {Object.values(FIRMS).map((f) => (
              <div key={f.legal} className="n-about-person">
                <div>
                  <h3>{f.legal}</h3>
                  <span className="n-eyebrow">{f.tagline}</span>
                  <p className="n-just">{f.about}</p>
                  <a href={f.web} target="_blank" rel="noreferrer">{f.webLabel} ↗</a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="n-sec last">
        <div className="n-wrap">
          <SecHead title="Kontakt a" accent="prevádzkovateľ." />
          <div className="n-about-contact">
            <div><span className="n-eyebrow">E-mail</span><a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></div>
            <div><span className="n-eyebrow">Podpora</span><span>e-mailom, pracovné dni 8:00–17:00</span><small><a href="/podpora">Ako nás kontaktovať</a></small></div>
            <div><span className="n-eyebrow">Prevádzkovateľ</span><span>{OPERATOR.name}</span><small>{OPERATOR.nameNote}</small></div>
            <div><span className="n-eyebrow">Sídlo a IČO</span><span>{OPERATOR.address || "[sídlo]"} · IČO [doplní sa]</span></div>
          </div>
          <p className="n-note">Odpovedáme v pracovné dni, najneskôr nasledujúci pracovný deň. Ak ste klient a register v aplikácii neodpovedá, napíšte nám s predmetom „Výpadok registra“ a overenie dokončíme. Ak sa vás týka výstup aplikácie, postup je na stránke <a href="/oprava-udajov">Oprava údajov</a>.</p>
        </div>
      </section>

      <CtaBand title="Vyskúšajte to na" accent="svojom partnerovi." text="Zadajte IČO a pozrite si náhľad zadarmo. Jednorazové overenie bez zmluvy od 9,90 €." primary={{ href: "/objednat", label: "Objednať overenie" }} secondary={{ href: "/ukazka-protokolu.pdf", label: "Ukážka protokolu (PDF)" }} />
      <SiteFooter />
    </div>
  );
}
