import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { FAQ_ALL, FAQ_GROUPS } from "../components/site/faq";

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
      <SiteHeader />
      <main className="n-wrap n-faq-min">
        <h1>Časté otázky</h1>
        <p className="lead">Nenašli ste odpoveď? Pozrite <a href="/podpora">podporu</a> alebo nám napíšte cez <a href="/objednat">formulár</a>.</p>
        {FAQ_GROUPS.map((g) => (
          <section key={g.title}>
            <h2>{g.title}</h2>
            {g.items.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </section>
        ))}
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <SiteFooter />
    </div>
  );
}
