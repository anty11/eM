import "../../site.css";
import Newsletter from "./Newsletter";
import { Wordmark } from "../Logo";
import ContactFab from "./ContactFab";
import MobileCta from "./MobileCta";

export const PRODUCT = "Obozretne";
export const DOMAIN = "obozretne.sk";

/**
 * Prevádzkovateľ produktu – samostatná spoločnosť (nie advokátska kancelária).
 * Názov, IČO a kontakt doplňte po založení / rozhodnutí; zobrazujú sa v päte, na stránke objednávky a v súhlase so spracovaním údajov.
 */
export const OPERATOR = {
  name: "Obozretne s.r.o.",
  nameNote: "pracovný názov – doplní sa po zápise spoločnosti",
  email: "info@obozretne.sk",
  phone: "",
  address: "",
};

/** Advokátske kancelárie poskytujúce odbornú záštitu – na webe len popis a odkaz na ich stránky. */
export const FIRMS = {
  urban: {
    short: "URBAN & PARTNERS",
    legal: "URBAN & PARTNERS s.r.o.",
    tagline: "Advokátska kancelária",
    web: "https://www.urbanpartners.sk",
    webLabel: "www.urbanpartners.sk",
    about:
      "Advokátska kancelária so skúsenosťami zo sporovej agendy, daňového, správneho a trestného práva. Zastupuje klientov v daňových konaniach a pred súdmi – práve tam, kde sa rozhoduje o tom, či si podnikateľ svojho partnera preveril.",
  },
  lexnera: {
    short: "LEXNERA Legal",
    legal: "LEXNERA Legal s.r.o.",
    tagline: "Advokátska kancelária",
    web: "https://www.lexnera.eu",
    webLabel: "www.lexnera.eu",
    about:
      "Advokátska kancelária so zameraním na daňové právo a právo obchodných spoločností. Pomáha podnikateľom nastaviť interné procesy tak, aby obstáli pri daňovej kontrole aj v prípadnom súdnom konaní.",
  },
} as const;

export type NavKey = "home" | "law" | "order" | "objednat" | "what" | "how" | "who" | "aml" | "faq" | "about";

const NAV: { key: NavKey; href: string; label: string }[] = [
  { key: "what", href: "/co-overujeme", label: "Preverenie partnera" },
  { key: "aml", href: "/aml", label: "AML overenie" },
  { key: "how", href: "/ako-to-funguje", label: "Ako to funguje" },
  { key: "who", href: "/pre-koho", label: "Pre koho" },
  { key: "law", href: "/pravny-zaklad", label: "Právny základ" },
  { key: "order", href: "/objednavka", label: "Cenník" },
  { key: "objednat", href: "/objednat", label: "Objednať" },
];

/** Právne dokumenty v päte – obsah sa doplní; zatiaľ stránky s informáciou, že sa pripravujú. */
export const LEGAL_DOCS: { href: string; label: string; title: string }[] = [
  { href: "/obchodne-podmienky", label: "Obchodné podmienky", title: "Všeobecné obchodné podmienky" },
  { href: "/ochrana-osobnych-udajov", label: "Ochrana osobných údajov", title: "Zásady ochrany osobných údajov" },
  { href: "/spracovanie-udajov", label: "Zmluva o spracúvaní údajov", title: "Zmluva o spracúvaní osobných údajov (sprostredkovateľ)" },
  { href: "/cookies", label: "Cookies", title: "Informácie o súboroch cookie" },
  { href: "/pravne-upozornenie", label: "Právne upozornenie", title: "Právne upozornenie a vylúčenie zodpovednosti" },
];

export function SiteHeader({ active }: { active?: NavKey }) {
  return (
    <header className="n-top">
      <a className="n-brand" href="/" aria-label="Obozretne – úvod"><Wordmark size={27} /></a>
      <nav className="n-nav" aria-label="Hlavná navigácia">
        {NAV.map((n) => (
          <a key={n.key} href={n.href} aria-current={active === n.key ? "page" : undefined}>{n.label}</a>
        ))}
      </nav>
      <details className="n-menu">
        <summary aria-label="Menu"><svg width="20" height="14" viewBox="0 0 20 14" aria-hidden><path d="M0 1h20M0 7h20M0 13h20" stroke="currentColor" strokeWidth="2" /></svg></summary>
        <div className="n-menu-list">
          {NAV.map((n) => <a key={n.key} href={n.href}>{n.label}</a>)}
          <a href="/overit">Overiť protokol</a>
          <a href="/o-nas">O nás a kontakt</a>
          <a href="/app">Klientska sekcia →</a>
        </div>
      </details>
      <a className="n-verify" href="/overit" title="Overte pravosť protokolu podľa kódu alebo QR">Overiť protokol</a>
      <a className="n-cta" href="/app">Klientska sekcia →</a>
      {active !== "objednat" && <MobileCta />}
    </header>
  );
}

export function SiteFooter() {
  const u = FIRMS.urban;
  const l = FIRMS.lexnera;
  return (
    <>
    <ContactFab />
    <footer className="n-foot">
      <div className="n-wrap">
        <div className="n-news-wrap" style={{ paddingTop: 48 }}><Newsletter source="päta" dark /></div>
        <div className="cols">
          <div>
            <Wordmark size={27} onDark />
            <span>Preverenie partnerov a AML overenie klientov z verejných registrov SR a medzinárodných zoznamov.</span>
          </div>
          <nav aria-label="Produkt">
            <h4>Produkt</h4>
            <a href="/co-overujeme">Preverenie partnera</a>
            <a href="/aml">AML overenie</a>
            <a href="/aml-baliky">AML balíky</a>
            <a href="/ako-to-funguje">Ako to funguje</a>
            <a href="/objednavka">Cenník a objednávka</a>
            <a href="/som-povinna-osoba">Som povinná osoba?</a>
            <a href="/caste-otazky">Časté otázky</a>
            <a href="/overit">Overiť protokol</a>
            <a href="/o-nas">O nás a kontakt</a>
          </nav>
          <nav aria-label="Na stiahnutie">
            <h4>Na stiahnutie</h4>
            <a href="/navod-preverenie-partnera.pdf" target="_blank" rel="noreferrer">Preverenie partnera krok za krokom (PDF)</a>
            <a href="/navod-aml-overenie.pdf" target="_blank" rel="noreferrer">AML overenie krok za krokom (PDF)</a>
            <a href="/ukazka-protokolu.pdf" target="_blank" rel="noreferrer">Ukážka protokolu (PDF)</a>
            <a href="/ukazka-aml-zaznamu.pdf" target="_blank" rel="noreferrer">Ukážka AML záznamu (PDF)</a>
            <a href="/som-povinna-osoba">goAML kontrola podľa IČO</a>
            <h4 style={{ marginTop: 8 }}>Poradňa a odvetvia</h4>
            <a href="/poradna">Poradňa</a>
            <a href="/pre/uctovnici">Pre účtovníkov</a>
            <a href="/pre/advokati">Pre advokátov</a>
            <a href="/pre/realitky">Pre realitné kancelárie</a>
            <a href="/pre/stavebnictvo">Pre stavebníctvo</a>
            <a href="/pre-koho">Všetky odvetvia</a>
          </nav>
          <nav aria-label="Právne dokumenty">
            <h4>Právne</h4>
            {LEGAL_DOCS.map((d) => <a key={d.href} href={d.href}>{d.label}</a>)}
          </nav>
          <div>
            <h4>Právni partneri</h4>
            <a href={l.web} target="_blank" rel="noreferrer">{l.legal}</a>
            <a href={u.web} target="_blank" rel="noreferrer">{u.legal}</a>
            <h4 style={{ marginTop: 8 }}>Kontakt</h4>
            <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>
            <a href="/podpora">Podpora</a>
            <a href="/oprava-udajov">Oprava údajov</a>
            {OPERATOR.phone && <span>{OPERATOR.phone}</span>}
          </div>
        </div>
        <div className="bottom"><span>© {new Date().getFullYear()} {OPERATOR.name}</span><span>Údaje z verejných registrov · pečať SHA-256</span></div>
        <div className="legal">
          Odbornú záštitu nad obsahom overenia poskytujú advokátske kancelárie {l.legal} a {u.legal}. Výstup aplikácie je automatizovaný súhrn údajov
          z verejných registrov k času preverenia a nie je právnou službou ani právnym stanoviskom; nenahrádza posúdenie konkrétneho obchodného prípadu
          advokátom alebo daňovým poradcom.
        </div>
      </div>
    </footer>
    </>
  );
}
