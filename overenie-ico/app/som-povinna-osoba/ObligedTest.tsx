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
  ["Identifikácia a overenie klienta", "pred obchodom: totožnosť, konečný užívateľ výhod, účel obchodu, sankcie a PEP (§ 10)"],
  ["Hodnotenie rizika klienta", "základná, zjednodušená alebo zvýšená starostlivosť a termín ďalšej kontroly (§ 10 – § 12)"],
  ["Program vlastnej činnosti", "písomný postup firmy, určená osoba, aktualizácia (§ 20)"],
  ["Odborná príprava zamestnancov", "aspoň raz ročne a pred zaradením na prácu s klientmi (§ 20 ods. 3)"],
  ["Hlásenie neobvyklých obchodov", "bez zbytočného odkladu Finančnej spravodajskej jednotke (§ 17)"],
  ["Uchovávanie záznamov", "5 rokov od skončenia vzťahu alebo obchodu (§ 19)"],
];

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
              <p>Obozretne vám s tým pomôže: AML preverenie klienta so sankciami, PEP a konečnými užívateľmi výhod, záznam s pečaťou na 5 rokov, program vlastnej činnosti, evidencia školení a interné hlásenia v jednej aplikácii.</p>
              <div className="obl-cta">
                <a className="n-btn" href="/aml">AML preverenie klienta – od 9,90 €</a>
                <a className="n-btn ghost" href="/objednavka#balik">Balík pre povinné osoby</a>
              </div>
            </>
          ) : (
            <>
              <span className="n-eyebrow">Výsledok</span>
              <h3>Pravdepodobne <em>nie ste povinná osoba.</em></h3>
              <p>Podľa vašich odpovedí sa na vás § 5 zákona č. 297/2008 Z. z. zrejme nevzťahuje. Pozor však: povinnosti vznikajú pri každom obchode v hotovosti od 10 000 € a pri zmene činnosti. Preverenie obchodných partnerov pred podpisom zmluvy sa oplatí aj tak – kvôli DPH, dlhom a sankciám.</p>
              <div className="obl-cta"><a className="n-btn" href="/">Preveriť partnera – od 9,90 €</a></div>
            </>
          )}
        </div>
      )}
      <p className="n-note">Test je orientačný a zjednodušuje § 5 zákona č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti v znení účinnom od 17. 8. 2026. Nie je právnym posúdením – pri pochybnostiach sa obráťte na advokáta. Od 10. 7. 2027 sa začne uplatňovať nariadenie EÚ 2024/1624 (AMLR), ktoré okruh povinných osôb a ich povinnosti upraví.</p>
    </div>
  );
}
