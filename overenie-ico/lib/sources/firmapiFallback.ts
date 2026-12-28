import { kv } from "../auth/kv";
import { getFirmapiKey } from "../access";
import { sq } from "../searchlog";
import { META, VERIFY_URL } from "./meta";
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
export const PAID_IDS: readonly string[] = ["rpo", "fs-debtors", "fs-vat", "fs-ids", "socpoist", "vszp", "union", "exek", "insolvency"]; // Dôvera ide cez FirmAPI priamo – druhé volanie by nepomohlo
/**
 * Rozsahy v poradí pokusov: plný (aj index spoľahlivosti), overený (Diagnostika 26. 12. 2026 – HTTP 200 s plánom 2 000 kreditov),
 * a nakoniec len stav dlžníka. Pri HTTP 403 (rozsah mimo plánu) sa skúsi ďalší.
 */
const SCOPE_TRIES = ["debtor_status,tax,execution_authorizations,insolvency,erased_vat,tax_reliability", "debtor_status,tax,execution_authorizations,insolvency,erased_vat", "debtor_status"];
const SCOPES = SCOPE_TRIES[0];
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
    const orsr = scopes.endsWith(",orsr") ? ",orsr" : "";
    let r: { data: FirmapiCompany | null; status: number; url: string; error?: string } = { data: null, status: 0, url: "" };
    let used2 = scopes;
    for (const sc of SCOPE_TRIES) {
      used2 = sc + (sc === "debtor_status" ? "" : orsr);
      await count();
      r = await firmapiCompany(ctx.ico, used2).catch((e) => ({ data: null, status: 0, url: "", error: (e as Error).message.slice(0, 160) }));
      if (r.status !== 403) break;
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
  return { id, ...META[id], source: `${META[id].source} – cez FirmAPI.sk (záloha)`, verifyUrl: VERIFY_URL[id] || META[id].sourceUrl, automated: true };
};

/**
 * Výsledok zdroja z platenej databázy (alebo null – zdroj FirmAPI nepokrýva, kľúč chýba, strop, chyba). Do profilu doplní chýbajúce
 * údaje (RPO). `reason` = prečo register a záloha nepomohli.
 */
export async function paidFallback(id: string, ctx: Ctx, reason: string): Promise<CheckResult | null> {
  const res = await paidFallbackRaw(id, ctx, reason);
  // klient vidí, k akému dňu údaj je (bez technických poznámok – tie sú v „Ako sme hľadali“)
  const d = res?.backup?.at ? skd(res.backup.at) : "";
  // zdravotné poisťovne zverejňujú zoznam k 20. dňu mesiaca – dátum obnovy záznamu vo FirmAPI nie je dátum zoznamu
  if (res && d && ["vszp", "union", "dovera"].includes(id)) {
    const { lastPublication } = await import("./public");
    const pub = lastPublication(new Date(res.backup!.at)).toLocaleDateString("sk-SK");
    res.summary = `${res.summary.trim().replace(/\.$/, "")}. Zoznam zverejnený k ${pub}.`;
  } else if (res && d) res.summary = `${res.summary.trim().replace(/\.$/, "")}. Posledný záznam z ${d}.`;
  return res;
}

async function paidFallbackRaw(id: string, ctx: Ctx, reason: string): Promise<CheckResult | null> {
  if (!paidEnabled() || ctx.asOf || !PAID_IDS.includes(id)) return null;
  const r = await firmapiShared(ctx, "fallback");
  if (!r.data) return null;
  const c = r.data;
  const asOfIso = c.meta?.enriched_at || c.meta?.rpo_updated_at || new Date().toISOString();
  const asOf = skd(asOfIso);
  // dôvod len stručne (prvá veta bez zátvoriek) – celé zhrnutie zlyhaného zdroja by text zneprehľadnilo
  const stale = c.meta?.stale ? " Údaje môžu byť staršie – ak sú pre rozhodnutie podstatné, overte ich cez „Overiť v zdroji“." : "";
  // klientovi stručne: odkiaľ údaj je a k akému dňu; technický dôvod výpadku je v „Ako sme hľadali“ a v diagnostike
  const head = `Register pri preverení neodpovedal, údaj je zo záložnej databázy FirmAPI.sk${asOf ? ` (aktualizované ${asOf})` : ""}.${stale}`;
  const log = (dataset: string, found: number | null, note: string): SearchLog[] => [
    { dataset: `ZÁLOHA – FirmAPI.sk: ${dataset}`, asOf, queries: [sq("IČO", ctx.ico, found, found ?? 0, r.url.replace(/\?.*$/, `?scope=${r.scopes}`), note)], rule: `${head} Dôvod výpadku registra: ${reason.replace(/\s+/g, " ").trim().slice(0, 300) || "neuvedený"}; dátum = posledná aktualizácia záznamu firmy vo FirmAPI` },
  ];
  const tag = { at: asOfIso, reason: reason.replace(/\s+/g, " ").trim().slice(0, 400), source: "firmapi" };
  const now = new Date().toISOString();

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
      return { ...baseOf(id, ctx), status: sev === "critical" ? "critical" : "warning", summary: `${text}.`, findings: [{ severity: sev, text, penalty: pen }], search, data: { via: "firmapi", rows: rows.map((x) => `${x.source}: ${eur(x.debt_amount)} · od ${skd(x.listed_since)}`), penaltyIfFound: man?.penaltyIfFound, severityIfFound: man?.severityIfFound }, backup: tag, checkedAt: now, durationMs: 0 };
    }
    return { ...baseOf(id, ctx), status: "ok", summary: `Subjekt v zozname (${label}) nie je.`, findings: [], search, data: { via: "firmapi", definitive: true, penaltyIfFound: man?.penaltyIfFound, severityIfFound: man?.severityIfFound }, backup: tag, checkedAt: now, durationMs: 0 };
  }

  // exekúcie – poverenia na vykonanie exekúcie
  if (id === "exek") {
    const e = (c as any).execution_authorizations as { has_active_authorizations?: boolean; total_count?: number; authorizations?: any[] } | undefined;
    if (!e || !r.scopes.includes("execution_authorizations")) return null;
    const n = Number(e.total_count ?? e.authorizations?.length ?? 0);
    const active = Boolean(e.has_active_authorizations);
    const search = log("poverenia na vykonanie exekúcie (execution_authorizations)", n, `aktívne poverenia: ${active ? "áno" : "nie"}, spolu ${n}`);
    if (active) {
      const text = `Exekúcie: ${n} ${n === 1 ? "poverenie" : "poverení"} na vykonanie exekúcie (podľa FirmAPI.sk)`;
      return { ...baseOf(id, ctx), status: "warning", summary: `${text}.`, findings: [{ severity: "warning", text, penalty: 25 }], search, data: { via: "firmapi", rows: (e.authorizations || []).slice(0, 5).map((x: any) => JSON.stringify(x).slice(0, 160)) }, backup: tag, checkedAt: now, durationMs: 0 };
    }
    return { ...baseOf(id, ctx), status: "ok", summary: `Bez aktívnych poverení na vykonanie exekúcie.`, findings: [], search, data: { via: "firmapi", definitive: true }, backup: tag, checkedAt: now, durationMs: 0 };
  }

  // konkurz, reštrukturalizácia, likvidácia
  if (id === "insolvency") {
    const ins = (c as any).insolvency as { has_active_proceedings?: boolean; proceedings?: any[] } | undefined;
    if (!ins || !r.scopes.includes("insolvency")) return null;
    const list = ins.proceedings || [];
    const search = log("insolvenčné konania (insolvency)", list.length, `aktívne konanie: ${ins.has_active_proceedings ? "áno" : "nie"}, spolu ${list.length}`);
    if (ins.has_active_proceedings) {
      const p0 = list[0] || {};
      const kind = String(p0.type || p0.kind || "insolvenčné konanie");
      const text = `${kind}${p0.number ? ` č. ${p0.number}` : ""} – prebieha (podľa FirmAPI.sk)`;
      return { ...baseOf(id, ctx), status: "critical", summary: `${text}.`, findings: [{ severity: "critical", text, penalty: /likvid/i.test(kind) ? 60 : 80 }], search, data: { via: "firmapi" }, backup: tag, checkedAt: now, durationMs: 0 };
    }
    const past = list.length ? `; v minulosti ${list.length} ${list.length === 1 ? "konanie" : "konaní"}` : "";
    return { ...baseOf(id, ctx), status: list.length ? "warning" : "ok", summary: `Bez prebiehajúceho konkurzu, reštrukturalizácie ani likvidácie${past}.`, findings: list.length ? [{ severity: "warning", text: `V minulosti insolvenčné konanie (${list.length}) – podľa FirmAPI.sk`, penalty: 8 }] : [], search, data: { via: "firmapi", definitive: true }, backup: tag, checkedAt: now, durationMs: 0 };
  }

  // index daňovej spoľahlivosti
  if (id === "fs-ids") {
    const t = (c as any).tax_reliability as { index?: string; is_reliable?: boolean | null } | undefined;
    if (!t || !r.scopes.includes("tax_reliability")) return null;
    if (!t.index) return { ...baseOf(id, ctx), status: "info", summary: `Subjekt nie je hodnotený v indexe daňovej spoľahlivosti.`, findings: [], search: log("index daňovej spoľahlivosti", 0, "bez hodnotenia"), backup: tag, checkedAt: now, durationMs: 0 };
    const v = String(t.index);
    const bad = /menej|nespo/i.test(v);
    const f: Finding[] = [bad ? { severity: "warning", text: `Index daňovej spoľahlivosti: ${v}`, penalty: 20 } : { severity: "info", text: `Index daňovej spoľahlivosti: ${v}`, penalty: 0 }];
    return { ...baseOf(id, ctx), status: bad ? "warning" : "ok", summary: `Hodnotenie: ${v}.`, findings: f, search: log("index daňovej spoľahlivosti", 1, `index = ${v}`), backup: tag, checkedAt: now, durationMs: 0 };
  }

  // DPH – registrácia áno, zoznam s dôvodmi na zrušenie FirmAPI v tomto rozsahu nemá → ostáva manuálne
  if (id === "fs-vat") {
    const t = (c as any).tax as { ic_dph?: string; is_vat_payer?: boolean; dic?: string } | undefined;
    if (!t || !r.scopes.includes("tax")) return null;
    if (t.ic_dph && !ctx.profile.icDph) ctx.profile.icDph = t.ic_dph;
    if (t.dic && !ctx.profile.dic) ctx.profile.dic = t.dic;
    const payer = t.is_vat_payer ?? Boolean(t.ic_dph);
    const er = (c as any).erased_vat as { is_erased?: boolean; entries?: any[] } | undefined;
    const erased = Boolean(er?.is_erased);
    const vr = (c as any).vat_registration as { type?: string; vat_payer_since?: string; registered_at?: string } | undefined;
    const { vatRiskPart, FS_LIST_URL } = await import("./fs");
    const rp = await vatRiskPart(ctx.ico).catch(() => null);
    return {
      ...baseOf(id, ctx),
      status: rp ? (rp.hit ? "critical" : erased ? "warning" : payer ? "ok" : "info") : "manual",
      verifyUrl: FS_LIST_URL.vatRisk,
      summary: `${payer ? `Registrovaný platiteľ DPH${t.ic_dph ? ` ${t.ic_dph}` : ""}${vr?.vat_payer_since ? ` od ${skd(vr.vat_payer_since)}` : ""}${vr?.type ? ` (${vr.type})` : ""}.` : "Nie je platiteľom DPH."}${erased ? " Registrácia bola zrušená z úradnej moci (vymazaný platiteľ podľa § 52 ods. 8 daňového poriadku)." : ""} ${rp ? rp.text : "Zostáva overiť jediné: či firma nie je v zozname platiteľov DPH s dôvodmi na zrušenie registrácie – kliknite na „Otvoriť“, zadajte IČO a označte výsledok (alebo skúste preveriť znova neskôr)."}`,
      findings: [
        ...(rp?.finding ? [rp.finding] : []),
        ...(payer && !erased && !rp?.hit ? [{ severity: "positive" as const, text: `Registrovaný platiteľ DPH${t.ic_dph ? ` ${t.ic_dph}` : ""} (FirmAPI)`, penalty: -2 }] : []),
        ...(erased ? [{ severity: "warning" as const, text: "Registrácia pre DPH zrušená z úradnej moci (FirmAPI)", penalty: 8 }] : []),
      ],
      search: [...log("DPH (tax)", payer ? 1 : 0, `is_vat_payer = ${String(t.is_vat_payer)}, ic_dph = ${t.ic_dph || "–"}`), ...(rp ? [rp.log] : [])],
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
    const f: Finding[] = ended ? [{ severity: "critical", text: `Subjekt zanikol${(c as any).terminated_date ? ` (${skd((c as any).terminated_date)})` : ""} – podľa FirmAPI.sk`, penalty: 100 }] : [];
    return { ...baseOf(id, ctx), status: ended ? "critical" : "ok", summary: `${c.name}${addr ? `, ${addr}` : ""}${(c as any).established_date ? `, vznik ${skd((c as any).established_date)}` : ""}.`, findings: f, search: log("identifikácia subjektu", 1, `názov: ${c.name}`), data: { via: "firmapi" }, backup: tag, checkedAt: now, durationMs: 0 };
  }
  return null;
}

/** Počet záložných volaní FirmAPI v tomto mesiaci (Administrácia). */
export async function paidUsage(): Promise<{ month: string; used: number; cap: number; enabled: boolean; calls: number }> {
  const used = Number((await kv().get<number>(monthKey()).catch(() => 0)) || 0);
  const calls = Number((await kv().get<number>(callsKey()).catch(() => 0)) || 0);
  return { month: new Date().toISOString().slice(0, 7), used, cap: paidMonthCap(), enabled: paidEnabled(), calls };
}
