"use client";

import { INDICATORS, type DealInput, type IndicatorAnswer } from "@/lib/deal";

/**
 * Indikátory rizikovosti obchodu – posudzuje poverený zamestnanec podľa priebehu rokovania (z registrov sa zistiť nedajú).
 * Karta je na konci preverenia, pred uložením protokolu. Každý potvrdený indikátor znižuje skóre o uvedený počet bodov;
 * indikátory označené ako závažné (porušovanie predpisov, umelé zapojenie osôb) sú kritické – verdikt je „Neodporúčame“.
 * Podklad: Bulletin SKDP 03/2024 (v rozhraní sa neuvádza).
 */
export default function IndicatorsCard({ deal, onChange }: { deal: DealInput; onChange: (d: DealInput) => void }) {
  const setInd = (id: string, v: IndicatorAnswer) => onChange({ ...deal, indicators: { ...deal.indicators, [id]: deal.indicators[id] === v ? undefined : v } });
  const answered = INDICATORS.filter((i) => deal.indicators[i.id]).length;
  const found = INDICATORS.filter((i) => deal.indicators[i.id] === "found");
  const impact = found.reduce((n, i) => n + i.penalty, 0);
  return (
    <section className="card deal">
      <h2 className="no-print">Varovné signály v priebehu obchodu</h2>
      <h2 className="print-only">Indikátory rizikovosti obchodu</h2>
      <div className="ind-intro no-print">
        <p>
          <b>Prečo na tom záleží:</b> Finančná správa pri kontrole DPH neskúma len partnera, ale aj to, <b>ako obchod prebiehal</b>.
          Ak sa objavili podozrivé okolnosti, ktoré ste si mohli všimnúť, a obchod ste aj tak uzavreli, môžete ručiť za DPH,
          ktorú partner nezaplatil. Tieto okolnosti v registroch nie sú – poznáte ich len vy z rokovania s partnerom.
        </p>
        <p>
          <b>Ako vyplniť:</b> pri každej otázke zvoľte <b>Nie</b>, ak sa to v tomto obchode nedeje, alebo <b>Áno</b>, ak ste to zažili.
          Ak to zatiaľ neviete posúdiť, otázku nechajte prázdnu a doplňte ju neskôr. Odpovede sa zapíšu do protokolu – sú vaším dokladom,
          že ste obchod posúdili s náležitou starostlivosťou.
        </p>
        <p>
          <b>Vplyv na výsledok:</b> každé „Áno“ zníži skóre o uvedený počet bodov. Pri otázkach označených <span className="ind-sev">vážne</span> bude
          výsledok preverenia „Rizikové zistenia“ – taký obchod neodporúčame uzavrieť bez ďalšieho preverenia.
        </p>
      </div>
      <p className="hint no-print" style={{ marginTop: 8 }}>
        Zodpovedaných {answered} z {INDICATORS.length}
        {found.length ? ` · odpoveď „Áno“: ${found.length} (skóre −${impact} b.)` : ""}.
      </p>
      {/* tlač: jeden riadok na indikátor (bez nápovedy), pri žiadnom posúdení jedna veta – protokol ostane na 2 stranách */}
      <div className="print-only ind-print">
        {answered === 0 ? (
          <p>Indikátory rizikovosti obchodu poverený zamestnanec neposúdil.</p>
        ) : (
          <p>
            {INDICATORS.map((i) => `${i.no}. ${i.title}: ${deal.indicators[i.id] === "found" ? `POTVRDENÉ (−${i.penalty} b.)` : deal.indicators[i.id] === "none" ? "bez indikácie" : "neposúdené"}`).join(" · ")}
          </p>
        )}
      </div>
      <ul className="indicators no-print">
        {INDICATORS.map((i) => {
          const a = deal.indicators[i.id];
          return (
            <li key={i.id} className={a === "found" ? "found" : a === "none" ? "clear" : ""}>
              <div>
                <b>
                  {i.no}. {i.question}
                </b>{" "}
                <span className="src">
                  (−{i.penalty} b.){i.severity === "critical" ? <> <span className="ind-sev">vážne</span></> : null}
                </span>
                <div className="src">
                  <i>Napríklad:</i> {i.hint}
                </div>
              </div>
              <div className="row-actions" role="group" aria-label={i.question}>
                <button type="button" className={`mbtn ${a === "none" ? "on-clean" : ""}`} aria-pressed={a === "none"} onClick={() => setInd(i.id, "none")}>Nie</button>
                <button type="button" className={`mbtn ${a === "found" ? "on-found" : ""}`} aria-pressed={a === "found"} onClick={() => setInd(i.id, "found")}>Áno</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
