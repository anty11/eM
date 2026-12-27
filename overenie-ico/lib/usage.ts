import { kv } from "./auth/kv";
import { getOrg } from "./orgs";
import { limitsOf, periodStart, TIER_DEFS, type OrgPlan } from "./plans";

/**
 * Využitie balíka za fakturačné obdobie: preverenia partnerov a AML overenia firmy. Neblokuje – nad limit sa doúčtuje
 * v nasledujúcej faktúre (VOP čl. 4). Kľúče `org:{id}:usage:{začiatok obdobia}:{check|aml}`, platnosť 400 dní.
 */
export type UsageKind = "check" | "aml";
const key = (orgId: string, period: string, kind: UsageKind) => `org:${orgId}:usage:${period}:${kind}`;

export async function countUsage(orgId: string, kind: UsageKind, now = new Date()): Promise<void> {
  try {
    const o = await getOrg(orgId);
    const period = periodStart(o?.plan?.activatedAt || "", now);
    await kv().incr(key(orgId, period, kind), 400 * 86400);
  } catch {
    /* počítanie nesmie zastaviť preverenie */
  }
}

export interface UsageStatus {
  plan: (OrgPlan & { name: string }) | null;
  period: string;
  checks: { used: number; limit: number | null; over: number; overPrice?: number };
  aml: { used: number; limit: number | null; over: number; overPrice?: number };
}

export async function usageStatus(orgId: string, now = new Date()): Promise<UsageStatus> {
  const o = await getOrg(orgId).catch(() => null);
  const plan = o?.plan || null;
  const period = periodStart(plan?.activatedAt || "", now);
  const [c, a] = await Promise.all([kv().get<number>(key(orgId, period, "check")).catch(() => 0), kv().get<number>(key(orgId, period, "aml")).catch(() => 0)]);
  const lim = plan ? limitsOf(plan) : { checks: null, aml: null };
  const used = (n: unknown) => Number(n) || 0;
  const over = (u: number, l: number | null) => (l === null ? 0 : Math.max(0, u - l));
  return {
    plan: plan ? { ...plan, name: TIER_DEFS[plan.tier]?.name || plan.tier } : null,
    period,
    checks: { used: used(c), limit: lim.checks, over: over(used(c), lim.checks), overPrice: lim.overCheck },
    aml: { used: used(a), limit: lim.aml, over: over(used(a), lim.aml), overPrice: lim.overAml },
  };
}
