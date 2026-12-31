import { Fragment, type ReactNode } from "react";
import { ONE_OFF_PRICES, eur } from "./pricing";
import { ListsUpdated } from "./live";

/** Stavebné prvky verejného webu v dizajne 2027 (triedy n-* v app/brand.css). */

export const Acc = ({ children, light }: { children: ReactNode; light?: boolean }) => <span className={`n-acc${light ? " light" : ""}`}>{children}</span>;

export function Kicker({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="n-kicker">
      <span><span className="p">§</span>{left}</span>
      {right}
    </div>
  );
}

/** Úvod podstránky: § štítok, veľký nadpis s kurzívou a perex. */
export function PageHero({ eyebrow, title, accent, lead, right, children }: { eyebrow: string; title: ReactNode; accent: ReactNode; lead?: ReactNode; right?: ReactNode; children?: ReactNode }) {
  return (
    <section className="n-hero">
      <div className="n-wrap">
        <Kicker left={eyebrow} right={right ?? <ListsUpdated />} />
        <h1 className="n-h1 mid">{title}<br /><Acc>{accent}</Acc></h1>
        {lead && <p className="n-lead" style={{ marginTop: 20 }}>{lead}</p>}
        {children}
      </div>
    </section>
  );
}

export function SecHead({ title, accent, side, light }: { title: ReactNode; accent: ReactNode; side?: ReactNode; light?: boolean }) {
  return (
    <div className="n-head">
      <h2 className="n-h2">{title}<br /><Acc light={light}>{accent}</Acc></h2>
      {side && <p>{side}</p>}
    </div>
  );
}

/** Skóre ako 20 dielikov (po 5 bodov); posledný načatý dielik je zlatý. */
export function SegBar({ score, lg, label = true }: { score: number; lg?: boolean; label?: boolean }) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const full = Math.floor(s / 5);
  return (
    <div className={`n-seg${lg ? " lg" : ""}`} role={label ? "img" : undefined} aria-label={label ? `Skóre ${s} zo 100` : undefined} aria-hidden={label ? undefined : true}>
      {Array.from({ length: 20 }, (_, i) => (
        <i key={i} className={i < full ? "on" : i === full && s % 5 ? "part" : ""} style={i <= full ? { animationDelay: `${0.05 * (i + 1)}s` } : undefined} />
      ))}
    </div>
  );
}

export function CtaBand({ title, accent, text, primary, secondary }: { title: ReactNode; accent: ReactNode; text: ReactNode; primary: { href: string; label: string }; secondary?: { href: string; label: string } }) {
  return (
    <section className="n-dark n-cta-band">
      <div className="n-wrap">
        <div className="t">
          <h2 className="n-h2 sm">{title}<br /><Acc light>{accent}</Acc></h2>
          <p>{text}</p>
        </div>
        <div className="n-actions">
          <a className="n-btn" href={primary.href}>{primary.label}</a>
          {secondary && <a className="n-btn ghost" href={secondary.href}>{secondary.label}</a>}
        </div>
      </div>
    </section>
  );
}

const SHORT: Record<string, { note: string; cta: string }> = {
  aml: { note: "sankcie, politicky exponované osoby, koneční užívatelia výhod, médiá, riziko", cta: "Overiť klienta →" },
  partner: { note: "21 registrov, skóre, protokol", cta: "Preveriť partnera →" },
  complete: { note: "partner aj AML v jednom", cta: "Preveriť partnera + AML →" },
};

/** Tri jednorazové ceny (bez DPH). Kým nie je spustená platba kartou, tlačidlá vedú na objednávku jednorazového overenia. */
export function PriceCards({ cta = false, highlight = "partner" }: { cta?: boolean; highlight?: string }) {
  return (
    <div className="n-prices">
      {ONE_OFF_PRICES.map((p) => (
        <div key={p.key} className={p.key === highlight ? "hi" : undefined}>
          <span className="n">{p.key === "partner" ? "Preverenie partnera" : p.name}{p.key === highlight && p.key === "partner" ? " · najčastejšie" : ""}</span>
          <span className="n-once">Jednorazovo · bez zmluvy</span>
          <span className="p">{eur(p.price)}<small className="n-per"> za overenie</small></span>
          <small>{SHORT[p.key].note}</small>
          {cta && <a className={`n-btn sm${p.key === highlight ? " light" : ""}`} href={`/objednat?plan=jednorazove&druh=${p.key}`}>{SHORT[p.key].cta}</a>}
        </div>
      ))}
      <a className="n-sample" href="/ukazka-protokolu.pdf" target="_blank" rel="noreferrer">Pozrite si ukážku protokolu (PDF, 2 strany) ↗</a>
    </div>
  );
}

/** Ukážka výsledku (karta protokolu) – vzorová spoločnosť, nie skutočné údaje. */
export function ProtocolPreview() {
  return (
    <div className="n-proto" aria-label="Ukážka výsledku preverenia (vzorová spoločnosť)">
      <div className="n-proto-head">
        <div><small>Protokol č. SK-12345678 <span style={{ color: "var(--b-gold-t)" }}>✦</span></small><b>Vzorová spoločnosť s.r.o.</b></div>
        <time>ukážka</time>
      </div>
      <div className="n-score">
        <div className="n-score-top">
          <div className="n-score-num"><b>84</b><span>zo 100</span></div>
          <div className="n-score-lvl"><span className="n-pill caution">S výhradou</span><span className="n-gap">Do „Bez rizikových zistení“ chýba 1 bod.</span></div>
        </div>
        <SegBar score={84} />
        <div className="n-ai"><small>✦ Zhrnutie</small><p>Dve zistenia na posúdenie: časté zmeny sídla a obchodného mena. Dlhy, DPH, konkurzy, sankcie a ostatné zdroje bez negatívneho záznamu.</p></div>
      </div>
      <div className="n-rows">
        <div><span style={{ fontWeight: 600 }}>Sídlo zmenené 3× za 3 roky</span><span className="w">−10</span></div>
        <div><span style={{ fontWeight: 600 }}>Obchodné meno zmenené 2× za 3 roky</span><span className="w">−6</span></div>
        <div><span>Sankčné zoznamy a politicky exponované osoby</span><span className="g">bez zhody</span></div>
        <div><span>Daňové dlhy, DPH, Sociálna poisťovňa</span><span className="g">bez záznamu</span></div>
      </div>
      <div className="n-proto-bar" />
    </div>
  );
}

/** Prečo si Obozretne kúpiť – dôvody pre zákazníka (koniec stránky Pre koho). Bez nepodložených čísel. */
export const WHY_BUY: { title: string; text: string }[] = [
  { title: "Prehľad pred obchodom", text: "Zistíte, čo o partnerovi uvádzajú verejné registre. Pri ručení za DPH sa skúma, čo ste o ňom vedeli alebo mohli vedieť (§ 69 ods. 13 zákona o DPH)." },
  { title: "Záznam s dátumom", text: "Protokol s časom a pečaťou zaznamená, čo ste preverili a s akým výsledkom. Pravosť pečate sa dá overiť na webe." },
  { title: "Minúta namiesto popoludnia", text: "Jedno IČO namiesto 21 registrov, sankčných zoznamov a médií." },
  { title: "AML bez tabuliek", text: "Aplikácia vás prevedie identifikáciou klienta, hodnotením rizika aj záznamom na 5 rokov." },
  { title: "Zmeny u partnerov", text: "Strážca opakovane kontroluje stálych partnerov a upozorní na zistené zmeny – napríklad dlh, konateľa či konkurz." },
  { title: "Cena vopred známa", text: "Jednorazové preverenie bez zmluvy alebo balík s mesačnou cenou podľa počtu preverení." },
];

export function WhyBuy({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return (
    <div className={`n-why${dark ? " dark" : ""}${compact ? " compact" : ""}`}>
      {WHY_BUY.map((w, i) => (
        <div key={w.title}>
          <span className="no">{String(i + 1).padStart(2, "0")}</span>
          <h3>{w.title}</h3>
          <p>{w.text}</p>
        </div>
      ))}
    </div>
  );
}

/** Rozlíšenie dvoch služieb – preverenie partnera (každá firma, DPH) a AML overenie klienta (povinné osoby, AML zákon). */
const VS_ROWS: [string, string, string][] = [
  ["Pre koho", "Každá firma, ktorá nakupuje alebo predáva", "Len povinné osoby – účtovníci, daňoví poradcovia, realitné kancelárie, advokáti, obchod v hotovosti od 10 000 €"],
  ["Otázka", "Čo o partnerovi uvádzajú verejné registre?", "Čo mám o klientovi zistiť a zaznamenať podľa AML zákona?"],
  ["Koho overíte", "Firmu podľa IČO – dodávateľa aj odberateľa", "Klienta – firmu aj fyzickú osobu, jeho konečných užívateľov výhod"],
  ["Čo overíme", "21 registrov: dlhy, DPH, závierky, konkurzy, exekúcie, súdy, médiá", "Identifikácia, sankcie, politicky exponované osoby, riziko, pôvod prostriedkov"],
  ["Výstup", "Protokol s pečaťou pre daňovú kontrolu", "AML záznam na 5 rokov pre kontrolu FSJ"],
  ["Cena", "14,90 € jednorazovo, balíky od 39 € mesačne", "9,90 € jednorazovo, AML od 29 € mesačne"],
];
export function PartnerVsAml({ title = true }: { title?: boolean }) {
  return (
    <div className="n-vs">
      {title && <span className="n-eyebrow">Preverenie partnera alebo AML?</span>}
      <div className="n-vs-grid">
        <div className="n-vs-head" />
        <div className="n-vs-head a"><b>Preverenie partnera</b><small>pre každú firmu</small><a href="/co-overujeme">Viac →</a></div>
        <div className="n-vs-head b"><b>AML overenie klienta</b><small>pre povinné osoby</small><a href="/aml">Viac →</a></div>
        {VS_ROWS.map(([k, a, b]) => (
          <div className="n-vs-row" key={k}>
            <span className="k">{k}</span>
            <span className="a">{a}</span>
            <span className="b">{b}</span>
          </div>
        ))}
      </div>
      <small className="n-vs-note">Ste povinná osoba? AML overenie klienta robíte vždy – bez ohľadu na to, či ho preverujete aj ako partnera; preverenie partnera ho nenahrádza a nie je jeho podmienkou. Ak preverujete aj dodávateľov či odberateľov, <a href="/objednavka">Preverenie partnera + AML alebo balík s AML</a> pokryje oboje. Neviete, či ste povinná osoba? <a href="/som-povinna-osoba">Test za minútu →</a></small>
    </div>
  );
}

/** „Jedno, druhé, alebo oboje?“ – preverenie partnera a AML overenie sa nenahrádzajú ani nepodmieňujú (AML a Čo overujeme). */
/** Jednoriadkové upozornenie namiesto celého bloku „Jedno, druhé, alebo oboje?“ (ten je len na úvode). */
export function PartnerAmlNote({ on }: { on: "aml" | "partner" }) {
  return on === "aml" ? (
    <p className="n-note n-both n-note-tight"><b>Preverenie partnera a AML overenie klienta sú dve samostatné veci.</b> Preverenie partnera AML povinnosť nesplní a AML overenie nenahradí preverenie obchodného partnera – dodávateľa aj odberateľa – pred obchodom. Potrebujete k jednému subjektu oboje? <a href="/objednat?druh=complete">Preverenie partnera + AML · 19,90 € →</a></p>
  ) : (
    <p className="n-note n-both n-note-tight"><b>Ste povinná osoba podľa AML zákona?</b> Preverenie partnera povinnosť overiť klienta nesplní – na to slúži <a href="/aml">AML overenie klienta</a>. K jednému subjektu môžete mať oboje naraz: <a href="/objednat?druh=complete">Preverenie partnera + AML · 19,90 € →</a></p>
  );
}

export function PartnerOrAml() {
  const R: { who: string; what: string; cta: string; href: string; cls: string }[] = [
    { who: "Nie ste povinná osoba podľa AML zákona", what: "Preverenie partnera – test obozretnosti pred obchodom s dodávateľom aj odberateľom: DPH, dlhy, konkurz, súdy. Pre daňovú kontrolu.", cta: "Preveriť partnera · 14,90 €", href: "/objednat?druh=partner", cls: "a" },
    { who: "Ste povinná osoba", what: "AML overenie klienta – pri každom klientovi, aj keď ste ho už preverili ako partnera. Pre kontrolu FSJ.", cta: "Overiť klienta · 9,90 €", href: "/objednat?druh=aml", cls: "b" },
    { who: "Ste povinná osoba a preverujete aj obchodných partnerov", what: "Klientov overujete podľa AML, dodávateľov aj odberateľov preverujete pred obchodom. K jednému subjektu oboje v jednom protokole.", cta: "Preverenie partnera + AML · 19,90 €", href: "/objednat?druh=complete", cls: "ab" },
  ];
  return (
    <div className="n-poa">
      <h2 className="n-h2 sm">Jedno, druhé, <Acc>alebo oboje?</Acc></h2>
      <p className="lead">Preverenie partnera a AML overenie klienta sú dve samostatné veci s iným účelom aj iným kontrolórom. Jedno nenahrádza druhé ani nie je jeho podmienkou.</p>
      <div className="venn-wrap">
        <svg className="venn" viewBox="0 0 440 280" role="img" aria-label="Preverenie partnera a AML overenie klienta sa prekrývajú len pri Preverení partnera + AML">
          <circle cx="155" cy="140" r="122" className="c-a" />
          <circle cx="285" cy="140" r="122" className="c-b" />
          <text x="98" y="128" className="t">Preverenie</text>
          <text x="98" y="150" className="t">partnera</text>
          <text x="98" y="174" className="s">daňová kontrola</text>
          <text x="342" y="128" className="t">AML overenie</text>
          <text x="342" y="150" className="t">klienta</text>
          <text x="342" y="174" className="s">kontrola FSJ</text>
          <text x="220" y="136" className="t o">Oboje</text>
          <text x="220" y="158" className="s o">19,90 €</text>
        </svg>
        <ol className="venn-list">
          {R.map((r) => (
            <li key={r.cls} className={r.cls}>
              <span className="dot" aria-hidden />
              <div>
                <b>{r.who}</b>
                <p>{r.what}</p>
                <a href={r.href}>{r.cta} →</a>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="foot">Neviete, či ste povinná osoba? <a href="/som-povinna-osoba">Test podľa IČO za minútu →</a></p>
    </div>
  );
}
