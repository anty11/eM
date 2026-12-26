import type { Metadata } from "next";
import { FIRMS, SiteFooter, SiteHeader } from "./components/site/SiteShell";
import { Acc, Kicker, PriceCards, ProtocolPreview, SecHead, WhyBuy } from "./components/site/ui";
import { ListsUpdated, WatchDemo } from "./components/site/live";
import { HowVideo, hasHowVideo } from "./components/site/HowVideo";
import { FAQ_HOME } from "./components/site/faq";

export const metadata: Metadata = {
  title: "Obozretne – overenie dodávateľa, odberateľa a AML klienta podľa IČO",
  description:
    "Pred podpisom overte dlhy, exekúcie, sankcie, konkurzy a PEP. Sedemnásť registrov, sankčné zoznamy EÚ, OSN, USA a UK a médiá v jednom výsledku so skóre a protokolom s pečaťou. Odborná záštita URBAN & PARTNERS s.r.o. a LEXNERA Legal s.r.o.",
  alternates: { canonical: "/" },
};

const WORDS = ["dlhy.", "exekúcie.", "sankcie.", "konkurzy.", "PEP."];

export default function Home() {
  return (
    <div className="n-site">
      <SiteHeader active="home" />

      <section className="n-hero">
        <div className="n-wrap">
          <Kicker left="Preverenie partnera a AML · pripravené na AMLR 2027" right={<ListsUpdated />} />
          <div className="n-hero-grid">
            <div className="n-hero-left">
              <h1 className="n-h1">
                Pred podpisom<br />overte{" "}
                <span className="n-rot n-acc" aria-label={WORDS.join(" ")}>
                  <span aria-hidden>{WORDS.map((w) => <span key={w}>{w}</span>)}</span>
                </span>
              </h1>
              <p>Jedno zadanie IČO alebo mena. Sedemnásť registrov, sankčné zoznamy, PEP a médiá. Výsledok so skóre, ktorý obstojí pri kontrole – zapečatený odtlačkom SHA-256.</p>
              <form className="n-search" action="/objednavka" method="get">
                <input type="hidden" name="plan" value="jednorazove" />
                <label className="n-sr" htmlFor="home-q">IČO alebo názov firmy</label>
                <input id="home-q" name="ciel" placeholder="IČO alebo názov firmy" autoComplete="off" />
                <button type="submit">Preveriť</button>
              </form>
              <div className="n-search-note">Jednorazové overenie bez zmluvy od 9,90 €. Klienti s balíkom preverujú v <a href="/login">klientskej sekcii</a>.</div>
              <ul className="n-stats">
                <li><b>17</b><span>registrov</span></li>
                <li><b>20&nbsp;s</b><span>do výsledku</span></li>
                <li><b>5&nbsp;r.</b><span>archív záznamov</span></li>
              </ul>
              <div className="n-endorse">
                <span className="n-eyebrow">Odborná záštita</span>
                <p>Metodiku preverenia a AML postupy pripravujú v spolupráci advokátske kancelárie <b>{FIRMS.urban.legal}</b> a <b>{FIRMS.lexnera.legal}</b></p>
              </div>
            </div>
            <ProtocolPreview />
          </div>
        </div>
      </section>

      <section className="n-dark">
        <div className="n-wrap" style={{ padding: "64px 32px" }}>
          <h2 className="n-h2" style={{ fontSize: "clamp(40px, 5vw, 76px)", marginBottom: 40 }}>Vieme, s kým<br /><Acc light>podpisujete.</Acc></h2>
          <div className="n-cols3">
            <div><span className="no">01</span><h3>Partner</h3><p>Dlhy, DPH, závierky, konkurzy, exekúcie, Obchodný vestník. Skóre a kľúčové otázky.</p></div>
            <div><span className="no">02</span><h3>AML klient</h3><p>Sankcie, PEP, koneční užívatelia výhod, médiá a hodnotenie rizika podľa § 10 – § 12 zákona č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti.</p></div>
            <div><span className="no">03</span><h3>Dôkaz</h3><p>Protokol s pečaťou SHA-256 a archív na 5 rokov – pre kontrolu Finančnej správy aj FSJ.</p></div>
          </div>
        </div>
      </section>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="Prečo si" accent="preveriť partnera." side="Jedno zlé rozhodnutie o partnerovi stojí viac než roky preverovania. Čo získate:" />
          <WhyBuy />
        </div>
      </section>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="Ako to" accent="funguje." side="Bez inštalácie a bez školenia. Prvé preverenie zvládnete skôr, ako dočítate túto stránku." />
          <div className="n-ruled">
            <div><span className="num">1</span><h3>Zadáte IČO alebo meno</h3><p>Firmu nájdete už pri písaní názvu. Pri AML preverení zadáte aj fyzickú osobu s dátumom narodenia.</p></div>
            <div><span className="num">2</span><h3>Overíme všetky zdroje naraz</h3><p>Obchodný register, dane, poisťovne, konkurzy, závierky, sankčné zoznamy, PEP a médiá – súbežne, za pár sekúnd.</p></div>
            <div><span className="num">3</span><h3>Rozhodnete s protokolom</h3><p>Skóre, jasné odporúčanie a protokol s pečaťou SHA-256, ktorý uložíte k zmluve alebo do AML spisu.</p></div>
          </div>
        </div>
      </section>

      <section style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <div className="n-split">
            <div>
              <span className="n-eyebrow">§ Pre povinné osoby podľa zákona č. 297/2008 Z. z.</span>
              <h2 className="n-h2 sm">AML záznam<br /><Acc>bez tabuliek.</Acc></h2>
              <p>Identifikácia klienta, koneční užívatelia výhod, sankcie, PEP, negatívne správy a hodnotenie rizika v jednom zázname, ktorý obstojí pri kontrole FSJ.</p>
              <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}><a className="n-btn" href="/aml">AML overenie – od 9,90 €</a><a href="/som-povinna-osoba" style={{ fontWeight: 600 }}>Som povinná osoba? Test za minútu →</a></div>
            </div>
            <div style={{ gap: 0 }}>
              <div className="n-kv"><span>Identifikácia a overenie klienta</span><b>§ 10 zák. č. 297/2008</b></div>
              <div className="n-kv"><span>Koneční užívatelia výhod a vlastnícka štruktúra</span><b>RPVS · ORSR</b></div>
              <div className="n-kv"><span>Sankčné zoznamy</span><b>EÚ · OSN · OFAC · UK</b></div>
              <div className="n-kv"><span>Politicky exponované osoby</span><b>denne obnovované</b></div>
              <div className="n-kv"><span>Negatívne správy v médiách</span><b>10 rokov</b></div>
              <div className="n-kv" style={{ alignItems: "center" }}><span style={{ fontWeight: 700, color: "var(--b-ink)" }}>Hodnotenie rizika</span><span className="n-pill ok">Nízke · kontrola o 5 rokov</span></div>
            </div>
          </div>
        </div>
      </section>

      <section style={{ paddingTop: 24 }}>
        <div className="n-wrap"><WatchDemo /></div>
      </section>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="Cena za" accent="jedno overenie." side="Jednotlivé overenie bez zmluvy. Pri pravidelnom overovaní balík na zmluvu. Ceny sú bez DPH." />
          <PriceCards cta />
          <div className="n-strip">
            <div><span className="n-eyebrow">Balíky na zmluvu</span><b>Pravidelne overujete? Základný alebo rozšírený balík vrátane AML – cena na vyžiadanie.</b></div>
            <a className="n-btn dark" href="/objednavka?plan=standard#objednavka">Nezáväzná objednávka balíka →</a>
          </div>
        </div>
      </section>

      <section className={hasHowVideo() ? "n-sec" : "n-sec last"}>
        <div className="n-wrap">
          <SecHead title="Časté" accent="otázky." side="Krátke odpovede na to, na čo sa klienti pýtajú najčastejšie." />
          <div className="n-faq">
            <div className="n-faq-group">
              {FAQ_HOME.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
          <div className="n-faq-more"><a className="n-btn ghost" href="/caste-otazky">Všetky otázky a odpovede →</a></div>
        </div>
      </section>

      <HowVideo />
      <SiteFooter />
    </div>
  );
}
