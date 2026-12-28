import type { Metadata } from "next";
import Newsletter from "../components/site/Newsletter";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { PageHero } from "../components/site/ui";
import ObligedTest from "./ObligedTest";

export const metadata: Metadata = {
  title: "Som povinná osoba podľa AML zákona? – test",
  description:
    "Krátky test podľa § 5 zákona č. 297/2008 Z. z.: účtovník, daňový poradca, realitná kancelária, advokát, obchod s hotovosťou nad 10 000 € a ďalší. Čo z toho vyplýva a ako si splniť povinnosti.",
  alternates: { canonical: "/som-povinna-osoba" },
};

export default function ObligedPage() {
  return (
    <div className="n-site">
      <SiteHeader />
      <PageHero eyebrow="§ 5 zákona č. 297/2008 Z. z." title="Som povinná" accent="osoba?"
        lead="Zakliknite, čomu sa vaša firma venuje. Za minútu uvidíte, či sa na vás pravdepodobne vzťahuje zákon o ochrane pred legalizáciou príjmov z trestnej činnosti a čo z toho vyplýva." />
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <ObligedTest />
          <div style={{ marginTop: 48 }}><Newsletter source="test povinnej osoby" title="Upozorníme vás na zmeny v AML" /></div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
