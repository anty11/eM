import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { PageHero } from "../components/site/ui";
import Newsletter from "../components/site/Newsletter";
import { ARTICLES } from "../components/site/articles";

export const metadata: Metadata = {
  title: "Poradňa – preverenie partnerov, DPH a AML",
  description: "Krátke články o tom, ako overiť dodávateľa, kedy ručíte za DPH, aké AML povinnosti má účtovník a čo prinesie AMLR od 10. 7. 2027.",
  alternates: { canonical: "/poradna" },
};

const d = (iso: string) => new Date(iso).toLocaleDateString("sk-SK");

export default function Advice() {
  return (
    <div className="n-site">
      <SiteHeader />
      <PageHero eyebrow="Poradňa" title="Obozretne" accent="v praxi." lead="Krátke články o preverovaní partnerov, ručení za DPH a AML. Zrozumiteľne, so zdrojmi a bez právnických kľučiek." />
      <section className="n-sec" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <div className="n-articles">
            {ARTICLES.map((a) => (
              <a key={a.slug} href={`/poradna/${a.slug}`} className="card">
                <span className="n-eyebrow">{a.tag} · {a.minutes} min čítania</span>
                <h2>{a.title}</h2>
                <p>{a.lead}</p>
                <span className="go">Čítať →</span>
                <small>{d(a.date)}</small>
              </a>
            ))}
          </div>
        </div>
      </section>
      <section className="n-sec last"><div className="n-wrap"><Newsletter source="poradňa" title="Nové články e-mailom" /></div></section>
      <SiteFooter />
    </div>
  );
}
