import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../components/site/SiteShell";
import { PageHero } from "../../components/site/ui";
import Newsletter from "../../components/site/Newsletter";
import { ARTICLES, article } from "../../components/site/articles";

export const dynamicParams = false;
export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = article((await params).slug);
  if (!a) return {};
  return { title: a.title, description: a.lead, alternates: { canonical: `/poradna/${a.slug}` }, openGraph: { title: a.title, description: a.lead, type: "article" } };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = article((await params).slug);
  if (!a) notFound();
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.lead, datePublished: a.date, author: { "@type": "Organization", name: "Obozretne" }, publisher: { "@type": "Organization", name: "Obozretne" } };
  // nadpis na dva riadky – druhá polovica kurzívou ako na ostatných stránkach
  const w = a.title.split(" ");
  const k = Math.ceil(w.length / 2);
  const others = ARTICLES.filter((x) => x.slug !== a.slug).slice(0, 3);
  return (
    <div className="n-site">
      <SiteHeader />
      <PageHero eyebrow={`Poradňa · ${a.tag} · ${a.minutes} min`} title={w.slice(0, k).join(" ")} accent={w.slice(k).join(" ")} lead={a.lead} />
      <section className="n-sec" style={{ paddingTop: 36 }}>
        <div className="n-wrap">
          <article className="n-article" style={{ maxWidth: 760 }}>
            {a.body.map((b, i) => ("h" in b ? <h2 key={i}>{b.h}</h2> : "ul" in b ? <ul key={i}>{b.ul.map((x) => <li key={x}>{x}</li>)}</ul> : <p key={i}>{b.p}</p>))}
            <p style={{ marginTop: 28 }}><a className="n-btn" href={a.cta.href}>{a.cta.label} →</a></p>
            <p className="n-note">Publikované {new Date(a.date).toLocaleDateString("sk-SK")}. Text je informatívny a nenahrádza právne ani daňové poradenstvo.</p>
          </article>
        </div>
      </section>
      <section className="n-sec">
        <div className="n-wrap">
          <div className="n-articles">
            {others.map((o) => (
              <a key={o.slug} href={`/poradna/${o.slug}`} className="card"><span className="n-eyebrow">{o.tag}</span><h2>{o.title}</h2><span className="go">Čítať →</span></a>
            ))}
          </div>
        </div>
      </section>
      <section className="n-sec last"><div className="n-wrap"><Newsletter source="poradňa" title="Nové články e-mailom" /></div></section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <SiteFooter />
    </div>
  );
}
