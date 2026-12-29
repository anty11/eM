import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { STEPS } from "../components/site/content";
import { CtaBand, PageHero, SecHead } from "../components/site/ui";
import { HowVideo } from "../components/site/HowVideo";

export const metadata: Metadata = {
  title: "Ako to funguje",
  description: "Zadáte IČO, registre odpovedajú priebežne, dostanete výsledok a uložíte zapečatený protokol. Overenie vykonáva vaša spoločnosť sama prostredníctvom poverených zamestnancov.",
};

const FEATURES = [
  ["Poverení zamestnanci", "Administrátor pridá zamestnancov podľa e-mailu; každý dostane jednorazový kód a nastaví si heslo. Protokol nesie meno zamestnanca, ktorý preverenie vykonal – e-maily sa vo výstupoch neuvádzajú."],
  ["Pečať a overenie protokolu", "Pri uložení PDF sa z obsahu protokolu vypočíta odtlačok SHA-256 a zapíše sa s presným časom. Ktokoľvek – aj správca dane – si s kódom z protokolu alebo cez QR kód overí, že obsah nebol zmenený."],
  ["Databáza preverení", "Každá preverená spoločnosť sa uloží do zoznamu spoločného pre celú firmu: kto, kedy, s akým výsledkom. Po 180 dňoch od posledného preverenia zoznam upozorní a jedným klikom preveríte znova."],
  ["Existujúca spolupráca", "Pri partneroch, s ktorými spolupracujete dlhšie, zadáte dátum začiatku spolupráce. Protokol doplní, čo bolo k tomu dňu zistiteľné, a výslovne uvedie, čo overiť nemožno. Dátum vyhotovenia je vždy skutočný."],
  ["Keď register neodpovedá", "Exekúcie, zdravotné poisťovne, Obchodný vestník, diskvalifikácie aj verejné obstarávanie overíme automaticky. Ak niektorý register práve neodpovedá, aplikácia pripraví presný odkaz, poverený zamestnanec výsledok označí a skóre sa prepočíta."],
  ["Údaje a bezpečnosť", "Pracujeme s údajmi o právnických osobách a podnikateľoch z verejných registrov. Osobné údaje spracúvame len v rozsahu prihlásenia zamestnancov a kontaktov, ktoré si k partnerovi sami zapíšete. Dáta sú uložené v EÚ."],
];

export default function HowPage() {
  return (
    <div className="n-site">
      <SiteHeader active="how" />
      <PageHero eyebrow="Ako to funguje" title="Overenie vykoná vaša firma sama." accent="Za pol minúty."
        lead="Nie je potrebný externý poradca – overenie vykonajú vaši poverení zamestnanci priamo v klientskej sekcii. Každé preverenie je zaznamenané: kto, kedy a s akým výsledkom." />
      <section style={{ paddingTop: 44 }}>
        <div className="n-wrap n-steps">
          {STEPS.map((s, i) => (
            <div key={s.title}><span className="num">{i + 1}</span><div><h3>{s.title}</h3><p>{s.text}</p></div></div>
          ))}
        </div>
        <div className="n-wrap"><HowVideo /></div>
      </section>
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <SecHead title="Čo ešte" accent="dostanete." />
          <div className="n-cards">
            {FEATURES.map(([t, p]) => <div key={t}><h3>{t}</h3><p>{p}</p></div>)}
          </div>
        </div>
      </section>
      <CtaBand title="Vyskúšajte to" accent="na vlastnom partnerovi." text="Prvé preverenie zvládnete skôr, ako dočítate túto stránku."
        primary={{ href: "/objednat?plan=jednorazove&druh=partner", label: "Preveriť partnera · 14,90 €" }} secondary={{ href: "/pre-koho", label: "Pre koho →" }} />
      <SiteFooter />
    </div>
  );
}
