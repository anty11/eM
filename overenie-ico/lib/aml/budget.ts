import { kv } from "../auth/kv";
import { foldName } from "./match";
import type { AmlProvider } from "./provider";

/**
 * Šetrenie spoplatnených AML volaní:
 *  - pamäť výsledkov podľa mena (`AML_CACHE_HOURS`, predvolene 24 h) – opakované preverenie tej istej firmy kredit nemíňa,
 *  - mesačný strop volaní (`AML_MONTHLY_LIMIT`, predvolene 90 – bezplatný plán dilisense má 100 volaní mesačne); po jeho
 *    dosiahnutí sa ďalšie mená nepreveria (chyba „mesačný limit“), kým ho správca nezvýši.
 */
const ttlSec = () => Math.round(Math.max(0, Number(process.env.AML_CACHE_HOURS ?? 24)) * 3600);
export const amlMonthlyLimit = () => Math.max(0, Number(process.env.AML_MONTHLY_LIMIT ?? 90));
const month = () => new Date().toISOString().slice(0, 7);
const usageKey = () => `aml:calls:${month()}`;

export async function amlUsage(): Promise<{ month: string; used: number; limit: number }> {
  const used = Number(await kv().get<number>(usageKey()).catch(() => 0)) || 0;
  return { month: month(), used, limit: amlMonthlyLimit() };
}

export function withBudget(p: AmlProvider): AmlProvider {
  return {
    ...p,
    async screen(q) {
      const key = `aml:res:${p.id}:${q.kind}:${foldName(q.name)}:${q.dob || ""}`;
      const ttl = ttlSec();
      if (ttl) {
        const hit = await kv().get<Awaited<ReturnType<AmlProvider["screen"]>>>(key).catch(() => null);
        if (hit) return hit;
      }
      const used = await kv().incr(usageKey(), 40 * 86400);
      if (used > amlMonthlyLimit()) throw new Error(`mesačný limit AML volaní vyčerpaný (${amlMonthlyLimit()}) – zvýšte AML_MONTHLY_LIMIT po dokúpení kreditov`);
      const r = await p.screen(q);
      if (ttl) await kv().set(key, r, ttl).catch(() => undefined);
      return r;
    },
  };
}
