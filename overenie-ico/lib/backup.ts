import { kv } from "./auth/kv";
import type { CheckResult, CompanyProfile, SearchLog } from "./types";

/**
 * Záloha posledného úspešného výsledku každého registra pre každé IČO (`lastgood:<zdroj>:<IČO>`).
 * Pri každom úspešnom overení sa výsledok uloží; keď register pri ďalšom preverení neodpovie (chyba, časový limit, zlyhaný
 * automatický dopyt), zobrazí sa posledný úspešný výsledok – zreteľne označený „ZÁLOHA“ s dátumom, za ktorý ručí, a s dôvodom.
 * Hodnotenie zostáva (záloha je skutočný výsledok registra k danému dňu), ale pribudne informácia, že údaj je zo zálohy.
 * Sankčné zoznamy, PEP a AML sa zo zálohy neberú – tie majú byť vždy aktuálne (vlastný denný index).
 * Vypnutie: BACKUP_DISABLED=1. Najvyšší vek zálohy: BACKUP_MAX_HOURS (predvolene 7 dní, daňové priznanie a závierky 30 dní).
 */
export interface GoodRecord {
  check: CheckResult;
  /** údaje o subjekte, ktoré zdroj doplnil (napr. RPO: názov, sídlo, štatutári) – pri zálohe sa doplnia do profilu */
  profile: Partial<CompanyProfile>;
  at: string;
}

const key = (id: string, ico: string) => `lastgood:${id}:${ico}`;
/** Ako dlho sa záloha v databáze drží (dlhšie ako najvyšší použiteľný vek – kvôli nastaveniu BACKUP_MAX_HOURS). */
const KEEP_SEC = 40 * 86400;
/** Zdroje, ktoré sa zo zálohy nikdy neberú. */
export const NO_BACKUP: readonly string[] = ["sanctions", "pep", "aml", "cre", "convicted"];

export const backupEnabled = () => process.env.BACKUP_DISABLED !== "1";
export function backupMaxHours(id: string): number {
  const env = Number(process.env.BACKUP_MAX_HOURS || 0);
  if (env > 0) return env;
  // závierky a priznania sa podávajú raz ročne; zoznamy dlžníkov zdravotných poisťovní sa zverejňujú raz mesačne (k 20. dňu)
  if (id === "fs-dppo" || id === "ruz") return 365 * 24;
  if (id === "vszp" || id === "union" || id === "dovera") return 35 * 24;
  // registre, ktoré sa menia zriedka (zákaz účasti, diskvalifikácia, RPVS, poverenia na exekúciu) – výsledok s dátumom platí 30 dní
  if (id === "uvo" || id === "diskv" || id === "rpvs" || id === "exek") return 30 * 24;
  return 7 * 24;
}

/** Je výsledok spoľahlivý na uloženie ako záloha? (len jednoznačný výsledok registra, nie záloha, pamäť ani AI) */
export function isGood(c: CheckResult): boolean {
  if (c.backup || c.cachedAt || c.ai) return false;
  return ["ok", "warning", "critical"].includes(c.status) || (c.status === "info" && Boolean((c.data as any)?.definitive));
}

export async function saveGood(id: string, ico: string, check: CheckResult, profile: Partial<CompanyProfile> = {}): Promise<void> {
  if (!backupEnabled() || NO_BACKUP.includes(id) || !isGood(check)) return;
  await kv()
    .set(key(id, ico), { check, profile, at: check.checkedAt || new Date().toISOString() } satisfies GoodRecord, KEEP_SEC)
    .catch(() => undefined);
}

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("sk-SK", { timeZone: "Europe/Bratislava", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/**
 * Posledný úspešný výsledok ako náhrada za nedostupný register (alebo null). Do `profile` doplní len chýbajúce údaje.
 * `reason` = prečo register neodpovedal (zobrazí sa v protokole).
 */
export async function loadBackup(id: string, ico: string, reason: string, profile?: Partial<CompanyProfile>): Promise<CheckResult | null> {
  if (!backupEnabled() || NO_BACKUP.includes(id)) return null;
  const rec = await kv().get<GoodRecord>(key(id, ico)).catch(() => null);
  if (!rec?.check || !rec.at) return null;
  if (Date.now() - +new Date(rec.at) > backupMaxHours(id) * 3600_000) return null;
  if (profile) for (const [k, v] of Object.entries(rec.profile || {})) if ((profile as any)[k] === undefined && v !== undefined) (profile as any)[k] = v;
  const when = fmt(rec.at);
  const why = reason.replace(/\s+/g, " ").trim().slice(0, 300);
  const log: SearchLog = {
    dataset: `ZÁLOHA – posledný úspešný výsledok registra z ${when}`,
    asOf: when,
    queries: [],
    rule: `register pri tomto preverení neodpovedal${why ? ` (${why})` : ""}; zobrazený je posledný úspešný výsledok uložený v Obozretne`,
  };
  return {
    ...rec.check,
    // klientovi len výsledok; že ide o zálohu, z kedy a prečo, je v „Ako sme hľadali“ (a v riadku zdroja v tlačenom protokole)
    summary: `${rec.check.summary.trim().replace(/\.$/, "")}. Posledný záznam z ${new Intl.DateTimeFormat("sk-SK", { timeZone: "Europe/Bratislava", day: "numeric", month: "numeric", year: "numeric" }).format(new Date(rec.at))}.`,
    findings: [...(rec.check.findings || [])],
    search: [log, ...(rec.check.search || [])],
    backup: { at: rec.at, reason: why },
    checkedAt: new Date().toISOString(),
  };
}
