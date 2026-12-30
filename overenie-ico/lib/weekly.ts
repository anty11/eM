import { listAudit } from "./audit";
import { lastHealth } from "./health";
import { appUrl, mailEnabled, sendMail } from "./mail";
import { sumMetric } from "./metrics";
import { listOrders, type Order } from "./orders";
import { listOrgs } from "./orgs";
import { usageStatus } from "./usage";

/**
 * Týždenný prehľad pre prevádzkovateľa (cron `/api/cron/weekly`, pondelok ráno): objednávky za 7 dní podľa druhu, začaté vs.
 * odoslané objednávky, náhľady podľa IČO, spustené preverenia a AML overenia, nové firmy a odbery noviniek, firmy blízko
 * limitu balíka (príležitosť na vyšší balík) a stav zdrojov z rannej kontroly. E-mail na ADMIN_EMAILS – len interne.
 */
export interface WeeklyReport {
  from: string;
  to: string;
  orders: { total: number; byPlan: Record<string, number>; open: number; list: Pick<Order, "id" | "at" | "company" | "plan" | "option" | "status">[] };
  started: number;
  previews: number;
  checks: number;
  aml: number;
  newOrgs: string[];
  newsletter: number;
  nearLimit: { org: string; plan: string; what: string; used: number; limit: number }[];
  health: { at?: string; problems: number; bad: string[] } | null;
}

const PLAN_LABEL: Record<string, string> = { jednorazove: "jednorazové", start: "Štart", plus: "Plus", pro: "Pro", premium: "Premium", aml: "AML", skolenie: "školenie", namieru: "na mieru", standard: "starší Základný", rozsirene: "starší Rozšírený" };

export async function weeklyReport(now = new Date()): Promise<WeeklyReport> {
  const fromTs = +now - 7 * 864e5;
  const from = new Date(fromTs).toISOString();
  const orders = (await listOrders(500).catch(() => [] as Order[])).filter((o) => o.at >= from);
  const byPlan: Record<string, number> = {};
  for (const o of orders) byPlan[o.plan] = (byPlan[o.plan] || 0) + 1;
  const platform = await listAudit({ limit: 2000 }).catch(() => []);
  const recent = platform.filter((e) => e.at >= from);
  const nearLimit: WeeklyReport["nearLimit"] = [];
  for (const org of await listOrgs().catch(() => [])) {
    if (org.disabled || !org.plan) continue;
    const u = await usageStatus(org.id, now).catch(() => null);
    if (!u?.plan) continue;
    for (const [what, x] of [["preverenia", u.checks], ["AML overenia", u.aml]] as const) {
      if (x.limit && x.limit > 0 && x.used >= x.limit * 0.8) nearLimit.push({ org: org.name, plan: u.plan.name, what, used: x.used, limit: x.limit });
    }
  }
  const h = await lastHealth().catch(() => null);
  return {
    from,
    to: now.toISOString(),
    orders: { total: orders.length, byPlan, open: orders.filter((o) => o.status === "new").length, list: orders.slice(0, 20).map(({ id, at, company, plan, option, status }) => ({ id, at, company, plan, option, status })) },
    started: await sumMetric("order_start", 7, now),
    previews: await sumMetric("preview", 7, now),
    checks: await sumMetric("check", 7, now),
    aml: await sumMetric("aml", 7, now),
    newOrgs: recent.filter((e) => e.type === "org_created").map((e) => e.target || e.company || e.detail || "").filter(Boolean),
    newsletter: recent.filter((e) => e.type === "newsletter" && /Prihlásenie/.test(e.detail || "")).length,
    nearLimit: nearLimit.sort((a, b) => b.used / b.limit - a.used / a.limit),
    health: h ? { at: h.at, problems: h.problems, bad: [...h.items, ...h.indexes].filter((x) => x.state !== "ok").map((x) => x.name).slice(0, 10) } : null,
  };
}

const day = (iso: string) => new Date(iso).toLocaleDateString("sk-SK", { timeZone: "Europe/Bratislava" });
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "–");

export function weeklyText(r: WeeklyReport, base = appUrl()): { subject: string; text: string } {
  const plans = Object.entries(r.orders.byPlan).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${PLAN_LABEL[p] || p} ${n}`).join(", ");
  const lines = [
    `Týždenný prehľad Obozretne za ${day(r.from)} – ${day(r.to)}`,
    "",
    "OBJEDNÁVKY",
    `• odoslané: ${r.orders.total}${plans ? ` (${plans})` : ""}`,
    `• začaté (vyplnený formulár): ${r.started} · dokončených ${pct(r.orders.total, r.started)}`,
    `• nevybavené (stav Nová): ${r.orders.open}`,
    ...r.orders.list.slice(0, 10).map((o) => `  – ${day(o.at)} ${o.company || "–"} · ${PLAN_LABEL[o.plan] || o.plan}${o.option ? ` ${o.option}` : ""}${o.status === "new" ? " · NOVÁ" : ""}`),
    "",
    "WEB A APLIKÁCIA",
    `• náhľady firmy podľa IČO na úvode: ${r.previews}`,
    `• spustené preverenia partnerov: ${r.checks}`,
    `• AML overenia: ${r.aml}`,
    `• nové firmy (účty): ${r.newOrgs.length}${r.newOrgs.length ? ` – ${r.newOrgs.slice(0, 10).join(", ")}` : ""}`,
    `• nové odbery noviniek: ${r.newsletter}`,
    "",
    "FIRMY BLÍZKO LIMITU BALÍKA (80 % a viac)",
    ...(r.nearLimit.length ? r.nearLimit.slice(0, 15).map((x) => `• ${x.org} – ${x.plan}: ${x.what} ${x.used} z ${x.limit}`) : ["• žiadna"]),
    "",
    "ZDROJE",
    r.health ? (r.health.problems ? `• ranná kontrola: ${r.health.problems} problémov${r.health.bad.length ? ` (${r.health.bad.join(", ")})` : ""}` : "• ranná kontrola: všetko v poriadku") : "• ranná kontrola zatiaľ nebežala",
    "",
    `Administrácia: ${base}/admin`,
  ];
  const subject = `Obozretne týždenne: ${r.orders.total} objednávok, ${r.checks} preverení, ${r.aml} AML`;
  return { subject, text: lines.join("\n") };
}

export async function mailWeekly(r: WeeklyReport): Promise<number> {
  if (!mailEnabled()) return 0;
  const to = (process.env.ADMIN_EMAILS || "").split(/[,;\s]+/).filter((x) => x.includes("@"));
  const { subject, text } = weeklyText(r);
  let sent = 0;
  for (const t of to.slice(0, 10)) if ((await sendMail({ to: t, subject, text }).catch(() => ({ sent: false }))).sent) sent++;
  return sent;
}
