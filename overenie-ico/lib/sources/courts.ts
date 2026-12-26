import { fetchWithTimeout, fold } from "../http";
import { kv } from "../auth/kv";
import { sq } from "../searchlog";
import { companyKey } from "./fs";
import { MANUAL } from "./manual";
import type { CheckResult, Ctx, Finding, SearchLog } from "../types";

/**
 * Súdne konania – pojednávania a súdne rozhodnutia, v ktorých vystupuje subjekt (Ministerstvo spravodlivosti SR, aplikácia Infosud
 * na obcan.justice.sk – rovnaké REST rozhranie `ress-isu-service` ako poverenia na exekúciu a register diskvalifikácií).
 * Zdroj zverejňuje vytýčené pojednávania (dátum, súd, spisová značka, predmet, účastníci – pri právnických osobách menom) a anonymizované
 * rozhodnutia (právnické osoby sa neanonymizujú). Neobsahuje všetky konania: neverejné pojednávania, trestné veci a staršie rozhodnutia
 * nemusia byť zverejnené. Účasť v konaní sama osebe nie je negatívna (subjekt môže byť navrhovateľom) → informatívne, bez bodov.
 *
 * Vyhľadáva sa celým obchodným menom (fulltext `query`, strana 1, 50 záznamov); zhoda = záznam obsahuje IČO alebo obchodné meno
 * (kľúč bez diakritiky a právnej formy). Názov zdroja v API (`pojednavanie` / `rozhodnutie` …) sa zisťuje skúšaním a úspešný sa
 * zapamätá v Redise `courts:res`. Hostiteľ blokuje dátové centrá → proxy z Administrácie (doména obcan.justice.sk je v predvolených).
 */
export const COURTS_BASE = "https://obcan.justice.sk/pilot/api/ress-isu-service/v1";
export const COURTS_PAGE = "https://obcan.justice.sk/pilot/";
const RES_KEY = "courts:res";
const KINDS = [
  // overené 26. 12. 2026 z JS aplikácie Infosud (obcan.justice.sk/pilot/isu): pojednávania = `obcianPojednavania` (zoznam `obcianPojednavaniaList`)
  { key: "hearings", label: "pojednávania", cands: ["obcianPojednavania", "pojednavanie", "pojednavania"] },
  { key: "decisions", label: "súdne rozhodnutia", cands: ["rozhodnutie", "rozhodnutia"] },
] as const;
type Kind = (typeof KINDS)[number]["key"];

export interface CourtItem {
  date?: string;
  court?: string;
  fileNo?: string;
  subject?: string;
  kind?: string;
  ecli?: string;
  text: string;
}

function flat(o: any, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (o == null) return out;
  if (typeof o !== "object") {
    const v = String(o).replace(/\s+/g, " ").trim();
    if (v) out[prefix || "value"] = v.slice(0, 300);
    return out;
  }
  if (Array.isArray(o)) {
    o.slice(0, 8).forEach((x, i) => flat(x, `${prefix}[${i}]`, out));
    return out;
  }
  for (const [k, v] of Object.entries(o)) flat(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

const skd = (v?: string) => {
  const m = (v || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[3])}. ${Number(m[2])}. ${m[1]}` : v || "";
};

/** Záznam ľudsky (polia sa hľadajú podľa názvu, keďže schému API nepoznáme úplne). */
export function describeCourtItem(row: any): CourtItem {
  const r = flat(row);
  const get = (re: RegExp, not?: RegExp) => Object.entries(r).find(([k]) => re.test(k.split(".").pop() || k) && !(not && not.test(k)))?.[1];
  const date = get(/^datum(Pojednavania|Vydania|Rozhodnutia)?$|^datum.*(pojed|vydan|rozhod)|^termin|^cas/i, /zverejn|aktualiz|nadobud/i) || get(/datum/i, /zverejn|aktualiz/i);
  const court = get(/^sud$|^nazovSudu$|^sud\.?nazov$|sudNazov/i) || get(/^nazov$/i);
  const fileNo = get(/spisova|znack/i);
  const subject = get(/predmet|^opis|^vec$/i);
  const kind = get(/^forma|^druh|^typ/i);
  const ecli = get(/ecli/i);
  const text = [date ? skd(date) : "", court || "", fileNo ? `sp. zn. ${fileNo}` : "", kind || "", subject ? `predmet: ${subject}` : "", ecli || ""]
    .filter(Boolean)
    .join(" – ")
    .slice(0, 260);
  return { date: date?.slice(0, 10), court, fileNo, subject, kind, ecli, text: text || Object.values(r).slice(0, 6).join(" · ").slice(0, 260) };
}

/** Vyhodnotenie odpovede: null = nie je JSON so zoznamom (zlý názov zdroja). */
export function judgeCourtJson(body: string, ico: string, name: string): { total: number | null; read: number; hits: CourtItem[] } | null {
  let j: any;
  try {
    j = JSON.parse(body);
  } catch {
    return null;
  }
  if (!j || typeof j !== "object") return null;
  const total = typeof j.numFound === "number" ? j.numFound : typeof j.totalElements === "number" ? j.totalElements : typeof j.total === "number" ? j.total : Array.isArray(j) ? j.length : null;
  const list: any[] = Array.isArray(j) ? j : (Object.values(j).find((v) => Array.isArray(v) && (!v.length || (typeof v[0] === "object" && !("facetValueList" in (v[0] || {}))))) as any[]) || [];
  if (total === null && !Array.isArray(j) && !Object.values(j).some(Array.isArray)) return null;
  const key = companyKey(name).replace(/(sro|as|vos|ks|sp|druzstvo)$/, "");
  const icoRe = new RegExp(`(^|\\D)${ico}(\\D|$)`);
  const hits = list.filter((x) => {
    const s = JSON.stringify(x);
    return icoRe.test(s) || (key.length >= 5 && fold(s).replace(/[^a-z0-9]/g, "").includes(key));
  });
  return { total, read: list.length, hits: hits.map(describeCourtItem) };
}

async function getRes(): Promise<Partial<Record<Kind, string>>> {
  return (await kv().get<Partial<Record<Kind, string>>>(RES_KEY).catch(() => null)) || {};
}

/** Obchodné meno bez právnej formy na fulltextové hľadanie („SLOVNAFT, a.s.“ → „SLOVNAFT“) – inak „a.s.“ nájde tisíce záznamov. */
export function courtQueryName(name: string): string {
  const core = name
    .replace(/,?\s*(spol\.?\s*s\s*r\.?\s*o\.?|s\.?\s*r\.?\s*o\.?|a\.?\s*s\.?|k\.?\s*s\.?|v\.?\s*o\.?\s*s\.?|š\.?\s*p\.?|družstvo|n\.?\s*o\.?|o\.?\s*z\.?)\s*$/i, "")
    .replace(/[,\s]+$/, "")
    .trim();
  return core.length >= 3 ? core : name;
}

async function queryKind(kind: (typeof KINDS)[number], learned: string | undefined, name: string, ico: string) {
  const tried: string[] = [];
  for (const res of learned ? [learned, ...kind.cands.filter((c) => c !== learned)] : kind.cands) {
    const url = `${COURTS_BASE}/${res}?query=${encodeURIComponent(courtQueryName(name))}&page=1&size=50`;
    try {
      const r = await fetchWithTimeout(url, { headers: { Accept: "application/json" }, timeoutMs: 12000 });
      const body = await r.text();
      const judged = r.ok ? judgeCourtJson(body, ico, name) : null;
      if (judged) return { res, url, judged, tried };
      tried.push(`${res}: ${r.ok ? "odpoveď nie je zoznam" : `HTTP ${r.status}`}`);
    } catch (e) {
      tried.push(`${res}: ${(e as Error).message.slice(0, 90)}`);
      // spojenie zlyhalo (proxy, časový limit) – ďalší názov zdroja by dopadol rovnako
      break;
    }
  }
  return { res: undefined, url: `${COURTS_BASE}/${kind.cands[0]}`, judged: null, tried };
}

export async function checkCourts(ctx: Ctx): Promise<CheckResult> {
  const def = MANUAL.find((m) => m.id === "courts")!;
  const t0 = Date.now();
  await ctx.rpoDone;
  const name = (ctx.profile.name || "").trim();
  const base = { id: def.id, category: def.category, name: def.name, source: def.source, sourceUrl: def.sourceUrl, verifyUrl: def.verifyUrl(ctx.ico, name), checkedAt: new Date().toISOString() };
  const dataset = "Súdne konania – pojednávania a rozhodnutia (MS SR, aplikácia Infosud – obcan.justice.sk)";
  if (!name) {
    return { ...base, status: "manual", summary: `${def.note} (obchodné meno nie je známe – vyhľadáva sa podľa mena)`, findings: [], data: { penaltyIfFound: 0, severityIfFound: "warning" }, durationMs: Date.now() - t0, automated: false };
  }
  const learned = await getRes();
  const out = await Promise.all(KINDS.map((k) => queryKind(k, learned[k.key], name, ctx.ico).then((r) => ({ k, ...r }))));
  const fresh = Object.fromEntries(out.filter((o) => o.res).map((o) => [o.k.key, o.res]));
  if (Object.keys(fresh).length && JSON.stringify({ ...learned, ...fresh }) !== JSON.stringify(learned)) await kv().set(RES_KEY, { ...learned, ...fresh }).catch(() => undefined);

  const queries = out.map((o) => sq("obchodného mena", name, o.judged ? o.judged.total ?? o.judged.read : null, o.judged ? o.judged.hits.length : 0, o.url, o.judged ? `${o.k.label}${o.judged.total !== null && o.judged.total > o.judged.read ? `, prečítaných prvých ${o.judged.read}` : ""}` : `${o.k.label} – zlyhalo: ${o.tried.join("; ")}`));
  const search: SearchLog[] = [{ dataset, queries, rule: "záznam obsahuje IČO alebo obchodné meno subjektu (bez právnej formy); zdroj zverejňuje len vytýčené verejné pojednávania a zverejnené rozhodnutia" }];
  const ok = out.filter((o) => o.judged);
  if (!ok.length) {
    const err = out.flatMap((o) => o.tried).join("; ").slice(0, 240);
    return { ...base, status: "manual", summary: `${def.note} (automatický dopyt zlyhal: ${err})`, findings: [], search, data: { penaltyIfFound: 0, severityIfFound: "warning", autoError: err }, durationMs: Date.now() - t0, automated: false };
  }
  const hearings = out.find((o) => o.k.key === "hearings")?.judged?.hits || [];
  const decisions = out.find((o) => o.k.key === "decisions")?.judged?.hits || [];
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = hearings.filter((h) => h.date && h.date >= today).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const recentDec = [...decisions].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const missing = out.filter((o) => !o.judged).map((o) => o.k.label);
  const note = missing.length ? ` ${missing.join(" a ")} sa nepodarilo overiť – overte ručne.` : "";
  if (!hearings.length && !decisions.length) {
    return {
      ...base,
      status: missing.length ? "manual" : "ok",
      summary: `Bez záznamu – v zverejnených ${ok.map((o) => o.k.label).join(" ani ")} sa subjekt nenašiel.${note} Zdroj neobsahuje neverejné konania ani všetky staršie rozhodnutia.`,
      findings: [],
      search,
      data: { penaltyIfFound: 0, severityIfFound: "warning", hearings: [], decisions: [] },
      durationMs: Date.now() - t0,
      automated: true,
    };
  }
  const f: Finding[] = [];
  if (upcoming.length) f.push({ severity: "info", text: `Vytýčené pojednávania (${upcoming.length}): ${upcoming.slice(0, 3).map((h) => h.text).join("; ")}`, penalty: 0, ask: "Opýtajte sa partnera na prebiehajúce súdne konania a ich možný dopad na obchod." });
  if (hearings.length > upcoming.length) f.push({ severity: "info", text: `Skoršie pojednávania (${hearings.length - upcoming.length}) – ${hearings.filter((h) => !upcoming.includes(h)).slice(0, 2).map((h) => h.text).join("; ")}`, penalty: 0 });
  if (decisions.length) f.push({ severity: "info", text: `Zverejnené súdne rozhodnutia (${decisions.length}): ${recentDec.slice(0, 3).map((d) => d.text).join("; ")}`, penalty: 0 });
  return {
    ...base,
    status: "info",
    summary: `Subjekt vystupuje v zverejnených súdnych záznamoch: ${hearings.length} ${hearings.length === 1 ? "pojednávanie" : hearings.length < 5 ? "pojednávania" : "pojednávaní"}${upcoming.length ? ` (z toho ${upcoming.length} vytýčených)` : ""}, ${decisions.length} ${decisions.length === 1 ? "rozhodnutie" : decisions.length < 5 ? "rozhodnutia" : "rozhodnutí"}. Účasť v konaní sama osebe nie je negatívna – subjekt môže byť navrhovateľom; posúďte predmet konania.${note}`,
    findings: f,
    search,
    data: { penaltyIfFound: 0, severityIfFound: "warning", hearings: hearings.slice(0, 20), decisions: decisions.slice(0, 20) },
    durationMs: Date.now() - t0,
    automated: true,
  };
}
