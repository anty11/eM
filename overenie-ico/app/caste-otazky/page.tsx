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
        <span className="n-eyebrow">Pomoc</span>
        <h1>Časté <span className="n-acc">otázky.</span></h1>
        <p className="lead">Nenašli ste odpoveď? Pozrite <a href="/podpora">podporu</a> alebo nám napíšte na <a href="mailto:info@obozretne.sk">info@obozretne.sk</a>.</p>
        <nav className="n-faq-nav" aria-label="Témy">
          {FAQ_GROUPS.map((g, i) => <a key={g.title} href={`#t${i + 1}`}>{g.title}<span>{g.items.length}</span></a>)}
        </nav>
        {FAQ_GROUPS.map((g, i) => (
          <section key={g.title} id={`t${i + 1}`}>
            <h2><span className="no">{String(i + 1).padStart(2, "0")}</span>{g.title}</h2>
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
