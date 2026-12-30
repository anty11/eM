"use client";

import { useState } from "react";

/** Činnosti podľa § 5 ods. 1 zákona č. 297/2008 Z. z. (znenie účinné od 17. 8. 2026) – zjednodušené pre malé a stredné firmy. */
const ITEMS: { id: string; label: string; note?: string; ref: string }[] = [
  { id: "uct", label: "Vedieme účtovníctvo, robíme audit alebo daňové poradenstvo pre iných", note: "externý účtovník, audítor, daňový poradca, iné poradenstvo vo veciach daní", ref: "§ 5 ods. 1 písm. h)" },
  { id: "real", label: "Sprostredkúvame predaj, kúpu alebo prenájom nehnuteľností", note: "pri prenájme len ak je mesačné nájomné aspoň 10 000 €", ref: "§ 5 ods. 1 písm. i)" },
  { id: "adv", label: "Sme advokát alebo notár a pomáhame klientom s nehnuteľnosťami, peniazmi, účtami alebo zakladaním firiem", ref: "§ 5 ods. 1 písm. j)" },
  { id: "tcsp", label: "Poskytujeme služby pre obchodné spoločnosti alebo spravujeme majetok iných", note: "napr. zakladanie a správa firiem, sídlo, nominee služby – ak nejde o účtovníka či advokáta", ref: "§ 5 ods. 1 písm. k)" },
  { id: "art", label: "Obchodujeme s umením, starožitnosťami, zberateľskými predmetmi, drahými kovmi či kameňmi, prevádzkujeme záložňu alebo aukčnú sieň", note: "ak hodnota obchodu (aj spojených obchodov) dosahuje aspoň 10 000 €", ref: "§ 5 ods. 1 písm. m)" },
  { id: "fin", label: "Požičiavame peniaze, poskytujeme leasing, zmenáreň, obchod s pohľadávkami, platobné služby alebo služby s kryptoaktívami", ref: "§ 5 ods. 1 písm. b) a n)" },
  { id: "gamb", label: "Prevádzkujeme hazardné hry", ref: "§ 5 ods. 1 písm. d)" },
  { id: "post", label: "Sme poštový podnik, kuriér alebo zasielateľ, prípadne organizačný a ekonomický poradca pri vyššie uvedených činnostiach", ref: "§ 5 ods. 1 písm. e) a l)" },
  { id: "exek", label: "Sme súdny exekútor alebo správca v konkurze, reštrukturalizácii či oddlžení", ref: "§ 5 ods. 1 písm. f) a g)" },
];

const DUTIES = [
  ["Identifikácia a overenie klienta", "pred obchodom: totožnosť, konečný užívateľ výhod, účel obchodu, sankcie a politicky exponované osoby – PEP (§ 10)"],
  ["Hodnotenie rizika klienta", "základná, zjednodušená alebo zvýšená starostlivosť a termín ďalšej kontroly (§ 10 – § 12)"],
  ["Program vlastnej činnosti", "písomný postup firmy, určená osoba, aktualizácia (§ 20)"],
  ["Odborná príprava zamestnancov", "aspoň raz ročne a pred zaradením na prácu s klientmi (§ 20 ods. 3)"],
  ["Hlásenie neobvyklých obchodov", "bez zbytočného odkladu Finančnej spravodajskej jednotke (§ 17)"],
  ["Uchovávanie záznamov", "5 rokov od skončenia vzťahu alebo obchodu (§ 19)"],
];

type IcoRes = { ico: string; name: string; terminated?: string; activities: number; matches: { id: string; ref: string; label: string; activity: string; byPerformance?: boolean }[]; cash: string[] };

function IcoCheck() {
  const [ico, setIco] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [r, setR] = useState<IcoRes | null>(null);
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setR(null);
    try {
      const res = await fetch(`/api/povinna-osoba?ico=${encodeURIComponent(ico)}`);
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || `Chyba ${res.status}`);
      setR(j);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const refs = r ? [...new Map(r.matches.map((m) => [m.id, m])).values()] : [];
  return (
    <div className="obl-ico">
      <h3>Stále si nie ste istí?</h3>
      <p className="obl-sub">Zadajte IČO – pozrieme sa na predmety podnikania vašej firmy v Registri právnických osôb a povieme vám, ktoré z nich zákon spomína.</p>
      <form className="n-search" onSubmit={go}>
        <label className="n-sr" htmlFor="obl-ico">IČO</label>
        <input id="obl-ico" value={ico} onChange={(e) => setIco(e.target.value)} placeholder="IČO vašej firmy" inputMode="numeric" autoComplete="off" required />
        <button disabled={busy}>{busy ? "Hľadám…" : "Preveriť IČO"}</button>
      </form>
      {err && <div className="n-err">{err}</div>}
      {r && (
        <div className={`obl-result ${refs.length ? "yes" : "no"}`} role="status">
          <span className="n-eyebrow">{r.name} · IČO {r.ico}</span>
          {refs.length ? (
            <>
              <h3>Predmety podnikania <em>naznačujú povinnú osobu.</em></h3>
              <ul className="obl-refs">
                {refs.map((m) => <li key={m.id}><b>{m.ref}</b> – {m.label}<br /><small>{(() => { const acts = r.matches.filter((x) => x.id === m.id).map((x) => x.activity); const fromName = acts.filter((x) => x.startsWith("obchodné meno")); const reg = acts.filter((x) => !x.startsWith("obchodné meno")); return reg.length ? `zapísané: „${reg.slice(0, 3).join("“, „")}“` : `podľa ${fromName[0]} – v predmetoch podnikania to výslovne nie je, overte, či činnosť vykonávate`; })()}</small></li>)}
              </ul>
              {refs.some((m) => !r.matches.some((x) => x.id === m.id && x.byPerformance)) ? (
                <p>
                  Podľa Finančnej spravodajskej jednotky ste povinnou osobou <b>už tým, že máte činnosť zapísanú</b> – aj keď ju nevykonávate
                  (usmernenie FSJ zo 14. 10. 2026). Povinnosti (registrácia v goAML, program vlastnej činnosti, starostlivosť o klienta) sa vás teda týkajú.
                  Ak činnosť nerobíte, druhou možnosťou je dať predmet podnikania vymazať.
                  {refs.some((m) => r.matches.some((x) => x.id === m.id && x.byPerformance)) && " Pri organizačnom a ekonomickom poradenstve rozhoduje, či služby, ktoré zákon vymenúva, naozaj poskytujete."}
                </p>
              ) : (
                <p>Pri organizačnom a ekonomickom poradenstve rozhoduje, či služby, ktoré zákon vymenúva, naozaj poskytujete – samotný zápis tu povinnosť nezakladá.</p>
              )}
              <GoamlDeadline />
              <div className="obl-cta"><a className="n-btn" href="/objednat?druh=aml">Jednorazové AML overenie – 9,90 €</a><a className="n-btn ghost" href="/navod-aml-overenie.pdf" target="_blank" rel="noreferrer">Krok za krokom – AML (PDF)</a></div>
            </>
          ) : (
            <>
              <h3>V predmetoch podnikania <em>sme nič nenašli.</em></h3>
              <p>Z {r.activities} zapísaných predmetov podnikania žiadny nezodpovedá činnostiam podľa § 5 ods. 1. Povinnosti však vzniknú pri každom obchode v hotovosti od 10 000 € (§ 5 ods. 3).</p>
            </>
          )}
          {r.cash.length > 0 && <p className="obl-cash">Pozor na hotovosť: pri činnostiach ako „{r.cash[0]}“ bývajú platby v hotovosti od 10 000 € – vtedy ste povinnou osobou pre daný obchod.</p>}
          {r.terminated && <p className="n-err">Subjekt je podľa registra zaniknutý ({r.terminated}).</p>}
        </div>
      )}
    </div>
  );
}

/**
 * Pripomienka termínu goAML po výsledku testu. Opatrenie FSJ PPZ z 26. 11. 2026: žiadosť o registráciu podaná do 31. 1. 2027 = bez pokuty
 * len za oneskorenú registráciu (zákonný termín bol 30. 11. 2026); kto do 31. 1. 2027 podá žiadosť o zrušenie alebo pozastavenie činnosti
 * (a inú činnosť povinnej osoby nemá), predloží v registračnom postupe len potvrdenie o podaní. Po termíne sa zobrazí všeobecná lehota.
 */
export function GoamlDeadline({ now = new Date() }: { now?: Date }) {
  const before = now.toISOString().slice(0, 10) <= "2027-01-31";
  return before ? (
    <div className="obl-deadline">
      <span className="n-eyebrow">Termín goAML · do 31. 1. 2027</span>
      <p><b>Ešte ste sa nezaregistrovali?</b> Ak podáte žiadosť o registráciu v goAML najneskôr do 31. 1. 2027, Finančná spravodajská jednotka neuloží pokutu len za to, že ste sa registrovali neskoro (zákonný termín bol 30. 11. 2026). Ostatné povinnosti platia ďalej.</p>
      <p><b>Činnosť nevykonávate?</b> Stačí do 31. 1. 2027 podať žiadosť o zrušenie alebo pozastavenie tejto činnosti (živnosti, predmetu podnikania). V registračnom postupe FSJ potom postačí potvrdenie o podaní žiadosti – uschovajte si ho. Platí, ak nemáte inú činnosť, pre ktorú ste povinnou osobou.</p>
      <p className="obl-src">Opatrenie FSJ PPZ z 26. 11. 2026. Text je informatívny a nenahrádza právne posúdenie.</p>
    </div>
  ) : (
    <div className="obl-deadline">
      <span className="n-eyebrow">Registrácia v goAML</span>
      <p>Povinná osoba sa registruje v systéme goAML Finančnej spravodajskej jednotky do 30 dní od vzniku povinnosti. Ak činnosť nevykonávate, zvážte jej zrušenie alebo pozastavenie.</p>
    </div>
  );
}

export default function ObligedTest() {
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [cash, setCash] = useState<"" | "ano" | "nie">("");
  const [done, setDone] = useState(false);
  const hits = ITEMS.filter((i) => on[i.id]);
  const yes = hits.length > 0 || cash === "ano";

  return (
    <div className="obl">
      <ol className="obl-steps">
        <li>
          <h3>Čomu sa vaša firma venuje?</h3>
          <p className="obl-sub">Zakliknite všetko, čo platí. Ak nič, pokračujte otázkou o hotovosti.</p>
          <div className="obl-list">
            {ITEMS.map((i) => (
              <label key={i.id} className={`obl-item${on[i.id] ? " on" : ""}`}>
                <input type="checkbox" checked={!!on[i.id]} onChange={(e) => { setOn({ ...on, [i.id]: e.target.checked }); setDone(false); }} />
                <span><b>{i.label}</b>{i.note && <small>{i.note}</small>}</span>
              </label>
            ))}
          </div>
        </li>
        <li>
          <h3>Prijímate alebo platíte v hotovosti 10 000 € a viac?</h3>
          <p className="obl-sub">Jednou platbou alebo viacerými, ktoré spolu súvisia (napr. predaj auta, stroja, tovaru za hotové).</p>
          <div className="obl-choice">
            <button type="button" className={cash === "ano" ? "on" : ""} onClick={() => { setCash("ano"); setDone(false); }}>Áno, stáva sa to</button>
            <button type="button" className={cash === "nie" ? "on" : ""} onClick={() => { setCash("nie"); setDone(false); }}>Nie</button>
          </div>
        </li>
      </ol>
      <button type="button" className="n-btn" disabled={!cash && !hits.length} onClick={() => setDone(true)}>Vyhodnotiť</button>

      {done && (
        <div className={`obl-result ${yes ? "yes" : "no"}`} role="status">
          {yes ? (
            <>
              <span className="n-eyebrow">Výsledok</span>
              <h3>Pravdepodobne <em>ste povinná osoba.</em></h3>
              <ul className="obl-refs">
                {hits.map((h) => <li key={h.id}><b>{h.ref}</b> – {h.label.toLowerCase()}</li>)}
                {cash === "ano" && <li><b>§ 5 ods. 3</b> – obchod v hotovosti aspoň 10 000 € (každý podnikateľ, pre tieto obchody)</li>}
              </ul>
              <p>Čo zákon od vás očakáva:</p>
              <div className="obl-duties">
                {DUTIES.map(([t, d]) => <div key={t}><b>{t}</b><span>{d}</span></div>)}
              </div>
              <p>Obozretne vám s tým pomôže: AML overenie klienta so sankciami, politicky exponovanými osobami (PEP) a konečnými užívateľmi výhod, záznam s pečaťou na 5 rokov, program vlastnej činnosti, evidencia školení a interné hlásenia v jednej aplikácii.</p>
              <GoamlDeadline />
              <div className="obl-cta">
                <a className="n-btn" href="/objednat?druh=aml">Jednorazové AML overenie – 9,90 €</a>
                <a className="n-btn ghost" href="/objednavka#aml">AML balík od 29 € mesačne</a>
                <a className="n-btn ghost" href="/navod-aml-overenie.pdf" target="_blank" rel="noreferrer">Krok za krokom – AML (PDF)</a>
              </div>
            </>
          ) : (
            <>
              <span className="n-eyebrow">Výsledok</span>
              <h3>Pravdepodobne <em>nie ste povinná osoba.</em></h3>
              <p>Podľa vašich odpovedí sa na vás § 5 zákona č. 297/2008 Z. z. zrejme nevzťahuje. Pozor však: povinnosti vznikajú pri každom obchode v hotovosti od 10 000 € a pri zmene činnosti. Preverenie obchodných partnerov pred podpisom zmluvy sa oplatí aj tak – kvôli DPH, dlhom a sankciám.</p>
              <div className="obl-cta"><a className="n-btn" href="/objednat?druh=partner">Jednorazové preverenie partnera – 14,90 €</a><a className="n-btn ghost" href="/navod-preverenie-partnera.pdf" target="_blank" rel="noreferrer">Krok za krokom – preverenie (PDF)</a></div>
            </>
          )}
        </div>
      )}
      <IcoCheck />
      <p className="n-note">Test je orientačný a zjednodušuje § 5 zákona č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti v znení účinnom od 17. 8. 2026. Nie je právnym posúdením – pri pochybnostiach sa obráťte na advokáta. Od 10. 7. 2027 sa začne uplatňovať nariadenie EÚ 2024/1624 (AMLR), ktoré okruh povinných osôb a ich povinnosti upraví.</p>
    </div>
  );
}
