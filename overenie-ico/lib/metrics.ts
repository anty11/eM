import { kv } from "./auth/kv";

/**
 * Denné počítadlá bez osobných údajov pre týždenný prehľad prevádzkovateľa (`lib/weekly.ts`):
 * `metrics:{názov}:{YYYY-MM-DD}` (deň v Bratislave), platnosť 120 dní.
 * - `order_start` – prvé vyplnenie formulára objednávky (začatá objednávka),
 * - `preview` – náhľad firmy podľa IČO na úvodnej stránke,
 * - `check` / `aml` – spustené preverenie partnera / AML overenie (z `countUsage`).
 */
export type MetricName = "order_start" | "preview" | "check" | "aml";
export const METRIC_NAMES: MetricName[] = ["order_start", "preview", "check", "aml"];

export const dayKey = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
const key = (name: MetricName, day: string) => `metrics:${name}:${day}`;

export async function bump(name: MetricName, now = new Date()): Promise<void> {
  await kv().incr(key(name, dayKey(now)), 120 * 86400).catch(() => 0);
}

/** Súčet za posledných `days` dní vrátane dnešného. */
export async function sumMetric(name: MetricName, days = 7, now = new Date()): Promise<number> {
  let total = 0;
  for (let i = 0; i < days; i++) {
    const d = new Date(+now - i * 864e5);
    total += Number((await kv().get<number | string>(key(name, dayKey(d))).catch(() => 0)) || 0);
  }
  return total;
}
