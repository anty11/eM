/**
 * Balíky na zmluvu a ich mesačné limity (schválené 27. 12. 2026). Zdieľané serverom (počítanie využitia) aj rozhraním.
 * Limit `null` = bez limitu (Premium – primerané používanie), 0 = bez nároku (napr. AML pri Štarte bez doplnku).
 */
export type TierKey = "start10" | "start25" | "start50" | "plus" | "pro" | "premium" | "aml5" | "aml20" | "namieru";
export interface TierDef {
  name: string;
  checks: number | null;
  aml: number | null;
  /** cena nad limit (€ bez DPH) */
  overCheck?: number;
  overAml?: number;
  users: number;
}
export const TIER_DEFS: Record<TierKey, TierDef> = {
  start10: { name: "Štart 10", checks: 10, aml: 0, overCheck: 4.9, overAml: 2.9, users: 2 },
  start25: { name: "Štart 25", checks: 25, aml: 0, overCheck: 3.9, overAml: 2.9, users: 2 },
  start50: { name: "Štart 50", checks: 50, aml: 0, overCheck: 2.9, overAml: 2.9, users: 2 },
  /** medzi Štartom 50 a Pro (30. 12. 2026): 75 preverení, 3 používatelia, Strážca (do 50 partnerov) a spätné preverenie v cene, bez Excelu */
  plus: { name: "Plus", checks: 75, aml: 0, overCheck: 2.7, overAml: 2.9, users: 3 },
  pro: { name: "Pro", checks: 100, aml: 0, overCheck: 2.5, overAml: 2.9, users: 5 },
  premium: { name: "Premium", checks: null, aml: null, users: 10 },
  aml5: { name: "AML 5", checks: 0, aml: 5, overAml: 2.9, overCheck: 14.9, users: 2 },
  aml20: { name: "AML 20", checks: 0, aml: 20, overAml: 2.9, overCheck: 14.9, users: 2 },
  namieru: { name: "Na mieru", checks: null, aml: null, users: 10 },
};
export const AML_ADDON = 20;

export interface OrgPlan {
  tier: TierKey;
  /** AML k balíku Štart / Pro (+20 overení) */
  amlAddon?: boolean;
  /** deň aktivácie (YYYY-MM-DD) – od neho sa počíta fakturačné obdobie */
  activatedAt: string;
  /** vlastné limity pri balíku na mieru */
  checks?: number | null;
  aml?: number | null;
}

export function limitsOf(p: OrgPlan): { checks: number | null; aml: number | null; overCheck?: number; overAml?: number } {
  const d = TIER_DEFS[p.tier] || TIER_DEFS.namieru;
  const checks = p.tier === "namieru" && p.checks !== undefined ? p.checks : d.checks;
  let aml = p.tier === "namieru" && p.aml !== undefined ? p.aml : d.aml;
  if (p.amlAddon && aml !== null) aml += AML_ADDON;
  return { checks, aml, overCheck: d.overCheck, overAml: d.overAml };
}

/** Začiatok aktuálneho fakturačného obdobia (rovnaký deň v mesiaci ako aktivácia; v kratšom mesiaci posledný deň). */
export function periodStart(activatedAt: string, now = new Date()): string {
  const a = /^\d{4}-\d{2}-\d{2}$/.test(activatedAt) ? activatedAt : now.toISOString().slice(0, 10);
  const day = Number(a.slice(8, 10));
  const pick = (y: number, m: number) => {
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(day, last)));
  };
  let y = now.getUTCFullYear();
  let m = now.getUTCMonth();
  let s = pick(y, m);
  if (s.getTime() > Date.UTC(y, m, now.getUTCDate())) {
    m -= 1;
    if (m < 0) { m = 11; y -= 1; }
    s = pick(y, m);
  }
  const iso = s.toISOString().slice(0, 10);
  return iso < a ? a : iso;
}

/** balíky, v ktorých sú Strážca a spätné preverenie v cene */
export const WATCH_TIERS: TierKey[] = ["plus", "pro", "premium", "namieru"];
/** Strážca v Balíku Plus – najviac sledovaných partnerov (v Pro, Premium a na mieru do WATCH_MAX) */
export const PLUS_WATCH_MAX = 50;
/** Strážca (denné sledovanie stálych partnerov): v Balíku Plus, Pro, Premium a na mieru, dokúpený doplnok, alebo staršie firmy bez zmluvného balíka; nie pri jednorazových overeniach. */
export function hasWatch(org?: { plan?: OrgPlan; addons?: { watch?: boolean }; oneOff?: boolean } | null): boolean {
  if (!org) return true;
  if (org.oneOff) return false;
  if (org.addons?.watch) return true;
  return !org.plan || WATCH_TIERS.includes(org.plan.tier);
}
/** Spätné preverenie: rozsah Rozšírené (advokát), dokúpený doplnok, alebo Balík Plus, Pro, Premium a na mieru. */
export function hasRetro(org?: { plan?: OrgPlan; addons?: { retro?: boolean }; oneOff?: boolean; mode?: string } | null, lawyerMode = false): boolean {
  if (lawyerMode) return true;
  if (!org || org.oneOff) return false;
  return Boolean(org.addons?.retro) || Boolean(org.plan && WATCH_TIERS.includes(org.plan.tier));
}
/** Smernica o preverovaní partnerov: v Balíku Pro, Premium a na mieru v cene, inak dokúpená jednorazovo (49 €) – aj k účtu bez balíka. */
export const POLICY_TIERS: TierKey[] = ["pro", "premium", "namieru"];
export function hasPolicy(org?: { plan?: OrgPlan; addons?: { policy?: boolean }; oneOff?: boolean; mode?: string } | null): boolean {
  if (!org) return false;
  if (org.addons?.policy) return true;
  if (org.oneOff) return false;
  return org.plan ? POLICY_TIERS.includes(org.plan.tier) : org.mode === "advokat";
}
export const WATCH_UPSELL = "Strážca je súčasťou Balíka Plus, Pro a Premium. K Balíku Štart alebo AML balíku ho dokúpite za 19 € mesačne (do 25 sledovaných partnerov) – stačí nám napísať.";
/** doplnky k Balíku Štart a AML balíkom (v Balíku Pro, Premium a na mieru sú v cene) */
export const ADDON_WATCH_PRICE = 19;
export const ADDON_WATCH_MAX = 25;
/** spätné preverenie k Balíku Štart / AML – mesačne (v Pro, Premium a na mieru v cene) */
export const ADDON_RETRO_PRICE = 9.9;
/** Strážca len ako dokúpený doplnok (nie v cene balíka) – obmedzený počet sledovaných partnerov */
export function watchLimitOf(org?: { plan?: OrgPlan; addons?: { watch?: boolean } } | null): number | null {
  if (!org?.plan || ["pro", "premium", "namieru"].includes(org.plan.tier)) return null;
  if (org.plan.tier === "plus") return PLUS_WATCH_MAX;
  return org.addons?.watch ? ADDON_WATCH_MAX : null;
}
