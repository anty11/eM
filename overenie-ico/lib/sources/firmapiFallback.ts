import { kv } from "../auth/kv";
import { getFirmapiKey } from "../access";
import { sq } from "../searchlog";
import { META } from "./meta";
import { MANUAL } from "./manual";
import { debtorRows, eur, firmapiCompany, skd, type DebtorSource, type FirmapiCompany } from "./firmapi";
import type { CheckResult, Ctx, Finding, SearchLog } from "../types";

/**
 * Tretia úroveň zálohy – platená databáza FirmAPI.sk (licencovaný agregátor registrov). Poradie pri výpadku registra:
 *   1. register sám, 2. náš posledný úspešný výsledok (`lib/backup.ts`), 3. FirmAPI.
 * Na jedno preverenie najviac JEDNO volanie (1 kredit) – zdieľajú ho všetky zlyhané zdroje (`ctx.paidFallback`). Mesačný strop
 * záložných volaní `FIRMAPI_FALLBACK_MAX_MONTH` (predvolene 300) chráni kredity; `FIRMAPI_FALLBACK=0` zálohu vypne. Pri vyčerpaných
 * kreditoch (HTTP 402) alebo strope ostáva „Overiť manuálne“. Výsledok je označený `backup.source = "firmapi"` a nikdy sa neukladá
 * ako náš posledný úspešný výsledok.
 */
export const PAID_IDS: readonly string[] = ["rpo", "fs-debtors", "fs-vat", "fs-ids", "socpoist", "vszp", "union"]; // Dôvera ide cez FirmAPI priamo – druhé volanie by nepomohlo
const SCOPES = "debtor_status,tax,tax_reliability";
export const monthKey = (d = new Date()) => `firmapi:fallback:${d.toISOString().slice(0, 7)}`;
export const paidEnabled = () => process.env.FIRMAPI_FALLBACK !== "0";
export const paidMonthCap = () => Number(process.env.FIRMAPI_FALLBACK_MAX_MONTH || 300);

export interface PaidData {
  data: FirmapiCompany | null;
  url: string;
  scopes: string;
  status: number;
  error?: string;
}
/** Všetky volania FirmAPI za mesiac (Dôvera + záloha) – na prehľad kreditov v Administrácii. */
export const callsKey = (d = new Date()) => `firmapi:calls:${d.toISOString().slice(0, 7)}`;

/**
 * Jedno volanie FirmAPI na preverenie (memo v ctx), zdieľané Dôverou a zálohou: rozsah `debtor_status,tax,tax_reliability`
 * (+ `orsr`, ak chýba meno) – jedno volanie = 1 kredit bez ohľadu na rozsah, takže záloha pre VšZP, Union, Sociálnu poisťovňu,
 * daňových dlžníkov a index spoľahlivosti potom nestojí nič navyše. Pri 403 (rozsah mimo plánu) ešte raz len `debtor_status`.
 * Mesačný strop platí len pre volania vyvolané zálohou (Dôvera ide vždy).
 */
export async function firmapiShared(ctx: Ctx, purpose: "fallback" | "dovera"): Promise<PaidData> {
  if (ctx.paidFallback) return ctx.paidFallback as Promise<PaidData>;
  const scopes = SCOPES + (ctx.profile.name ? "" : ",orsr");
  if (!(await getFirmapiKey().catch(() => null))) return { data: null, url: "", scopes, status: 0, error: "kľúč FirmAPI nie je nastavený" };
  if (purpose === "fallback") {
    const used = Number((await kv().get<number>(monthKey()).catch(() => 0)) || 0);
    // strop sa nezapamätá do ctx – Dôvera môže v tom istom preverení ešte zavolať
    if (used >= paidMonthCap()) return { data: null, url: "", scopes, status: 0, error: `mesačný strop záložných volaní FirmAPI (${paidMonthCap()}) je vyčerpaný` };
  }
  ctx.paidFallback = (async (): Promise<PaidData> => {
    const count = async () => {
      await kv().incr(callsKey(), 40 * 86400).catch(() => 0);
      if (purpose === "fallback") await kv().incr(monthKey(), 40 * 86400).catch(() => 0);
    };
    await count();
    let r = await firmapiCompany(ctx.ico, scopes).catch((e) => ({ data: null, status: 0, url: "", error: (e as Error).message.slice(0, 160) }));
    let used2 = scopes;
    if (r.status === 403) {
      used2 = "debtor_status";
      await count();
      r = await firmapiCompany(ctx.ico, used2).catch((e) => ({ data: null, status: 0, url: "", error: (e as Error).message.slice(0, 160) }));
    }
    return { data: r.data, url: r.url, scopes: used2, status: r.status, error: r.error };
  })();
  return ctx.paidFallback as Promise<PaidData>;
}

const DEBTOR_RE: Record<string, RegExp> = {
  "fs-debtors": /financ|^fs|dan|tax/,
  socpoist: /socpoist|socia/,
  vszp: /vszp|všzp|vseobec|všeobec/,
  union: /union/,
  dovera: /dovera|dôvera/,
};

const baseOf = (id: string, ctx: Ctx) => {
  const man = MANUAL.find((m) => m.id === id);
  if (man) return { id, category: man.category, name: man.name, source: `${man.name} – cez FirmAPI.sk (záloha)`, sourceUrl: man.sourceUrl, verifyUrl: man.verifyUrl(ctx.ico, ctx.profile.name), automated: true };
  return { id, ...META[id], source: `${META[id].source} – cez FirmAPI.sk (záloha)`, verifyUrl: META[id].sourceUrl, automated: true };
};

/**
 * Výsledok zdroja z platenej databázy (alebo null – zdroj FirmAPI nepokrýva, kľúč chýba, strop, chyba). Do profilu doplní chýbajúce
 * údaje (RPO). `reason` = prečo register a záloha nepomohli.
 */
export async function paidFallback(id: string, ctx: Ctx, reason: string): Promise<CheckResult | null> {
  if (!paidEnabled() || ctx.asOf || !PAID_IDS.includes(id)) return null;
  const r = await firmapiShared(ctx, "fallback");
  if (!r.data) return null;
  const c = r.data;
  const asOfIso = c.meta?.enriched_at || c.meta?.rpo_updated_at || new Date().toISOString();
  const asOf = skd(asOfIso);
  const why = reason.replace(/\s+/g, " ").trim().slice(0, 120);
  const head = `ZÁLOHA – platená databáza FirmAPI.sk${asOf ? ` (stav k ${asOf})` : ""}, lebo register neodpovedal${why ? ` (${why})` : ""} a vlastná záloha nebola k dispozícii.`;
  const log = (dataset: string, found: number | null, note: string): SearchLog[] => [
    { dataset: `ZÁLOHA – FirmAPI.sk: ${dataset}`, asOf, queries: [sq("IČO", ctx.ico, found, found ?? 0, r.url.replace(/\?.*$/, `?scope=${r.scopes}`), note)], rule: "použité po zlyhaní registra a vlastnej zálohy; 1 volanie FirmAPI na preverenie" },
  ];
  const tag = { at: asOfIso, reason: why, source: "firmapi" };
  const now = new Date().toISOString();
  const info: Finding = { severity: "info", text: `${baseOf(id, ctx).name}: údaj z platenej databázy FirmAPI.sk${asOf ? ` k ${asOf}` : ""} – register pri preverení neodpovedal; ak je údaj pre rozhodnutie podstatný, overte ho v registri`, penalty: 0 };

  // dlžníci (Finančná správa, Sociálna poisťovňa, VšZP, Union, Dôvera)
  if (DEBTOR_RE[id]) {
    if (!c.debtor_status || !r.scopes.includes("debtor_status")) return null;
    const rows: DebtorSource[] = debtorRows(c, DEBTOR_RE[id]);
    const man = MANUAL.find((m) => m.id === id);
    const sev = id === "fs-debtors" || id === "socpoist" ? "critical" : man?.severityIfFound || "critical";
    const pen = id === "fs-debtors" ? 45 : id === "socpoist" ? 35 : man?.penaltyIfFound || 25;
    const label = baseOf(id, ctx).name;
    const search = log(`stav dlžníka (debtor_status) – ${label}`, rows.length, `zdroje dlžníka vo FirmAPI: ${(c.debtor_status.sources || []).map((s) => s.source).join(", ") || "žiadne"}`);
    if (rows.length) {
      const d = rows[0];
      const text = `${label}: subjekt JE dlžníkom${d.debt_amount ? ` – ${eur(d.debt_amount)}` : ""}${d.listed_since ? ` (v zozname od ${skd(d.listed_since)})` : ""}`;
      return { ...baseOf(id, ctx), status: sev === "critical" ? "critical" : "warning", summary: `${head} ${text}.`, findings: [{ severity: sev, text, penalty: pen }, info], search, data: { via: "firmapi", rows: rows.map((x) => `${x.source}: ${eur(x.debt_amount)} · od ${skd(x.listed_since)}`), penaltyIfFound: man?.penaltyIfFound, severityIfFound: man?.severityIfFound }, backup: tag, checkedAt: now, durationMs: 0 };
    }
    return { ...baseOf(id, ctx), status: "ok", summary: `${head} Subjekt v zozname (${label}) nie je.`, findings: [info], search, data: { via: "firmapi", definitive: true, penaltyIfFound: man?.penaltyIfFound, severityIfFound: man?.severityIfFound }, backup: tag, checkedAt: now, durationMs: 0 };
  }

  // index daňovej spoľahlivosti
  if (id === "fs-ids") {
    const t = (c as any).tax_reliability as { index?: string; is_reliable?: boolean | null } | undefined;
    if (!t || !r.scopes.includes("tax_reliability")) return null;
    if (!t.index) return { ...baseOf(id, ctx), status: "info", summary: `${head} Subjekt nie je hodnotený v indexe daňovej spoľahlivosti.`, findings: [info], search: log("index daňovej spoľahlivosti", 0, "bez hodnotenia"), backup: tag, checkedAt: now, durationMs: 0 };
    const v = String(t.index);
    const bad = /menej|nespo/i.test(v);
    const f: Finding[] = [bad ? { severity: "warning", text: `Index daňovej spoľahlivosti: ${v}`, penalty: 20 } : { severity: "info", text: `Index daňovej spoľahlivosti: ${v}`, penalty: 0 }, info];
    return { ...baseOf(id, ctx), status: bad ? "warning" : "ok", summary: `${head} Hodnotenie: ${v}.`, findings: f, search: log("index daňovej spoľahlivosti", 1, `index = ${v}`), backup: tag, checkedAt: now, durationMs: 0 };
  }

  // DPH – registrácia áno, zoznam s dôvodmi na zrušenie FirmAPI v tomto rozsahu nemá → ostáva manuálne
  if (id === "fs-vat") {
    const t = (c as any).tax as { ic_dph?: string; is_vat_payer?: boolean; dic?: string } | undefined;
    if (!t || !r.scopes.includes("tax")) return null;
    if (t.ic_dph && !ctx.profile.icDph) ctx.profile.icDph = t.ic_dph;
    if (t.dic && !ctx.profile.dic) ctx.profile.dic = t.dic;
    const payer = t.is_vat_payer ?? Boolean(t.ic_dph);
    return {
      ...baseOf(id, ctx),
      status: "manual",
      summary: `${head} ${payer ? `Registrovaný platiteľ DPH${t.ic_dph ? ` ${t.ic_dph}` : ""}.` : "Nie je platiteľom DPH."} Zoznam platiteľov s dôvodmi na zrušenie registrácie overte manuálne alebo skúste znova.`,
      findings: payer ? [{ severity: "positive", text: `Registrovaný platiteľ DPH${t.ic_dph ? ` ${t.ic_dph}` : ""} (FirmAPI)`, penalty: -2 }, info] : [info],
      search: log("DPH (tax)", payer ? 1 : 0, `is_vat_payer = ${String(t.is_vat_payer)}, ic_dph = ${t.ic_dph || "–"}`),
      data: { icDph: t.ic_dph, via: "firmapi" },
      backup: tag,
      checkedAt: now,
      durationMs: 0,
    };
  }

  // identifikácia (RPO) – doplní profil
  if (id === "rpo") {
    if (!c.name) return null;
    const p = ctx.profile as any;
    const a = (c as any).address;
    const addr = a && typeof a === "object" ? [a.street, [a.postal_code, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : typeof a === "string" ? a : undefined;
    const fill = (k: string, v: unknown) => { if (p[k] === undefined && v !== undefined && v !== null && v !== "") p[k] = v; };
    fill("name", c.name);
    fill("address", addr);
    fill("legalForm", (c as any).legal_form);
    fill("established", (c as any).established_date);
    const st = ((c as any).statutory_body || []) as { name?: string; role?: string; function?: string; current?: boolean }[];
    if (st.length) fill("statutory", st.filter((x) => x.current !== false && x.name).map((x) => ({ name: x.name!, role: x.function || x.role || "štatutár" })));
    const sh = ((c as any).shareholders || []) as { name?: string; share_percentage?: number; is_company?: boolean; ico?: string; current?: boolean }[];
    if (sh.length) fill("owners", sh.filter((x) => x.current !== false && x.name).map((x) => ({ name: x.name!, role: "spoločník", share: x.share_percentage, entity: x.is_company, ico: x.ico })));
    const ended = (c as any).terminated_date || /terminated|deleted/.test(String((c as any).status || ""));
    const f: Finding[] = ended ? [{ severity: "critical", text: `Subjekt zanikol${(c as any).terminated_date ? ` (${skd((c as any).terminated_date)})` : ""} – podľa FirmAPI.sk`, penalty: 100 }, info] : [info];
    return { ...baseOf(id, ctx), status: ended ? "critical" : "ok", summary: `${head} ${c.name}${addr ? `, ${addr}` : ""}${(c as any).established_date ? `, vznik ${skd((c as any).established_date)}` : ""}.`, findings: f, search: log("identifikácia subjektu", 1, `názov: ${c.name}`), data: { via: "firmapi" }, backup: tag, checkedAt: now, durationMs: 0 };
  }
  return null;
}

/** Počet záložných volaní FirmAPI v tomto mesiaci (Administrácia). */
export async function paidUsage(): Promise<{ month: string; used: number; cap: number; enabled: boolean; calls: number }> {
  const used = Number((await kv().get<number>(monthKey()).catch(() => 0)) || 0);
  const calls = Number((await kv().get<number>(callsKey()).catch(() => 0)) || 0);
  return { month: new Date().toISOString().slice(0, 7), used, cap: paidMonthCap(), enabled: paidEnabled(), calls };
}
