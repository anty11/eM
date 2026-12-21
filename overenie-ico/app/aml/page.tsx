import type { Metadata } from "next";
import { PRODUCT, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { ONE_OFF_PRICES, eur } from "../components/site/pricing";

export const metadata: Metadata = {
  title: "AML preverenie klienta pre povinné osoby",
  description: "Starostlivosť vo vzťahu ku klientovi podľa zákona č. 297/2008 Z. z.: sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby, koneční užívatelia výhod, hodnotenie rizika a záznam na 5 rokov.",
};

const CHECKS = [
  ["Identifikácia klienta", "Právnická osoba z Registra právnických osôb (štatutári, spoločníci, sídlo, vznik), fyzická osoba z dokladu – meno, dátum narodenia, štátna príslušnosť, pobyt."],
  ["Koneční užívatelia výhod", "Z Registra partnerov verejného sektora a z vlastníckej štruktúry v registri; overenie vyhlásenia klienta podľa novely č. 73/2026 Z. z. – nie len z jedného výpisu."],
  ["Sankčné zoznamy", "EÚ, OSN, USA (OFAC SDN) a Spojené kráľovstvo – vlastný denne obnovovaný index oficiálnych zoznamov. Porovnáva sa firma, štatutári, spoločníci aj koneční užívatelia výhod."],
  ["Politicky exponované osoby", "Slovensko vrátane primátorov a starostov, susedné krajiny, inštitúcie EÚ a hlavy štátov a vlád sveta; k tomu čestné vyhlásenie klienta (aj rodinní príslušníci a blízke osoby)."],
  ["Hodnotenie rizika", "Krajina, predmet obchodu, hotovosť, identifikácia na diaľku, zložitá štruktúra, PEP – výsledok nízke / stredné / vysoké riziko, typ starostlivosti (§ 10 – § 12) a termín ďalšieho preverenia."],
  ["Záznam na 5 rokov", "Záznam o vykonaní starostlivosti s odtlačkom SHA-256, archív s termínmi ďalšieho preverenia – na preukázanie pri kontrole Finančnej spravodajskej jednotky (§ 19)."],
];

export default function AmlPage() {
  const aml = ONE_OFF_PRICES.find((p) => p.key === "aml")!;
  return (
    <div className="site">
      <SiteHeader active="aml" />
      <section className="s-band">
        <div className="s-wrap">
          <div className="s-head">
            <span className="s-eyebrow">AML pre povinné osoby</span>
            <h1 style={{ fontSize: "clamp(28px, 3.6vw, 40px)" }}>Starostlivosť vo vzťahu ku klientovi za pár minút.</h1>
            <p>
              Účtovníci, daňoví poradcovia, audítori, realitné kancelárie, advokáti a ďalšie povinné osoby musia pred obchodom klienta
              identifikovať, zistiť konečného užívateľa výhod, preveriť sankcie a politicky exponované osoby a výsledok zaznamenať.
              {" "}{PRODUCT} to urobí v jednom kroku a pripraví záznam podľa § 10 a § 19 zákona č. 297/2008 Z. z.
            </p>
          </div>
          <div className="s-grid">
            {CHECKS.map(([h, p]) => (
              <div className="s-card" key={h}><h3>{h}</h3><p>{p}</p></div>
            ))}
          </div>
          <div className="s-actions" style={{ marginTop: 28 }}>
            <a className="s-btn gold" href="/objednavka?plan=aml">Objednať AML overenie</a>
            <a className="s-btn ghost" href="/objednavka?plan=jednorazove">Jednorazové overenie za {eur(aml.price)}</a>
          </div>
        </div>
      </section>
      <section className="s-band alt">
        <div className="s-wrap">
          <div className="s-grid two">
            <div className="s-card">
              <h3>Prečo práve teraz</h3>
              <p>
                Od 1. 6. 2026 platí novela č. 73/2026 Z. z.: povinné osoby evidujú aj členov štatutárneho orgánu klienta, konečného
                užívateľa výhod overujú zo spoľahlivých zdrojov a registrujú sa v systéme goAML. Od 10. 7. 2027 sa starostlivosť
                v celej EÚ riadi priamo nariadením (EÚ) 2024/1624 (AMLR) – opakované preverenie rizikových klientov každý rok.
              </p>
            </div>
            <div className="s-card">
              <h3>Čo aplikácia nerobí</h3>
              <p>
                Nenahrádza program vlastnej činnosti (§ 20), hlásenie neobvyklej obchodnej operácie ani rozhodnutie povinnej osoby.
                Výsledok je odporúčanie na základe verejných zdrojov a údajov, ktoré zadáte; za splnenie povinností zodpovedá
                povinná osoba. Pri zhode so sankčným zoznamom odporučíme právne posúdenie.
              </p>
            </div>
          </div>
          <div className="s-head" style={{ marginTop: 40 }}>
            <span className="s-eyebrow">Cenník</span>
            <h2>Jednorazové overenie alebo predplatné</h2>
            <p>Ceny bez DPH. Pri pravidelnom používaní kredity alebo predplatné podľa počtu overení – pripravíme ponuku.</p>
          </div>
          <div className="s-grid">
            {ONE_OFF_PRICES.map((p) => (
              <div className="s-card" key={p.key}>
                <div className="num">{eur(p.price)}</div>
                <h3>{p.name}</h3>
                <p>{p.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
