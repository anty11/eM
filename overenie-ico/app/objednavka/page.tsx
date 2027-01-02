"use client";

import { useEffect, useState } from "react";
import PlanAdvisor from "../components/site/PlanAdvisor";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { ADDONS, AML_PLANS, TIERS, TRAININGS, eur } from "../components/site/pricing";
import { Acc, Kicker, PriceCards, SecHead } from "../components/site/ui";
import { ListsUpdated } from "../components/site/live";

const e0 = (n: number) => `${n.toLocaleString("sk-SK")} €`;

/** Cenník: jednorazové overenia, balíky, AML, školenia; objednávka je na samostatnej stránke /objednat. */
export default function PricingPage() {
  const [startVariant, setStartVariant] = useState(0);
  // staršie odkazy s objednávkou v adrese (/objednavka?plan=…, ?druh=…, ?ciel=…, ?balik=…) → formulár na /objednat
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (["plan", "druh", "ciel", "balik", "variant", "skolenie"].some((k) => q.has(k))) location.replace(`/objednat${location.search}`);
    else if (location.hash === "#objednavka") location.replace("/objednat");
  }, []);

  return (
    <div className="n-site">
      <SiteHeader active="order" />
      <section className="n-hero">
        <div className="n-wrap">
          <Kicker left="Cenník a objednávka" right={<ListsUpdated />} />
          <h1 className="n-h1 mid">Jedno overenie<br /><Acc>alebo celý tím.</Acc></h1>
          <p className="n-lead" style={{ marginTop: 20 }}>Jednorazové overenie bez zmluvy. Ak overujete pravidelne, vyjde vám lacnejšie balík na zmluvu – od 39 € mesačne, AML od 29 € mesačne. Neviete si vybrať? Pripravíme vám balík na mieru.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
            <a className="n-btn" href="#balik">Vybrať balík →</a>
            <a className="n-btn ghost" href="/objednat?plan=namieru">Balík na mieru</a>
          </div>
        </div>
      </section>

      <section style={{ paddingTop: 44 }} id="poradca">
        <div className="n-wrap">
          <SecHead title="Ktorý balík" accent="potrebujem?" side="Tri otázky a hneď uvidíte, či sa vám oplatí jednorazové overenie alebo balík – aj s cenou." />
          <PlanAdvisor />
        </div>
      </section>

      <section style={{ paddingTop: 44 }} id="jednorazovo">
        <div className="n-wrap">
          <SecHead title="Jednorazové" accent="overenie." side="Bez zmluvy – platíte len za jedno overenie. Po zaplatení dostanete kód do klientskej sekcie, overenie vyplníte sami a výsledok máte hneď. Platí 30 dní. Ceny bez DPH." />
          <PriceCards cta />
          <p className="n-note" style={{ marginTop: 14 }}>Cenu jednorazového overenia odpočítame z prvej faktúry, ak do 30 dní objednáte balík.</p>
        </div>
      </section>

      <section className="n-sec n-compact" id="balik">
        <div className="n-wrap">
          <SecHead title="Balíky overení" accent="na zmluvu." side="Všetky balíky preverujú všetkých 21 registrov a zdrojov – líšia sa objemom a funkciami. Ceny mesačne bez DPH." />
          <div className="n-pkgs n-pkgs3 n-pkgs4">
            {TIERS.map((t) => {
              const v = t.key === "start" ? t.variants[startVariant] : t.variants[0];
              const dark = t.key === "pro";
              return (
                <div key={t.key} className={dark ? "ext" : undefined}>
                  {dark && <span className="n-pkg-badge">Najčastejšia voľba</span>}
                  <div className="t"><h3>Balík {t.name}</h3></div>
                  <div className="n-pkg-price"><b>{t.key === "premium" ? `od ${e0(v.price)}` : e0(v.price)}</b><span> / mesiac</span></div>
                  {t.key === "premium" && <small className="n-pkg-meta n-pkg-quote">konečná cena podľa vašich požiadaviek – pripravíme ponuku</small>}
                  {t.key === "start" && (
                    <div className="n-pkg-variants" role="group" aria-label="Počet preverení mesačne">
                      {t.variants.map((x, i) => (
                        <button key={String(x.checks)} type="button" className={i === startVariant ? "on" : undefined} onClick={() => setStartVariant(i)}>{x.checks} preverení</button>
                      ))}
                    </div>
                  )}
                  <small className="n-pkg-meta">
                    {v.checks === "neobmedzene" ? "neobmedzene preverení" : `${v.checks} preverení mesačne`} · {t.users} {t.users < 5 ? "používatelia" : "používateľov"}
                    {v.over ? ` · nad limit ${eur(v.over)}` : ""}
                  </small>
                  <p>{t.lead}</p>
                  {t.items.map((it) => <div key={it} className={`n-check${dark ? " plus" : ""}`}>{it}</div>)}
                  <a className={`n-btn${dark ? " light" : " dark"} n-pkg-cta`} href={`/objednat?plan=${t.key}${t.key === "start" ? `&variant=${t.variants[startVariant].checks}` : ""}`}>
                    Nezáväzná objednávka →
                  </a>
                </div>
              );
            })}
          </div>
          <div className="n-addons">
            <span className="n-eyebrow">Voliteľné doplnky · Strážca a spätné preverenie sú od Balíka Plus v cene, smernica od Balíka Pro</span>
            <div className="grid">
              {ADDONS.map((a) => <div key={a.name}><b>{a.name}</b><span className="pr">{a.price}</span><small>{a.text}</small></div>)}
            </div>
          </div>
          <ul className="n-train-notes">
            <li><b>Ceny sú bez DPH.</b> Preverenia a AML overenia nad limit balíka doúčtujeme v ďalšej faktúre.</li>
            <li><b>Mesačne alebo na rok:</b> každý balík platíte mesačne a zrušíte ho s mesačnou výpovednou lehotou. Pri platbe na rok vopred platíte len 10 mesiacov z 12 (napr. Balík Pro 2 490 € namiesto 2 988 €) a zmluva trvá do konca zaplateného roka.</li>
            <li><b>Balík Premium</b> objednáte aj na jeden mesiac. Viaže sa len školenie v cene: ak ho vyčerpáte a balík zrušíte skôr ako po 6 mesiacoch, školenie doplatíte podľa cien pre Balík Pro. Komunikáciu s advokátom účtuje advokát podľa svojej hodinovej sadzby.</li>
            <li><b>Jednorazové overenie</b> vám odpočítame z prvej faktúry, ak do 30 dní objednáte balík.</li>
          </ul>
        </div>
      </section>

      <section className="n-sec" id="aml">
        <div className="n-wrap">
          <SecHead title="AML pre" accent="povinné osoby." side="Overovanie klientov platíte mesačne – samostatne alebo k balíku. Program vlastnej činnosti pripravíme jednorazovo." />
          <span className="n-eyebrow">Overovanie klientov · mesačne</span>
          <div className="n-aml3">
            {AML_PLANS.filter((a) => a.key !== "aml-docs").map((a) => (
              <div key={a.key} className={a.key === "aml-20" ? "on" : undefined}>
                <b>{a.name}</b>
                <span className="n-aml-price">{a.price.replace(" mesačne", "")}<small> / mesiac</small></span>
                <span className="n-aml-meta">{a.text}</span>
                <a className={`n-btn sm${a.key === "aml-20" ? "" : " ghost"}`} href={a.key === "aml-addon" ? "/objednat?plan=start&aml=1" : `/objednat?plan=aml&variant=${a.key}`}>Objednať →</a>
              </div>
            ))}
          </div>
          {(() => {
            const d = AML_PLANS.find((a) => a.key === "aml-docs")!;
            return (
              <div className="n-aml-docs">
                <div>
                  <span className="n-eyebrow">Jednorazovo</span>
                  <b>{d.name} – program vlastnej činnosti</b>
                  <span>Program podľa šablóny vyplnený údajmi vašej firmy, hodnotenie rizík a určená osoba – schválený a verzovaný v aplikácii.</span>
                </div>
                <div className="n-aml-docs-buy">
                  <span className="n-aml-price">199 €<small> jednorazovo</small></span>
                  <a className="n-btn dark sm" href="/objednat?plan=aml&variant=aml-docs">Objednať →</a>
                </div>
              </div>
            );
          })()}
          <p className="n-note" style={{ marginTop: 18 }}>Každé AML overenie obsahuje identifikáciu klienta, konečných užívateľov výhod, sankčné zoznamy, politicky exponované osoby a hodnotenie rizika; záznam s pečaťou sa uchová 5 rokov. Nad limit balíka 2,90 € za každé overenie. <a href="/aml">Viac o AML overení →</a></p>
        </div>
      </section>

      <section className="n-sec last" id="skolenia">
        <div className="n-wrap">
          <SecHead title="Školenia" accent="s právnikom." side="Jedno školenie trvá 60 minút, obe spolu 90 minút – vo vašej firme v Bratislavskom kraji alebo online. Vždy ho vedie osoba s právnickým vzdelaním." />
          <div className="n-table-wrap">
            <table className="n-table n-table-cards">
              <thead>
                <tr><th>Školenie</th><th>Bez balíka</th><th>S Balíkom Štart, Plus alebo AML</th><th>S Balíkom Pro</th><th>S Balíkom Premium</th><th></th></tr>
              </thead>
              <tbody>
                {TRAININGS.map((t, i) => (
                  <tr key={t.name}>
                    <td><b>{t.name}</b><small>{t.length}</small></td>
                    <td data-label="Bez balíka">{e0(t.alone)}</td>
                    <td data-label="S Balíkom Štart, Plus alebo AML">{e0(t.start)}</td>
                    <td data-label="S Balíkom Pro">{e0(t.pro)}</td>
                    <td data-label="S Balíkom Premium">{t.premium}</td>
                    <td><a className="n-btn ghost sm" href={`/objednat?plan=skolenie&skolenie=${["obozretne", "aml", "oboje"][i]}`}>Objednať</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="n-train-notes">
            <li><b>Balík Premium:</b> školenie máte raz ročne v cene. Vyberiete si tému – preverovanie partnerov, AML, alebo obe spolu v jednom 90-minútovom školení – a nič nedoplácate.</li>
            <li><b>Ak si balík objednáte do 30 dní po školení,</b> rozdiel oproti cene s balíkom vám odpočítame.</li>
            <li><b>AML školenie</b> môže slúžiť ako ročná odborná príprava zamestnancov podľa § 20 ods. 3 zákona č. 297/2008 Z. z.</li>
            <li>Ceny sú za školenie pre celý tím, jednorazovo a bez DPH. Mimo Bratislavského kraja cena dohodou.</li>
          </ul>
          <div className="n-price-faq">
            <span className="n-eyebrow">Časté otázky k cenám</span>
            <details><summary>Čo ak minieme preverenia v balíku?</summary><p>Preverovať môžete ďalej – preverenia nad limit sa doúčtujú v nasledujúcej faktúre podľa ceny pri balíku. Pri 80 % limitu vám pošleme upozornenie e-mailom.</p></details>
            <details><summary>Môžeme balík zmeniť?</summary><p>Áno. Napíšte nám na info@obozretne.sk, ktorý balík chcete a od kedy – zmenu nastavíme a upravíme fakturáciu.</p></details>
            <details><summary>Ako balík zrušíme?</summary><p>Výpoveďou s lehotou jeden mesiac, ktorá skončí posledným dňom fakturačného obdobia. Pri platbe na rok vopred zmluva skončí najskôr koncom zaplateného roka. Pri Balíku Premium doplatíte len školenie v cene, ak ste ho vyčerpali a balík končí skôr ako po 6 mesiacoch.</p></details>
          </div>
          <div className="n-strip n-strip-cta n-strip-gap">
            <div><span className="n-eyebrow">Pripravení objednať?</span><b>Nezáväzná objednávka – alebo vám pripravíme balík na mieru.</b></div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, flex: "0 0 auto" }}>
              <a className="n-btn" href="/objednat">Objednať →</a>
              <a className="n-btn ghost" href="/objednat?plan=namieru">Balík na mieru</a>
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
