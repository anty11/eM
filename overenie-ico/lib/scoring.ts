import type { CheckResult, Finding, Verdict } from "./types";

export type ManualAnswer = "clean" | "found";
export type ManualAnswers = Record<string, ManualAnswer | undefined>;
/** Poznámka povereného zamestnanca k manuálnemu overeniu (čo konkrétne zistil) – ide do protokolu. */
export type ManualNotes = Record<string, string | undefined>;

export const LEVEL_LABEL = {
  recommended: "BEZ RIZIKOVÝCH ZISTENÍ – v dostupných záznamoch",
  caution: "S VÝHRADOU – zistenia na posúdenie",
  not_recommended: "RIZIKOVÉ ZISTENIA – v dostupných záznamoch",
} as const;

/**
 * Doplní do kontrol výsledky manuálneho overenia povereným zamestnancom. Manuálne overenie má prednosť aj pred výsledkom AI
 * (človek v registri videl viac než model). Poznámka sa prepíše do zhrnutia aj do nálezu, aby bola v protokole.
 */
/**
 * @param replies odpovede partnera na odporúčané otázky (Finding.ask), podľa ID kontroly – do protokolu sa doplnia ako informácia,
 *   skóre nemenia (posúdenie dôvodu je na zamestnancovi; pri nepresvedčivom dôvode môže kontrolu označiť manuálne).
 */
export function applyManual(checks: CheckResult[], answers: ManualAnswers, notes: ManualNotes = {}, replies: ManualNotes = {}): CheckResult[] {
  return checks.map((c0) => {
    const reply = (replies[c0.id] || "").trim().slice(0, 600);
    const c: CheckResult = reply && c0.findings.some((f) => f.ask) ? { ...c0, findings: [...c0.findings, { severity: "info", text: `Dôvod uvedený partnerom: ${reply}`, penalty: 0 }] } : c0;
    const a = answers[c.id];
    if (!a) return c;
    if (c.status !== "manual" && c.status !== "error" && !c.ai) return c;
    const note = (notes[c.id] || "").trim().slice(0, 600);
    const noteText = note ? ` Zistenie: ${note}` : "";
    if (a === "clean") return { ...c, status: "ok", findings: note ? [{ severity: "info", text: `${c.name}: overené manuálne – bez záznamu. ${note}`, penalty: 0 }] : [], summary: `${c.summary} — Overené manuálne: bez záznamu.${noteText}`, manual: { answer: a, note: note || undefined } };
    const pen = Number((c.data as any)?.penaltyIfFound ?? 30);
    const sev = ((c.data as any)?.severityIfFound ?? "critical") as Finding["severity"];
    return {
      ...c,
      status: sev === "critical" ? "critical" : "warning",
      findings: [{ severity: sev, text: `${c.name}: manuálne zistený negatívny záznam${note ? ` – ${note}` : ""}`, penalty: pen }],
      summary: `${c.summary} — Overené manuálne: ZÁZNAM NÁJDENÝ.${noteText}`,
      manual: { answer: a, note: note || undefined },
    };
  });
}

/**
 * @param opts.ignore ID kontrol, ktoré sa nezapočítavajú do „čakajúcich“ (vo verzii Firma sa neverejné registre
 * len odporúčajú, verdikt pre ne neostáva predbežný).
 */
/** Strop pre súčet upozornení – samotné upozornenia (bez kritického nálezu) nikdy nedajú „Neodporúčame“, najviac „S výhradou“. */
export const WARNING_CAP = 40;
/** Strop pre pozitívne body (bonus najviac +10). */
export const POSITIVE_CAP = 10;

/**
 * Skóre = 100 − kritické nálezy − upozornenia (spolu najviac WARNING_CAP) + pozitíva (najviac POSITIVE_CAP).
 * Zistenie s `cap: "caution"` (chýbajúca účtovná závierka) obmedzí verdikt najviac na „S výhradou“ a skóre na 84.
 * Kritický nález (daňový dlžník, dlh v SP, konkurz / likvidácia / zrušenie, záporné imanie, chýbajúce závierky za 2+ obdobia,
 * dôvody na zrušenie registrácie DPH, odsúdenie na zrušenie právnickej osoby alebo za daňový trestný čin za 5 rokov) znamená „Neodporúčame“ vždy; upozornenia bez kritického nálezu najviac „S výhradou“.
 */
export function computeVerdict(checks: CheckResult[], opts: { ignore?: string[] } = {}): Verdict {
  const findings = checks.flatMap((c) => c.findings);
  const critical = findings.filter((f) => f.severity === "critical").reduce((s, f) => s + Math.max(0, f.penalty), 0);
  const warnings = Math.min(WARNING_CAP, findings.filter((f) => f.severity === "warning").reduce((s, f) => s + Math.max(0, f.penalty), 0));
  const bonus = Math.min(POSITIVE_CAP, findings.filter((f) => f.severity === "positive").reduce((s, f) => s + Math.max(0, -f.penalty), 0));
  let score = Math.max(0, Math.min(100, Math.round(100 - critical - warnings + bonus)));
  const hasCritical = findings.some((f) => f.severity === "critical");
  // zistenie so stropom (napr. chýbajúca závierka) – pozitíva ho nevyvážia: najviac „S výhradou“ a skóre pod hranicou odporúčania
  // nedostupné zdroje: bez identifikácie (RPO) alebo pri 3+ nedostupných zdrojoch nemožno „Odporúčame“ – nič sa nepreverilo
  const failed = checks.filter((c) => c.status === "error");
  const unverified = failed.some((c) => c.id === "rpo") || failed.length >= 3;
  const capped = !hasCritical && (findings.some((f) => f.cap === "caution") || unverified);
  if (capped) score = Math.min(score, 84);
  // informatívne zdroje bez bodov (napr. súdne konania, penaltyIfFound 0) verdikt nedržia v stave „predbežný“
  const pendingManual = checks.filter((c) => (c.status === "manual" || c.status === "error") && !opts.ignore?.includes(c.id) && (c.data as any)?.penaltyIfFound !== 0).length;

  let level: Verdict["level"] = score >= 85 ? "recommended" : score >= 60 ? "caution" : "not_recommended";
  if (hasCritical) level = "not_recommended";
  else if (capped && level === "recommended") level = "caution";

  const reasons = findings
    .filter((f) => f.severity === "critical" || f.severity === "warning")
    .sort((a, b) => b.penalty - a.penalty)
    .map((f) => f.text);
  const positives = findings.filter((f) => f.severity === "positive").map((f) => f.text);

  if (unverified && !hasCritical)
    reasons.unshift(`${failed.length} ${failed.length === 1 ? "zdroj sa nepodarilo" : failed.length < 5 ? "zdroje sa nepodarilo" : "zdrojov sa nepodarilo"} overiť${failed.some((c) => c.id === "rpo") ? " (vrátane identifikácie v obchodnom registri)" : ""} – výsledok nie je úplný, skúste znova`);
  if (!reasons.length) reasons.push("Automatizované kontroly nezistili negatívne záznamy.", ...positives);

  return {
    level,
    label: LEVEL_LABEL[level],
    score,
    reasons,
    // Pri kritickom náleze je verdikt „neodporúčame“ konečný aj bez manuálnych kontrol
    preliminary: pendingManual > 0 && !hasCritical,
    pendingManual,
  };
}

/**
 * „Čo ak“ pre výsledok preverenia: ako by vyzeralo skóre, keby sa vyriešilo najzávažnejšie upozornenie (napr. partner doloží chýbajúcu
 * závierku). Pri kritickom náleze sa nepočíta – ten znamená „Neodporúčame“ vždy a rieši ho advokát, nie doplnenie dokladu.
 * Vráti null, ak nie je čo zlepšiť alebo by sa skóre nezmenilo.
 */
export function scoreIfResolved(checks: CheckResult[], opts: { ignore?: string[] } = {}): { finding: string; score: number; level: Verdict["level"] } | null {
  const all = checks.flatMap((c) => c.findings);
  if (all.some((f) => f.severity === "critical")) return null;
  const warns = all.filter((f) => f.severity === "warning");
  if (!warns.length) return null;
  // najprv zistenie so stropom (obmedzuje verdikt), potom najvyššia zrážka
  const top = [...warns].sort((a, b) => (a.cap === b.cap ? b.penalty - a.penalty : a.cap ? -1 : 1))[0];
  const without = checks.map((c) => (c.findings.includes(top) ? { ...c, findings: c.findings.filter((f) => f !== top) } : c));
  const before = computeVerdict(checks, opts);
  const after = computeVerdict(without, opts);
  if (after.score <= before.score && after.level === before.level) return null;
  return { finding: top.text, score: after.score, level: after.level };
}
