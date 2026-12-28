import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../components/site/SiteShell";
import { CtaBand, PageHero, SecHead } from "../../components/site/ui";
import { INDUSTRIES, industry } from "../../components/site/industries";

export const dynamicParams = false;
export function generateStaticParams() {
  return INDUSTRIES.map((i) => ({ odvetvie: i.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ odvetvie: string }> }): Promise<Metadata> {
  const i = industry((await params).odvetvie);
  if (!i) return {};
  return { title: `${i.name} – Obozretne`, description: i.meta, alternates: { canonical: `/pre/${i.slug}` } };
}

/** Stránka pre odvetvie (účtovníci, advokáti, realitky, stavebníctvo). */
export default async function IndustryPage({ params }: { params: Promise<{ odvetvie: string }> }) {
  const i = industry((await params).odvetvie);
  if (!i) notFound();
  return (
    <div className="n-site">
      <SiteHeader active="who" />
      <PageHero eyebrow={i.name} title={i.title} accent={i.accent} lead={i.lead} />
      <section className="n-sec" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <SecHead title="S čím" accent="pomáhame." side={i.aml ? `Povinná osoba podľa ${i.aml} zákona č. 297/2008 Z. z.` : "Preverenie partnera pred podpisom zmluvy."} />
          <div className="n-ruled">
            {i.pains.map((p, k) => <div key={p.title}><span className="num">{k + 1}</span><h3>{p.title}</h3><p>{p.text}</p></div>)}
          </div>
        </div>
      </section>
      <section className="n-sec">
        <div className="n-wrap n-split-plain">
          <div>
            <SecHead title="Čo dostanete" accent="v aplikácii." />
            <ul className="n-checks">{i.does.map((d) => <li key={d}>{d}</li>)}</ul>
          </div>
          <div className="n-plan-tip">
            <span className="n-eyebrow">Odporúčaný balík</span>
            <h3>{i.plan.name}</h3>
            <p>{i.plan.text}</p>
            <a className="n-btn" href={i.plan.href}>Vybrať balík →</a>
            <a className="n-link" href="/ukazka-protokolu.pdf" target="_blank" rel="noreferrer">Ukážka protokolu (PDF) ↗</a>
          </div>
        </div>
      </section>
      <section className="n-sec last">
        <div className="n-wrap">
          <SecHead title="Časté" accent="otázky." />
          <div className="n-faq-min" style={{ padding: 0 }}>
            {i.faq.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
        </div>
      </section>
      <CtaBand title="Vyskúšajte to na" accent="prvom prípade." text="Jednorazové overenie bez zmluvy – AML za 9,90 €, preverenie partnera za 14,90 €." primary={{ href: i.aml ? "/objednat?druh=aml" : "/objednat?druh=partner", label: i.aml ? "Overiť klienta" : "Preveriť partnera" }} secondary={{ href: "/poradna", label: "Poradňa" }} />
      <SiteFooter />
    </div>
  );
}
