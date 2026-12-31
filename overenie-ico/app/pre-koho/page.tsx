import type { Metadata } from "next";
import { INDUSTRIES } from "../components/site/industries";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { AUDIENCES } from "../components/site/content";
import { CtaBand, PageHero, SecHead, WhyBuy } from "../components/site/ui";

export const metadata: Metadata = {
  title: "Pre koho",
  description: "Pre každú firmu, ktorá nakupuje alebo predáva: nový dodávateľ, odberateľ na faktúru, AML klient, pravidelná kontrola stálych partnerov, daňová kontrola.",
};

const AML = { title: "AML klient", text: "Účtovník, daňový poradca, realitná kancelária alebo advokát pred prijatím klienta.", more: "Sankčné zoznamy, politicky exponované osoby, koneční užívatelia výhod a hodnotenie rizika v jednom zázname, ktorý si uložíte do spisu klienta." };

export default function WhoPage() {
  const list = [...AUDIENCES.slice(0, 2), AML, ...AUDIENCES.slice(2)];
  return (
    <div className="n-site">
      <SiteHeader active="who" />
      <PageHero eyebrow="Pre koho" title="Pre každú firmu, ktorá" accent="nakupuje alebo predáva."
        lead="Od prvej objednávky u nového dodávateľa po pravidelnú kontrolu stálych partnerov – a pre deň, keď príde správca dane s otázkou, čo ste o partnerovi vedeli." />
      <section style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          {list.map((a, i) => (
            <div key={a.title} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: "12px 48px", padding: "26px 0", borderTop: "1px solid var(--b-ink)", alignItems: "start" }}>
              <div style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
                <span className="n-eyebrow" style={{ fontSize: 14 }}>{String(i + 1).padStart(2, "0")}</span>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <h3 style={{ fontSize: 26, letterSpacing: "-0.03em", lineHeight: 1.05 }}>{a.title}</h3>
                  <p className="n-just" style={{ margin: 0, fontSize: 16, fontWeight: 600, lineHeight: 1.45 }}>{a.text}</p>
                </div>
              </div>
              <p className="n-just" style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "var(--b-body)" }}>{a.more}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="n-sec">
        <div className="n-wrap n-story">
          <div>
            <span className="n-eyebrow">Ilustračný príklad · nie skutočný prípad</span>
            <h2 className="n-h2 sm">Faktúra za 90 000 €, <span className="n-acc">DPH 18 000 €.</span></h2>
            <ol className="n-story-steps">
              <li><b>Deň obchodu</b><span>Stavebná firma si objedná práce u nového subdodávateľa a odpočíta si DPH z faktúry.</span></li>
              <li><b>O pol roka</b><span>Subdodávateľ daň nezaplatí a zanikne.</span></li>
              <li><b>Daňová kontrola</b><span>Správca dane sa pýta, čo firma o partnerovi vedela v deň obchodu. Bez záznamov sa jej postup preukazuje ťažšie a môže hroziť odopretie odpočtu alebo ručenie za nezaplatenú DPH (§ 69 ods. 13 zákona o DPH).</span></li>
            </ol>
            <p className="n-story-out"><b>S protokolom z dňa obchodu</b> firma vie doložiť, čo o partnerovi zistila – napríklad že v tom čase nebol v zozname dlžníkov ani v konkurze, mal platnú registráciu DPH a zverejnený účet. Je to jeden z podkladov, výsledok kontroly závisí od všetkých okolností obchodu.</p>
          </div>
          <aside>
            <span className="n-eyebrow">Kedy Obozretne nepotrebujete</span>
            <p>Ak s partnerom obchodujete roky, poznáte ho a nemáte povinnosti podľa AML zákona, balík nepotrebujete – stačí raz za čas jednorazové preverenie za 14,90 €.</p>
            <p>Fyzické osoby na súkromné účely (nájomník, sused, nový partner) preverovať nesmiete – AML overenie fyzickej osoby je len pre povinné osoby a súvisí s obchodom.</p>
          </aside>
        </div>
      </section>
      <section style={{ paddingTop: 64 }}>
        <div className="n-wrap">
          <div className="n-chooser">
            <h2 className="n-h2 sm">Podrobne <span className="n-acc">pre vaše odvetvie.</span></h2>
            <div className="grid">
              {INDUSTRIES.map((i) => (
                <a key={i.slug} href={`/pre/${i.slug}`} className="card"><span className="n-eyebrow">{i.aml ? `AML · ${i.aml}` : "Preverenie partnera"}</span><h3>{i.name}</h3><p>{i.lead.split(". ")[0]}.</p><span className="go">Viac →</span></a>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section style={{ paddingTop: 24 }}>
        <div className="n-wrap">
          <p className="n-note" style={{ marginTop: 0 }}>Overenie robí vaša firma sama cez poverených zamestnancov – náležitá starostlivosť sa nedá delegovať. Pri rizikovom náleze má Balík Premium prednostný kontakt na advokáta (účtuje sa osobitne).</p>
        </div>
      </section>
      <section className="n-sec last">
        <div className="n-wrap">
          <SecHead title="Prečo sa to" accent="oplatí." />
          <WhyBuy compact />
        </div>
      </section>
      <CtaBand title="Jedno overenie" accent="alebo balík na zmluvu." text="Jednorazové overenie za pár eur bez zmluvy. Ak overujete pravidelne, vyjde vám lacnejšie balík od 39 € mesačne."
        primary={{ href: "/objednavka", label: "Cenník a objednávka" }} secondary={{ href: "/pravny-zaklad", label: "Právny základ →" }} />
      <SiteFooter />
    </div>
  );
}
