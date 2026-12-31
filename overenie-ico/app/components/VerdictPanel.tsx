"use client";

import { useState, type ReactNode } from "react";
import { POSITIVE_CAP, scoreIfResolved, WARNING_CAP } from "@/lib/scoring";
import type { CheckResult, CompanyProfile, Finding, Verdict } from "@/lib/types";

/**
 * Panel výsledku preverenia (dizajn 2027): vľavo skóre z 20 dielikov s hranicami verdiktu, verdikt a zhrnutie; ak sa dá skóre
 * zlepšiť vyriešením upozornenia, aj „skóre po vyriešení“;
 * vpravo „Čo znižuje skóre“ – nálezy s bodovou zrážkou a zdrojom – a riadok zdrojov bez záznamu. Hore firma a stav preverenia.
 * Rovnaký panel je v aplikácii aj v tlačenom protokole (aj v archíve zapečatených protokolov).
 */

/** Hranice verdiktu (lib/scoring.ts): pod 60 Neodporúčame, 60 – 84 S výhradou, od 85 Odporúčame. */
const T_CAUTION = 60;
const T_RECOMMENDED = 85;

/** Krátke názvy zdrojov do riadku „Bez záznamu“. */
const SHORT: Record<string, string> = {
  rpo: "obchodný register",
  ruz: "účtovné závierky",
  "fs-debtors": "daňové dlhy",
  "fs-vat": "DPH",
  "fs-ids": "index daňovej spoľahlivosti",
  "fs-dppo": "daň z príjmov",
  socpoist: "Sociálna poisťovňa",
  insolvency: "konkurz a likvidácia",
  rpvs: "RPVS",
  aml: "PEP (dilisense)",
  sanctions: "sankčné zoznamy",
  pep: "PEP",
  news: "médiá",
  ov: "Obchodný vestník",
  exek: "exekúcie",
  diskv: "diskvalifikácie",
  convicted: "odsúdené firmy",
  uvo: "verejné obstarávanie",
  vszp: "VšZP",
  union: "Union",
  dovera: "Dôvera",
  persons: "prepojenia osôb",
};
const shortName = (c: CheckResult) => {
  // zoznam odsúdených firiem je kópia – „bez záznamu“ sa vždy uvádza s dátumom, po ktorý siaha
  const until = c.id === "convicted" ? String((c.data as any)?.listUntil || "") : "";
  if (until) return `odsúdené firmy (zoznam do ${new Date(until).toLocaleDateString("sk-SK")})`;
  return SHORT[c.id] || c.name.replace(/\s*\(.*$/, "").toLowerCase();
};

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const fmtDate = (iso: string) => new Date(iso).toLocaleString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Nadpis a doplnok zistenia: „Názov – podrobnosti“ sa rozdelí na dva riadky, kratší text ostáva celý ako nadpis. */
function splitFinding(text: string): { title: string; detail?: string } {
  const i = text.indexOf(" – ");
  if (i >= 12 && i <= 110) return { title: text.slice(0, i), detail: text.slice(i + 3) };
  return { title: text };
}

const LEVEL_SHORT: Record<Verdict["level"], string> = { recommended: "Bez rizikových zistení", caution: "S výhradou", not_recommended: "Rizikové zistenia" };

function Icon({ severity }: { severity: Finding["severity"] }) {
  if (severity === "critical")
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M15 9l-6 6M9 9l6 6" />
      </svg>
    );
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </svg>
  );
}

/** Skóre ako 20 dielikov po 5 bodov; načatý dielik je zlatý. Rovnaký prvok je na webe aj v protokole. */
function Segments({ score }: { score: number }) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const full = Math.floor(s / 5);
  return (
    <div className="vp-seg" role="img" aria-label={`Skóre ${s} zo 100; hranica S výhradou ${T_CAUTION}, Bez rizikových zistení ${T_RECOMMENDED}`}>
      {Array.from({ length: 20 }, (_, i) => <i key={i} className={i < full ? "on" : i === full && s % 5 ? "part" : undefined} style={i <= full ? { animationDelay: `${0.04 * (i + 1)}s` } : undefined} />)}
    </div>
  );
}

export default function VerdictPanel({
  verdict,
  checks,
  profile,
  scannedAt,
  scanId,
  asOf,
  incomplete,
  ignore = [],
  onOpenManual,
  onRescan,
  saveHref,
  note,
}: {
  verdict: Verdict;
  checks: CheckResult[];
  profile: Partial<CompanyProfile> & { ico?: string };
  scannedAt: string;
  scanId: string;
  asOf?: string;
  incomplete?: boolean;
  /** kontroly, ktoré sa nezapočítavajú (vo verzii Firma neverejné registre) */
  ignore?: string[];
  onOpenManual?: () => void;
  onRescan?: () => void;
  /** odkaz na sekciu uloženia protokolu (meno povereného zamestnanca + pečať) */
  saveHref?: string;
  note?: ReactNode;
}) {
  const counted = checks.filter((c) => c.id !== "deal" && !c.offCount && !ignore.includes(c.id));
  const verified = counted.filter((c) => ["ok", "warning", "critical", "info"].includes(c.status));
  const rows = checks
    .flatMap((c) => c.findings.filter((f) => f.severity === "critical" || f.severity === "warning").map((f) => ({ f, c })))
    .sort((a, b) => (a.f.severity === b.f.severity ? b.f.penalty - a.f.penalty : a.f.severity === "critical" ? -1 : 1));
  const nCrit = rows.filter((r) => r.f.severity === "critical").length;
  const nWarn = rows.length - nCrit;
  const warnSum = rows.filter((r) => r.f.severity === "warning").reduce((s, r) => s + Math.max(0, r.f.penalty), 0);
  const positives = checks.flatMap((c) => c.findings.filter((f) => f.severity === "positive"));
  // rozpis skóre: 100 − zistenia + pozitívne údaje (aby −10 a výsledok 95 nepôsobili ako chyba)
  const critSum = rows.filter((r) => r.f.severity === "critical").reduce((s, r) => s + Math.max(0, r.f.penalty), 0);
  const minus = critSum + Math.min(WARNING_CAP, warnSum);
  const bonus = Math.min(POSITIVE_CAP, positives.reduce((s, f) => s + Math.max(0, -f.penalty), 0));
  const raw = Math.max(0, Math.min(100, 100 - minus + bonus));
  const clean = counted.filter((c) => c.status === "ok").map(shortName);
  // odkaz na závierky firmy – vždy (slovenské firmy; RÚZ kontrola je v preverení)
  const ruzCheck = checks.find((c) => c.id === "ruz");
  const ruzUrl = ruzCheck && profile.ico ? ruzCheck.verifyUrl || `https://www.registeruz.sk/cruz-public/domain/accountingentity/simplesearch?ico=${profile.ico}` : "";
  const capFinding = checks.flatMap((c) => c.findings).find((f) => f.cap === "caution");
  /** na obrazovke najprv 3 zistenia (celý výsledok bez posúvania), rozbaliť do 5; v tlači vždy 5 */
  const SHOWN = 5;
  const FIRST = 3;
  const [expanded, setExpanded] = useState(false);

  const missing = Math.max(0, T_RECOMMENDED - verdict.score);
  const whatIf = scoreIfResolved(checks.filter((c) => !ignore.includes(c.id)), { ignore });
  const advice =
    verdict.level === "recommended"
      ? `V dostupných záznamoch sledovaných registrov nie sú negatívne zistenia${nWarn ? "; upozornenia vpravo si overte" : ""}. O spolupráci rozhodujete vy.`
      : verdict.level === "caution"
        ? `V záznamoch sú zistenia na posúdenie – vysvetlenie zistení vpravo si môžete vyžiadať od partnera.${capFinding ? ` Verdikt obmedzuje: ${splitFinding(capFinding.text).title.toLowerCase()}.` : missing ? ` Do „Bez rizikových zistení“ ${plural(missing, "chýba", "chýbajú", "chýba")} ${missing} ${plural(missing, "bod", "body", "bodov")}.` : ""}`
        : nCrit
          ? "V dostupných záznamoch je závažný negatívny záznam. Pred rozhodnutím o obchode sa poraďte s advokátom."
          : "Zistenia v dostupných záznamoch spolu prekročili hranicu rizika. O spolupráci rozhodujete vy.";

  return (
    <section className={`card vpanel ${verdict.level}`}>
      <header className="vp-top">
        <div className="vp-co">
          <h2 className="vp-name">{profile.name || "Neznámy subjekt"}</h2>
          <span className="vp-sub">
            IČO {profile.ico}
            {profile.address ? ` · ${profile.address}` : ""}
            {profile.established ? ` · v registri od ${String(profile.established).slice(0, 4)}` : ""}
          </span>
          {ruzUrl && (
            <span className="vp-links no-print">
              <a href={ruzUrl} target="_blank" rel="noreferrer">Účtovné závierky (Register účtovných závierok) ↗</a>
              <a href={`https://www.orsr.sk/hladaj_ico.asp?ICO=${profile.ico}&SID=0`} target="_blank" rel="noreferrer">Výpis z obchodného registra ↗</a>
            </span>
          )}
        </div>
        <div className="vp-pills">
          <span className="vp-pill">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
            {verified.length} / {counted.length} zdrojov
          </span>
          {verdict.preliminary ? (
            onOpenManual ? (
              <button type="button" className="vp-pill vp-pill-amber" onClick={onOpenManual}>
                <span className="vp-dot" /> Predbežné · {verdict.pendingManual} manuálne
              </button>
            ) : (
              <span className="vp-pill vp-pill-amber"><span className="vp-dot" /> Predbežné · {verdict.pendingManual} manuálne</span>
            )
          ) : (
            <span className="vp-pill">Konečné hodnotenie</span>
          )}
          <span className="vp-meta vp-scanid">Číslo preverenia <b>{scanId}</b></span>
          <span className="vp-meta">{fmtDate(scannedAt)}{asOf ? ` · spätne k ${new Date(asOf).toLocaleDateString("sk-SK")}` : ""}</span>
        </div>
      </header>

      <div className="vp-body">
        <div className="vp-score">
          <div className="vp-score-top">
            <span className="vp-eyebrow">Skóre dôveryhodnosti</span>
            <div className="vp-num">
              <b>{verdict.score}</b>
              <span>/100</span>
            </div>
            <Segments score={verdict.score} />
            <div className="vp-ticks">
              <span>0</span>
              <span style={{ left: `${T_CAUTION}%` }}>{T_CAUTION} S výhradou</span>
              <span style={{ left: `${T_RECOMMENDED}%` }}>{T_RECOMMENDED} Bez rizikových zistení</span>
            </div>
          </div>
          <div className="vp-verdict">
            <div className="vp-level">
              <span className="vp-sq" />
              {LEVEL_SHORT[verdict.level]}
            </div>
            <div className="vp-summary"><small>✦ Zhrnutie</small><p>{advice}</p></div>
          </div>
        </div>

        <div className="vp-why">
          <div className="vp-why-head">
            <span className="vp-eyebrow">{rows.length ? "Čo znižuje skóre" : "Čo ovplyvnilo skóre"}</span>
            <span className="vp-count">
              {nWarn} {plural(nWarn, "upozornenie", "upozornenia", "upozornení")} · {nCrit} {plural(nCrit, "kritický", "kritické", "kritických")}
            </span>
          </div>

          {rows.length ? (
            <ul className="vp-rows">
              {rows.slice(0, SHOWN).map(({ f, c }, i) => {
                const { title, detail } = splitFinding(f.text);
                return (
                  <li key={i} className={`vp-row ${f.severity}${i >= FIRST && !expanded ? " vp-extra" : ""}`}>
                    <span className="vp-ic"><Icon severity={f.severity} /></span>
                    <div className="vp-txt">
                      <b>{title}</b>
                      <span>
                        {detail ? `${detail} · ` : ""}
                        {c.verifyUrl ? (
                          <a href={c.verifyUrl} target="_blank" rel="noreferrer">{c.name}</a>
                        ) : (
                          c.name
                        )}
                      </span>
                    </div>
                    <span className="vp-pen">{f.penalty > 0 ? `−${f.penalty}` : ""}</span>
                  </li>
                );
              })}
              {rows.length > FIRST && (
                <li className="vp-toggle no-print">
                  <button type="button" className="linkbtn" onClick={() => setExpanded((x) => !x)} aria-expanded={expanded}>
                    {expanded ? "Zobraziť menej" : `Zobraziť ďalšie zistenia (${Math.min(rows.length, SHOWN) - FIRST})`}
                  </button>
                </li>
              )}
              {rows.length > SHOWN && (
                <li className={`vp-more${expanded ? "" : " vp-extra"}`}>
                  + {rows.length - SHOWN} {plural(rows.length - SHOWN, "ďalšie zistenie", "ďalšie zistenia", "ďalších zistení")} pri jednotlivých kontrolách nižšie
                </li>
              )}
            </ul>
          ) : (
            <div className="vp-none">
              Skóre neznižuje žiadne zistenie.
              {positives.length ? <span> {positives.slice(0, 2).map((p) => p.text).join(" · ")}</span> : null}
            </div>
          )}
          {whatIf && (
            <div className="vp-whatif">
              Najviac skóre znižuje zistenie „{splitFinding(whatIf.finding).title}“ – bez neho by skóre bolo <b>{whatIf.score} – {LEVEL_SHORT[whatIf.level]}</b>.
            </div>
          )}
          {(minus > 0 || bonus > 0) && (
            <div className="vp-math">
              Výpočet skóre: 100{minus > 0 ? ` − ${minus} za zistenia` : ""}
              {bonus > 0 ? ` + ${bonus} za pozitívne údaje${positives.reduce((n, f) => n + Math.max(0, -f.penalty), 0) > POSITIVE_CAP ? " (najviac +" + POSITIVE_CAP + ")" : ""}, napr. ${positives.slice(0, 2).map((p) => splitFinding(p.text).title.split(/\s*\(|,|\s+od\s+\d/)[0].trim()).join(", ")}` : ""}
              {" "}= <b>{verdict.score}</b>
              {raw !== verdict.score ? ` (najviac ${verdict.score} – ${capFinding ? splitFinding(capFinding.text).title.toLowerCase() : "výsledok nie je úplný"})` : ""}
              {raw === 100 && 100 - minus + bonus > 100 ? " (skóre má strop 100)" : ""}.
            </div>
          )}
          {warnSum > WARNING_CAP && <div className="vp-capnote">Upozornenia sa do skóre započítavajú spolu najviac −{WARNING_CAP} bodov.</div>}

          {clean.length > 0 && (
            <div className="vp-clean">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--ok)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              <span>Bez záznamu: {clean.join(", ")}</span>
            </div>
          )}

          {incomplete && <div className="vp-warnbox">Preverenie sa nedokončilo – spojenie so serverom sa prerušilo. Nedokončené zdroje sú označené ako nedostupné; odporúčame „Preveriť znova“.</div>}
          {note}

          {(onOpenManual || onRescan || saveHref) && (
            <div className="vp-actions no-print">
              {verdict.preliminary && verdict.pendingManual > 0 && onOpenManual ? (
                <button type="button" className="linkbtn" onClick={onOpenManual}>
                  {verdict.pendingManual} {plural(verdict.pendingManual, "kontrola čaká", "kontroly čakajú", "kontrol čaká")} na manuálne overenie
                </button>
              ) : (
                <span />
              )}
              <div className="vp-btns">
                {onRescan && <button type="button" className="btn ghost" onClick={onRescan} title="Obíde uložené výsledky a položí všetky dopyty do registrov nanovo">Preveriť znova</button>}
                {saveHref && <a className="btn" href={saveHref}>Uložiť protokol PDF</a>}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
