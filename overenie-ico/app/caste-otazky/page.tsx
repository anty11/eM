import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { FAQ_ALL, FAQ_GROUPS } from "../components/site/faq";
import { CtaBand, PageHero } from "../components/site/ui";

export const metadata: Metadata = {
  title: "Časté otázky",
  description: "Odpovede na časté otázky o preverení obchodných partnerov, protokole pre daňovú kontrolu, AML pre povinné osoby, cenách a ochrane údajov.",
};

export default function FaqPage() {
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ALL.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <div className="n-site">
      <SiteHeader active="faq" />
      <PageHero eyebrow="Časté otázky" title="Na čo sa" accent="najčastejšie pýtate." lead="Preverenie partnera, protokol pre daňovú kontrolu, AML pre povinné osoby, ceny aj ochrana údajov. Nenašli ste odpoveď? Napíšte nám cez objednávkový formulár." />
      <section style={{ paddingTop: 44 }} className="n-sec last">
        <div className="n-wrap n-faq">
          {FAQ_GROUPS.map((g) => (
            <div key={g.title} className="n-faq-group">
              <h2>{g.title}</h2>
              {g.items.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      </section>
      <CtaBand title="Jedno overenie" accent="alebo balík na zmluvu." text="Jednorazovo bez zmluvy, pri pravidelnom overovaní základný alebo rozšírený balík."
        primary={{ href: "/objednavka?plan=standard#objednavka", label: "Nezáväzná objednávka" }} secondary={{ href: "/objednavka", label: "Cenník →" }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <SiteFooter />
    </div>
  );
}
