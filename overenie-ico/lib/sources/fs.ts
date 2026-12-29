import { runCheck, type CheckBody, type CheckMeta } from "../check";
import { kv } from "../auth/kv";
import { cached, errDetail, fold, getJson, HttpError } from "../http";
import { sq } from "../searchlog";
import { VERIFY_URL } from "./meta";
import type { CheckResult, Ctx, Finding, SearchLog, SearchQuery } from "../types";

/**
 * Finančná správa SR – OpenData API (iz.opendata.financnasprava.sk).
 * Vyžaduje bezplatný kľúč: https://opendata.financnasprava.sk/page/openapi (hlavička „key“).
 */
const API = "https://iz.opendata.financnasprava.sk/api";
const ZOZNAMY = "https://www.financnasprava.sk/sk/elektronicke-sluzby/verejne-sluzby/zoznamy";
/** Stránky jednotlivých zoznamov na webe FS (prehľad zoznamov 14. 10. 2026) – na overenie v zdroji priamo v správnom zozname. */
export const FS_LIST_URL = {
  debtors: `${ZOZNAMY}/zoznam-danovych-dlznikov`,
  vat: `${ZOZNAMY}/detail/_101c6128-e1f6-4a48-81ed-ad3c01220e03`,
  vatRisk: `${ZOZNAMY}/detail/_b6188880-e315-47f0-895d-a275008afcf2`,
  vatDeleted: `${ZOZNAMY}/detail/_c7c3ebc0-a880-4289-82b3-a3d100ece6b6`,
  ids: `${ZOZNAMY}/detail/_3ae2281c-3b96-40d9-86c3-af1d00cfb1df`,
  incomeTax: `${ZOZNAMY}/detail/_b8ef7dea-48c9-4dfd-880b-a90e00e611f0`,
  bankAccounts: `${ZOZNAMY}/detail/_3a11bae5-4c60-46fd-b57e-ae0700a98ee7`,
} as const;

interface Ds {
  slug: string;
  name: string;
  /** Stĺpce, v ktorých API dovoľuje vyhľadávať (z /lists). */
  searchable: string[];
}

const key = () => process.env.FS_API_KEY?.trim();
const hdr = () => ({ key: key() as string });

/**
 * Zistí dostupné zoznamy. Podľa špecifikácie API vracia /lists OBJEKT { slug: { name, slug, url, update_date, searchable[] } }.
 * Ak API zmení slugy, vyberieme zoznamy podľa názvu.
 */
/**
 * Prehľadávateľné stĺpce zo záznamu zoznamu – API ich uvádza pod rôznymi kľúčmi (searchable, searchable_columns, columns[].searchable…).
 */
function searchableOf(x: any): string[] {
  if (!x || typeof x !== "object") return [];
  for (const k of ["searchable", "searchable_columns", "searchableColumns", "search_columns", "searchColumns"]) {
    const v = x[k];
    // skutočný tvar API (overené 10/2026): reťazec oddelený čiarkou, napr. "ic_dph,ico" alebo "nazov_subjektu"
    if (typeof v === "string" && v.trim()) return v.split(",").map((c) => c.trim()).filter(Boolean);
    if (Array.isArray(v) && v.length) return v.map((c: any) => (typeof c === "string" ? c : String(c?.name || c?.column || c?.id || ""))).filter(Boolean);
    if (v && typeof v === "object") return Object.keys(v).filter((c) => v[c]);
  }
  const cols = x.columns || x.fields || x.schema;
  if (Array.isArray(cols)) {
    const s = cols.filter((c: any) => c && typeof c === "object" && (c.searchable === true || c.searchable === "true" || c.search === true)).map((c: any) => String(c.name || c.column || c.id || ""));
    if (s.length) return s.filter(Boolean);
  }
  return [];
}

async function lists(): Promise<Ds[]> {
  return cached("fs-lists", 6 * 3600e3, async () => {
    const raw = await getJson<any>(`${API}/lists`, { headers: hdr() });
    const arr: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.lists) ? raw.lists : Array.isArray(raw?.data) ? raw.data : Object.entries(raw || {}).map(([k, v]: [string, any]) => ({ slug: k, ...(v || {}) }));
    return arr
      .map((x) => ({
        slug: String(x.slug || x.id || ""),
        name: String(x.name || x.title || x.description || x.slug || ""),
        searchable: searchableOf(x),
      }))
      .filter((x) => x.slug);
  });
}

const DATASETS = {
  debtors: { slugs: ["ds_dsdd"], re: /da[nň]ov[ií]\S* dl[zž]n/i },
  vat: { slugs: ["ds_dphs"], re: /registrovan\S* .*dph|platitel\S* dph$/i },
  vatRisk: { slugs: ["ds_dphz"], re: /d[oô]vod\S* na zru[sš]en/i },
  vatDeleted: { slugs: ["ds_dphv"], re: /vymazan\S* .*dph/i },
  ids: { slugs: ["ds_iz_ran", "ds_ids", "ds_idsp", "ds_indexds"], re: /spo[lľ]ahliv/i },
  incomeTax: { slugs: ["ds_dppos", "ds_dppo", "ds_vdppo", "ds_dpppo"], re: /(vysk\S* dane|dan\S* z prijmov).*(pravnick|po\b)|pravnick\S* osob\S* .*dan/i },
  /** Zoznam platiteľov DPH s číslami bankových účtov oznámených FS (§ 6 ods. 6 ZDPH) – platba na neoznámený účet zakladá ručenie (§ 69 ods. 13 písm. c)). */
  bankAccounts: { slugs: ["ds_dph_iban", "ds_dphbu", "ds_bu", "ds_dphucty", "ds_ucty"], re: /bankov\S* [uú][cč]t|cisl\S* [uú][cč]t/i },
} as const;

async function resolve(kind: keyof typeof DATASETS): Promise<string | null> {
  const d = DATASETS[kind];
  let all: Ds[] = [];
  try {
    all = await lists();
  } catch {
    return d.slugs[0];
  }
  const bySlug = all.find((x) => (d.slugs as readonly string[]).includes(x.slug));
  if (bySlug) return bySlug.slug;
  const byName = all.find((x) => d.re.test(fold(x.name)) || d.re.test(x.name));
  return byName?.slug || (all.length ? null : d.slugs[0]);
}

function rowsOf(raw: any): any[] | null {
  if (Array.isArray(raw)) return raw;
  for (const k of ["data", "rows", "results", "items"]) if (Array.isArray(raw?.[k])) return raw[k];
  return null; // neznámy formát – nesmie sa vyhodnotiť ako „bez záznamu“
}

/** Vyhľadá IČO (resp. DIČ / IČ DPH) v zozname. Skúša viac názvov stĺpcov. */
/**
 * Vyhľadá IČO (resp. DIČ / IČ DPH) v zozname.
 * Podľa špecifikácie API: 200 = nájdené riadky, 404 „Search not found“ = subjekt v zozname NIE JE,
 * 400 „Column is not searchable“ = skúsime ďalší stĺpec.
 */
/** Detail zoznamu (GET /lists/{slug}) – obsahuje stĺpce, v ktorých sa dá vyhľadávať. */
async function listDetail(slug: string): Promise<Ds | null> {
  return cached(`fs-list-${slug}`, 6 * 3600e3, async () => {
    const x = await getJson<any>(`${API}/lists/${slug}`, { headers: hdr() }).catch(() => null);
    const d = x?.[slug] && typeof x[slug] === "object" ? x[slug] : x?.data && typeof x.data === "object" && !Array.isArray(x.data) ? x.data : x;
    if (!d) return null;
    return { slug, name: String(d.name || slug), searchable: searchableOf(d), keys: Object.keys(d).slice(0, 20) } as Ds & { keys?: string[] };
  });
}

/** Kľúč obchodného mena na porovnanie: bez diakritiky, medzier a bodiek, právna forma zjednotená („spol. s r. o.“ = „s.r.o.“). */
export function companyKey(name: string): string {
  return fold(name)
    .replace(/spol\.?\s*s\s*r\.?\s*o\.?/g, "sro")
    .replace(/s\.?\s*r\.?\s*o\.?(?![a-z])/g, "sro")
    .replace(/a\.?\s*s\.?(?![a-z])$/g, "as")
    .replace(/[^a-z0-9]/g, "");
}

export interface SearchTrail {
  column: string;
  kind: string;
  value: string;
  result: string;
}
/** Nájdené riadky + podľa čoho sa hľadalo (`by`: ico / dic / ic_dph / name) a stopa pokusov. */
export type SearchRows = any[] & { trail?: SearchTrail[]; by?: string; log?: SearchLog };

/** Dopyt do OpenData FS s jedným opakovaním pri prechodnej chybe (5xx, 429, výpadok spojenia, časový limit) – nie pri 400/404 (tie majú význam). */
/**
 * Prestávka API OpenData: keď API spojenie zhodí (ECONNRESET, „other side closed“ – 12/2026 zo serverov aj cez slovenskú proxy),
 * 1 hodinu sa nepýtame a kontroly idú rovno na dennú kópiu exportu alebo zálohu – preverenie nečaká desiatky sekúnd.
 */
const FS_CB = "cb:fsapi";
let fsCbMem: { at: number; v: string | null } | null = null;
async function fsBreaker(): Promise<string | null> {
  if (fsCbMem && Date.now() - fsCbMem.at < 60_000) return fsCbMem.v;
  const { kv } = await import("../auth/kv");
  const v = await kv().get<string>(FS_CB).catch(() => null);
  fsCbMem = { at: Date.now(), v };
  return v;
}
async function tripFsBreaker() {
  const { kv } = await import("../auth/kv");
  const v = new Date().toISOString().slice(0, 16).replace("T", " ");
  fsCbMem = { at: Date.now(), v };
  await kv().set(FS_CB, v, 3600).catch(() => undefined);
}

async function fsJson<T = any>(url: string): Promise<T> {
  const cb = await fsBreaker();
  if (cb) throw new Error(`API Finančnej správy naposledy zhodilo spojenie (${cb}) – ďalší pokus do hodiny`);
  try {
    return await getJson<T>(url, { headers: hdr(), timeoutMs: 12000 });
  } catch (e) {
    const st = e instanceof HttpError ? e.status : 0;
    if (st && st < 500 && st !== 429) throw e;
    await new Promise((r) => setTimeout(r, 800));
    try {
      return await getJson<T>(url, { headers: hdr(), timeoutMs: 12000 });
    } catch (e2) {
      // spojenie zhodené na úrovni siete (nie odpoveď HTTP) → prestávka
      if (!(e2 instanceof HttpError) && /ECONNRESET|UND_ERR_SOCKET|other side closed|socket hang up/i.test(errDetail(e2))) await tripFsBreaker();
      throw e2;
    }
  }
}

async function search(slug: string, ctx: Ctx): Promise<SearchRows> {
  let ds = (await lists().catch(() => [] as Ds[])).find((d) => d.slug === slug);
  if (!ds?.searchable.length) ds = (await listDetail(slug)) || ds;
  // zoznam prehľadávateľný len podľa názvu (daňoví dlžníci): bez obchodného mena sa nedá hľadať – počkať na RPO (resp. RÚZ) ešte chvíľu
  if (!ctx.profile.name && ds?.searchable.length && ds.searchable.every((c) => /nazov|obchodne|meno|subjekt/.test(fold(c)))) {
    await Promise.race([ctx.rpoDone ?? Promise.resolve(), new Promise((r) => setTimeout(r, 15000))]);
    if (!ctx.profile.name && ctx.profile.ruzName) ctx.profile.name = ctx.profile.ruzName;
  }
  const shortName = (ctx.profile.name || "")
    .replace(/,?\s*(spol\.\s*s\s*r\.\s*o\.|s\.\s*r\.\s*o\.|a\.\s*s\.|k\.\s*s\.|v\.\s*o\.\s*s\.|družstvo|advokátska kancelária).*$/i, "")
    .trim();
  // Hľadanie podľa mena vždy celým obchodným menom vrátane právnej formy; zoznam FS ju môže zapisovať inak („s. r. o.“ / „s.r.o.“ /
  // „spol. s r. o.“), preto varianty zápisu a nakoniec meno bez právnej formy – zhoda riadku sa aj tak vyžaduje na celé obchodné meno.
  const full = (ctx.profile.name || "").replace(/\s+/g, " ").trim();
  const nameVariants = Array.from(
    new Set(
      [
        full,
        full.replace(/s\.\s*r\.\s*o\./i, "s. r. o."),
        full.replace(/s\.\s*r\.\s*o\./i, "s.r.o."),
        full.replace(/spol\.\s*s\s*r\.\s*o\./i, "s.r.o."),
        full.replace(/a\.\s*s\./i, "a. s."),
        full.replace(/a\.\s*s\./i, "a.s."),
        shortName.length >= 5 ? shortName : "",
      ].filter((x) => x && x.length >= 3).map((x) => x.slice(0, 80)),
    ),
  );
  const values: Record<string, string | undefined> = {
    ico: ctx.ico,
    dic: ctx.profile.dic,
    ic_dph: ctx.profile.icDph || (ctx.profile.dic ? `SK${ctx.profile.dic}` : undefined),
    name: nameVariants[0],
  };
  const kindOf = (col: string) => {
    const c = fold(col);
    if (/ic_?dph|icdph/.test(c)) return "ic_dph";
    if (/(^|_)ico($|_)/.test(c)) return "ico";
    if (/(^|_)dic($|_)/.test(c)) return "dic";
    if (/nazov|obchodne|meno|subjekt/.test(c)) return "name";
    return null;
  };
  // poradie: presné identifikátory, až potom meno
  const order = ["ico", "dic", "ic_dph", "name"];
  let tries: [string, string, string][] = [];
  if (ds?.searchable.length) {
    for (const col of ds.searchable) {
      const k = kindOf(col);
      if (k === "name") for (const v of nameVariants) tries.push([col, v, k]);
      else if (k && values[k]) tries.push([col, values[k]!, k]);
    }
    tries.sort((x, y) => order.indexOf(x[2]) - order.indexOf(y[2]));
  }
  if (!tries.length) {
    // bez informácie o stĺpcoch: bežné názvy stĺpcov v OpenData FS (rôzne zoznamy používajú rôzne varianty)
    const guess: [string, string][] = [["ico", "ico"], ["ICO", "ico"], ["ico_subjektu", "ico"], ["dic", "dic"], ["DIC", "dic"], ["ic_dph", "ic_dph"], ["icdph", "ic_dph"], ["IC_DPH", "ic_dph"], ["nazov_subjektu", "name"], ["nazov", "name"], ["obchodne_meno", "name"]];
    tries = guess.flatMap(([c, k]) => (k === "name" ? nameVariants.map((v) => [c, v, k] as [string, string, string]) : values[k] ? [[c, values[k]!, k] as [string, string, string]] : []));
  }

  const matches = (r: any, kind: string) => {
    const s = JSON.stringify(r);
    if (s.includes(ctx.ico) || (ctx.profile.dic && s.includes(ctx.profile.dic))) return true;
    // pri hľadaní podľa mena (zoznam nemá IČO): zhoda celého obchodného mena vrátane právnej formy – obchodné meno je v SR jedinečné;
    // adresa v zozname FS môže byť iná ako sídlo v RPO (HZ Stavby s.r.o.: zoznam FS „Ivanka pri Nitre“, 10/2026), preto sa neporovnáva
    if (kind !== "name") return false;
    const rowName = String(Object.entries(r).find(([k]) => /nazov|obchodne|meno|subjekt/.test(fold(k)))?.[1] || "");
    return Boolean(rowName && ctx.profile.name && companyKey(rowName) === companyKey(ctx.profile.name));
  };

  const errors: string[] = [];
  let answered = false;
  // stopa vyhľadávania – do protokolu a diagnostiky (podľa čoho sa hľadalo a čo API vrátilo)
  const trail: SearchTrail[] = [];
  const queries: SearchQuery[] = [];
  const sample: string[] = [];
  const BY: Record<string, string> = { ico: "IČO", dic: "DIČ", ic_dph: "IČ DPH", name: "obchodného mena" };
  const rowText = (r: any) => {
    const nm = Object.entries(r).find(([k]) => /nazov|obchodne|meno|subjekt/.test(fold(k)))?.[1];
    const ob = Object.entries(r).find(([k]) => /obec|mesto/.test(fold(k)))?.[1];
    return [nm, ob].filter(Boolean).join(" · ") || JSON.stringify(r).slice(0, 120);
  };
  const log = (): SearchLog => ({
    dataset: `Finančná správa – OpenData, ${ds?.name || slug} (${slug})`,
    queries,
    rule: queries.some((q) => q.by === BY.name)
      ? "IČO/DIČ v zázname, inak celé obchodné meno vrátane právnej formy (zoznam bez IČO sa dá prehľadať len podľa názvu)"
      : "zhoda IČO / DIČ / IČ DPH v zázname",
    ...(sample.length ? { sample } : {}),
  });
  const done = (rows: any[], by?: string) => Object.assign(rows, { trail, by, log: log() }) as SearchRows;
  for (const [col, val, kind] of tries) {
    try {
      const url = (page: number) => `${API}/data/${slug}/search?page=${page}&column=${encodeURIComponent(col)}&search=${encodeURIComponent(val)}`;
      const raw = await fsJson<any>(url(1));
      let all = rowsOf(raw);
      if (!all) {
        trail.push({ column: col, kind, value: val, result: "neznámy formát odpovede" });
        queries.push(sq(BY[kind] || col, val, null, 0, url(1), "neznámy formát odpovede"));
        continue;
      }
      // hľadanie podľa názvu môže vrátiť viac strán (podobné názvy) – prečítame ďalšie, kým pribúdajú (najviac 10)
      if (kind === "name" && all.length >= 10) {
        for (let page = 2; page <= 10; page++) {
          const more = rowsOf(await fsJson<any>(url(page)).catch(() => null));
          if (!more?.length) break;
          all = [...all, ...more];
          if (more.length < 10) break;
        }
      }
      answered = true;
      const rows = all.filter((r) => matches(r, kind));
      trail.push({ column: col, kind, value: val, result: `${all.length} riadkov, zhoda ${rows.length}` });
      queries.push(sq(BY[kind] || col, val, all.length, rows.length, url(1), `stĺpec ${col}${all[0] ? `; polia záznamu: ${Object.keys(all[0]).slice(0, 12).join(", ")}` : ""}`));
      for (const r of all) if (!rows.includes(r) && sample.length < 5) sample.push(rowText(r));
      if (rows.length) return done(rows, kind);
      if (kind !== "name") return done([], kind); // presný identifikátor prehľadaný, subjekt v zozname nie je
    } catch (e) {
      if (e instanceof HttpError && (e.status === 401 || e.status === 403)) throw new Error("neplatný API kľúč Finančnej správy");
      if (e instanceof HttpError && e.status === 404) {
        answered = true; // „Search not found“ – v zozname nie je
        trail.push({ column: col, kind, value: val, result: "nenájdené (404)" });
        queries.push(sq(BY[kind] || col, val, 0, 0, `${API}/data/${slug}/search?page=1&column=${encodeURIComponent(col)}&search=${encodeURIComponent(val)}`, `stĺpec ${col}; API: „Search not found“`));
        if (kind !== "name") return done([], kind);
        continue;
      }
      // „fetch failed“ bez príčiny nič nepovie – errDetail pridá kód (ECONNRESET, ETIMEDOUT, ENOTFOUND, certifikát …)
      const msg = errDetail(e);
      trail.push({ column: col, kind, value: val, result: `chyba: ${msg.slice(0, 160)}` });
      queries.push(sq(BY[kind] || col, val, null, 0, undefined, `stĺpec ${col}; chyba: ${msg.slice(0, 120)}`));
      errors.push(`${col}: ${msg}`);
    }
  }
  if (!answered) {
    const fail = (msg: string) => Object.assign(new Error(msg), { search: [log()] });
    const keys = (ds as any)?.keys as string[] | undefined;
    // zoznam sa dá prehľadávať len podľa názvu a názov subjektu nie je známy (identifikácia v RPO zlyhala / meškala)
    if (ds?.searchable.length && ds.searchable.every((c) => kindOf(c) === "name") && !values.name)
      throw fail(`zoznam ${slug} sa prehľadáva len podľa názvu subjektu (${ds.searchable.join(", ")}) a názov nie je známy – identifikácia v Registri právnických osôb neprebehla; skúste „Skúsiť znova“`);
    throw fail(
      `API Finančnej správy odmietlo vyhľadávanie v zozname ${slug}${ds?.searchable.length ? ` (prehľadávateľné stĺpce: ${ds.searchable.join(", ")})` : ` (API neuviedlo prehľadávateľné stĺpce${keys?.length ? `; detail zoznamu obsahuje polia: ${keys.join(", ")}` : ""})`} – ${errors.slice(0, 3).join(" | ") || "neznámy formát"}`,
    );
  }
  return done([], "name");
}

/**
 * Rýchly dopyt do zoznamu daňových dlžníkov pre prepojené firmy osôb: jedno volanie podľa celého obchodného mena
 * (zoznam nemá IČO), zhoda celého mena vrátane právnej formy. Vracia riadok dlžníka, null = v zozname nie je,
 * undefined = nedá sa overiť (bez kľúča, chyba API).
 */
export async function taxDebtorQuick(ico: string, name: string): Promise<{ row: any; amount?: string } | null | undefined> {
  if (!key() || !name) return undefined;
  try {
    const slug = (await resolve("debtors")) || "ds_dsdd";
    let ds = (await lists().catch(() => [] as Ds[])).find((d) => d.slug === slug);
    if (!ds?.searchable.length) ds = (await listDetail(slug)) || ds;
    const col = (ds?.searchable || []).find((c) => /nazov|obchodne|meno|subjekt/.test(fold(c))) || "nazov_subjektu";
    const url = `${API}/data/${slug}/search?page=1&column=${encodeURIComponent(col)}&search=${encodeURIComponent(name.replace(/\s+/g, " ").trim().slice(0, 80))}`;
    let rows: any[] | null;
    try {
      rows = rowsOf(await fsJson<any>(url));
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null; // „Search not found“ – v zozname nie je
      return undefined;
    }
    if (!rows) return undefined;
    const hit = rows.find((r) => {
      const s = JSON.stringify(r);
      if (s.includes(ico)) return true;
      const rowName = String(Object.entries(r).find(([k]) => /nazov|obchodne|meno|subjekt/.test(fold(k)))?.[1] || "");
      return Boolean(rowName && companyKey(rowName) === companyKey(name));
    });
    return hit ? { row: hit, amount: debtAmount(hit) } : null;
  } catch {
    return undefined;
  }
}

/** Zoznam, ktorý API nezverejňuje – informácia namiesto chyby. */
function notPublished(what: string): CheckBodyLike {
  return {
    status: "info",
    summary: `${what}: Finančná správa tento zoznam cez OpenData API nezverejňuje. Údaj je v zozname na stránke Finančnej správy (odkaz).`,
    findings: [],
    verifyUrl: ZOZNAMY,
  };
}
type CheckBodyLike = { status: "info"; summary: string; findings: []; verifyUrl: string };

/**
 * Výška nedoplatku zo záznamu zoznamu dlžníkov: stĺpec podľa názvu (suma / nedoplatok / dlh / výška / daň / eur), inak jediná číselná
 * hodnota s desatinnou časťou (názvy stĺpcov v OpenData sa menia; PSČ a IČO sú celé čísla a vynechávajú sa). Vracia text „206 971,18“.
 */
export function debtAmount(row: any): string | undefined {
  if (!row || typeof row !== "object") return undefined;
  const toNum = (v: any) => (typeof v === "number" ? v : Number(String(v ?? "").replace(/\s/g, "").replace(/€/g, "").replace(",", ".")));
  const fmt = (n: number) => n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u00a0\u202f]/g, " ");
  const byName = Object.entries(row).find(([k, v]) => /suma|nedoplat|dlh|vysk|\bdan\b|^dan_|_dan$|eur|hodnot|ciastk/.test(fold(k)) && !/psc|ico|dic|datum|obdob/.test(fold(k)) && v !== null && v !== "");
  if (byName) {
    const n = toNum(byName[1]);
    return Number.isFinite(n) ? fmt(n) : String(byName[1]);
  }
  const numeric = Object.entries(row).filter(([k, v]) => !/psc|ico|dic|datum|rok|obdob|cislo|id$/.test(fold(k)) && /^\s*-?\d[\d\s]*[.,]\d{1,2}\s*(€)?\s*$/.test(String(v ?? "")) || (typeof v === "number" && !Number.isInteger(v)));
  if (numeric.length === 1) return fmt(toNum(numeric[0][1]));
  return undefined;
}

const pick = (row: any, re: RegExp) => {
  for (const [k, v] of Object.entries(row || {})) if (re.test(fold(k)) && v !== null && v !== "") return v as any;
  return undefined;
};

function noKey(meta: CheckMeta, what: string): Promise<CheckResult> {
  return runCheck({ ...meta, automated: false }, async () => ({
    status: "manual",
    summary: `${what}: automatické overenie nie je aktívne (chýba bezplatný API kľúč FS_API_KEY). Overte manuálne v zoznamoch Finančnej správy.`,
    findings: [],
    verifyUrl: ZOZNAMY,
  }));
}

const meta = (id: string, name: string): CheckMeta => ({
  id,
  category: "tax",
  name,
  source: "Finančná správa SR – OpenData",
  // pri chybe je to odkaz „Overiť v zdroji“ – konkrétny zoznam, nie úvodná stránka OpenData
  sourceUrl: VERIFY_URL[id] || ZOZNAMY,
});

/** Zoznam daňových dlžníkov z dennej kópie exportu FS (`fsexports.ts`). Null = kópia nie je čerstvá. */
async function debtorsFromCopy(ctx: Ctx, reason: string): Promise<CheckBody | null> {
  const { debtorFromIndex } = await import("./fsexports");
  const r = await debtorFromIndex(ctx.ico, [ctx.profile.name || ""]);
  if (!r) return null;
  const d = skDate(r.asOf);
  const log: SearchLog = { dataset: `Zoznam daňových dlžníkov – denná kópia exportu Finančnej správy z ${d}`, asOf: d, queries: [sq("IČO a celé obchodné meno", ctx.ico, r.hit ? 1 : 0, r.hit ? 1 : 0, undefined, `kópia obsahuje ${r.count} záznamov`)], rule: `API OpenData neodpovedalo (${reason.slice(0, 200)}); hľadané v dennej kópii celého zoznamu podľa IČO a celého obchodného mena` };
  if (r.hit) {
    const amount = r.hit.amount;
    return {
      status: "critical",
      summary: `Subjekt JE v zozname daňových dlžníkov Finančnej správy${amount ? ` – nedoplatok ${amount} €` : ""} (záznam: ${r.hit.name}). Posledný záznam z ${d}.`,
      findings: [{ severity: "critical", text: `Daňový dlžník (Finančná správa)${amount ? `, nedoplatok ${amount} €` : ""} – ${r.hit.name}`, penalty: 45 }],
      verifyUrl: FS_LIST_URL.debtors,
      data: { via: "fs-export", asOf: r.asOf },
      search: [log],
    };
  }
  return { status: "ok", summary: `Subjekt NIE JE v zozname daňových dlžníkov Finančnej správy. Posledný záznam z ${d}.`, findings: [], verifyUrl: FS_LIST_URL.debtors, data: { via: "fs-export", asOf: r.asOf, definitive: true }, search: [log] };
}

/** Index daňovej spoľahlivosti z dennej kópie exportu FS. Null = kópia nie je čerstvá. */
async function idsFromCopy(ctx: Ctx, reason: string): Promise<CheckBody | null> {
  const { idsFromIndex } = await import("./fsexports");
  const r = await idsFromIndex(ctx.ico);
  if (!r) return null;
  const d = skDate(r.asOf);
  const log: SearchLog = { dataset: `Index daňovej spoľahlivosti – denná kópia exportu Finančnej správy z ${d}`, asOf: d, queries: [sq("IČO", ctx.ico, r.value ? 1 : 0, r.value ? 1 : 0)], rule: `API OpenData neodpovedalo (${reason.slice(0, 200)}); hľadané v dennej kópii indexu podľa IČO` };
  if (!r.value) return { status: "info", summary: `Subjekt nie je hodnotený v indexe daňovej spoľahlivosti. Posledný záznam z ${d}.`, findings: [], verifyUrl: FS_LIST_URL.ids, data: { via: "fs-export" }, search: [log] };
  const fv = fold(r.value);
  const f: Finding[] = [fv.includes("menej") ? { severity: "warning", text: `Index daňovej spoľahlivosti: ${r.value}`, penalty: 20 } : fv.includes("vysoko") ? { severity: "positive", text: `Index daňovej spoľahlivosti: ${r.value}`, penalty: -5 } : { severity: "info", text: `Index daňovej spoľahlivosti: ${r.value}`, penalty: 0 }];
  return { status: fv.includes("menej") ? "warning" : "ok", summary: `Hodnotenie: ${r.value}. Posledný záznam z ${d}.`, findings: f, verifyUrl: FS_LIST_URL.ids, data: { via: "fs-export", row: { ids: r.value } }, search: [log] };
}

export async function checkTaxDebtors(ctx: Ctx): Promise<CheckResult> {
  const m = meta("fs-debtors", "Zoznam daňových dlžníkov");
  if (!key()) return noKey(m, "Daňoví dlžníci");
  return runCheck(m, async () => {
    let slug: string | null | undefined;
    let rows: Awaited<ReturnType<typeof search>>;
    try {
      slug = await resolve("debtors");
      if (!slug) throw new Error("zoznam daňových dlžníkov sa v API nenašiel");
      rows = await search(slug, ctx);
    } catch (e) {
      // API OpenData server odmieta (ECONNRESET) → denná kópia zoznamu z exportu FS, inak záloha (scan.ts)
      const fromCopy = await debtorsFromCopy(ctx, errDetail(e)).catch(() => null);
      if (fromCopy) return fromCopy;
      throw e;
    }
    const how = rows.by === "ico" ? `podľa IČO ${ctx.ico}` : rows.by === "dic" ? `podľa DIČ ${ctx.profile.dic}` : rows.by === "ic_dph" ? "podľa IČ DPH" : `podľa obchodného mena „${rows.trail?.find((t) => t.kind === "name")?.value || ctx.profile.name || ""}“`;
    if (!rows.length) {
      // Zoznam nemá IČO – hľadá sa celým obchodným menom vo všetkých zápisoch právnej formy aj menom bez právnej formy (API hľadá
      // podreťazec). Keď API na všetky dopyty odpovedalo a nič sa nenašlo, je to výsledok, nie manuálna úloha; metóda je v súhrne
      // a v zázname vyhľadávania. Manuálne ostáva len vtedy, keď sa podľa mena hľadať nedalo (meno neznáme – vyhodí chybu vyššie).
      const variants = (rows.trail || []).filter((t) => t.kind === "name").map((t) => t.value);
      return {
        status: "ok",
        summary: rows.by === "name"
          ? `Subjekt NIE JE v zozname daňových dlžníkov – zoznam FS neobsahuje IČO, hľadané podľa celého obchodného mena (${variants.length} ${variants.length === 1 ? "zápis" : variants.length < 5 ? "zápisy" : "zápisov"}: ${variants.map((v) => `„${v}“`).join(", ")}), bez záznamu.`
          : `Subjekt NIE JE v zozname daňových dlžníkov (OpenData Finančnej správy, vyhľadané ${how}).`,
        findings: [],
        verifyUrl: FS_LIST_URL.debtors,
        data: { slug, searchedBy: rows.by, trail: rows.trail, byNameOnly: rows.by === "name" },
        search: rows.log ? [rows.log] : undefined,
      };
    }
    const amount = debtAmount(rows[0]);
    const r0 = rows[0];
    const rowName = String(pick(r0, /nazov|obchodne|meno|subjekt/) ?? "");
    const addr = [pick(r0, /ulica/), [pick(r0, /psc/), pick(r0, /obec|mesto/)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    const where = `${rowName || ctx.profile.name || ""}${addr ? `, ${addr}` : ""}`;
    return {
      status: "critical",
      summary: `Subjekt JE v zozname daňových dlžníkov Finančnej správy${amount ? ` – nedoplatok ${amount} €` : ""} (záznam: ${where}; vyhľadané ${how}).`,
      findings: [{ severity: "critical", text: `Daňový dlžník (Finančná správa)${amount ? `, nedoplatok ${amount} €` : ""} – ${where}`, penalty: 45 }],
      verifyUrl: FS_LIST_URL.debtors,
      data: { slug, rows: rows.slice(0, 3), searchedBy: rows.by, trail: rows.trail },
      search: rows.log ? [rows.log] : undefined,
    };
  });
}

/** EÚ VIES – verejné REST API (bez kľúča): platnosť IČ DPH. */
async function vies(dic: string): Promise<{ valid: boolean; name?: string; address?: string } | null> {
  try {
    const j = await getJson<any>(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/SK/vat/${dic}`, { timeoutMs: 8000 });
    if (typeof j?.isValid !== "boolean") return null;
    return { valid: j.isValid, name: j.name && j.name !== "---" ? j.name : undefined, address: j.address && j.address !== "---" ? j.address : undefined };
  } catch {
    return null;
  }
}

const VAT_API_MS = Number(process.env.FS_VAT_API_MS || 14000);
const skDate = (v: unknown) => {
  const t = String(v ?? "").trim();
  const m1 = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m1 ? `${Number(m1[3])}. ${Number(m1[2])}. ${m1[1]}` : t;
};

/**
 * Zoznam s dôvodmi na zrušenie registrácie DPH z dennej kópie exportu FS – pri výpadku API FS ho nahradí (riziko ručenia
 * odberateľa za DPH). Null = kópia nie je čerstvá → zoznam ostáva na manuálne overenie.
 */
export async function vatRiskPart(ico: string): Promise<{ hit: boolean; text: string; finding?: Finding; log: SearchLog } | null> {
  const r = await vatRiskFromIndex(ico).catch(() => null);
  if (!r) return null;
  const asOf = skDate(r.asOf);
  return {
    hit: Boolean(r.hit),
    text: r.hit
      ? `POZOR: v zozname platiteľov s dôvodmi na zrušenie registrácie${r.hit.since ? ` (od ${skDate(r.hit.since)})` : ""}.`
      : `V zozname platiteľov s dôvodmi na zrušenie registrácie nie je.`,
    finding: r.hit ? { severity: "critical", text: "Platiteľ DPH v zozname Finančnej správy „dôvody na zrušenie registrácie“ – varovný signál pre ručenie odberateľa za DPH (§ 69 ods. 13 ZDPH)", penalty: 35 } : undefined,
    log: {
      dataset: "ZÁLOHA – Finančná správa, export zoznamu platiteľov DPH s dôvodmi na zrušenie registrácie (denná kópia v Obozretne)",
      total: r.count,
      asOf,
      queries: [sq("IČO", ico, r.hit ? 1 : 0, r.hit ? 1 : 0, FS_LIST_URL.vatRisk, r.hit ? "v zozname" : "v zozname nie je")],
      rule: "použité, lebo API Finančnej správy neodpovedalo; kópia nie staršia ako 10 dní",
    },
  };
}

/**
 * Záloha DPH pri výpadku API Finančnej správy: denný index zo zoznamu platiteľov DPH (`lib/sources/fsexports.ts`, nočná úloha).
 * Výsledok je vždy „Overiť manuálne“ – registráciu a jej zánik index pozná (stav ku dňu snímky), zoznam platiteľov s dôvodmi na
 * zrušenie registrácie nie. Null, ak index nie je postavený alebo je starší ako FS_COPY_MAX_DAYS (45 dní).
 */
export async function vatFromIndex(ctx: Ctx, reason: string): Promise<CheckBody | null> {
  const hist = await vatHistory(ctx.ico);
  const { copyMaxMs } = await import("./fsexports");
  if (!hist.meta?.at || Date.now() - +new Date(hist.meta.at) > copyMaxMs()) return null;
  const asOf = skDate(hist.meta.date);
  const cur = hist.current;
  const gone = !cur && hist.gone ? `registrácia pre DPH zanikla medzi ${skDate(hist.gone.lastSeen)} a ${skDate(hist.gone.firstMissing)}` : "";
  if (cur?.icDph) ctx.profile.icDph = cur.icDph;
  const f: Finding[] = cur
    ? [{ severity: "positive", text: `Registrovaný platiteľ DPH${cur.icDph ? ` ${cur.icDph}` : ""}${cur.registeredFrom ? ` od ${skDate(cur.registeredFrom)}` : ""} (záloha – zoznam FS k ${asOf})`, penalty: -2 }]
    : gone
      ? [{ severity: "warning", text: `${gone[0].toUpperCase()}${gone.slice(1)} (záloha – denné snímky zoznamu FS)`, penalty: 6 }]
      : [];
  const rp = await vatRiskPart(ctx.ico);
  if (rp?.finding) {
    f.unshift(rp.finding);
    if (f[1]?.severity === "positive") f.splice(1, 1);
  }
  return {
    status: rp ? (rp.hit ? "critical" : gone ? "warning" : cur ? "ok" : "info") : "manual",
    summary: `${cur ? `Registrovaný platiteľ DPH${cur.icDph ? ` ${cur.icDph}` : ""}${cur.registeredFrom ? ` od ${skDate(cur.registeredFrom)}` : ""}` : gone ? `Nie je platiteľom DPH – ${gone}` : "V zozname platiteľov DPH nie je"}.${rp ? ` ${rp.text}` : " Zoznam platiteľov s dôvodmi na zrušenie registrácie overte manuálne alebo skúste znova."} Posledný záznam z ${asOf}.`,
    findings: f,
    verifyUrl: FS_LIST_URL.vatRisk,
    data: { icDph: cur?.icDph, registeredFrom: cur?.registeredFrom, registrationKind: cur?.kind, backup: { source: "fs-export", asOf: hist.meta.date, reason: reason.slice(0, 300) }, cancelledWindow: hist.gone ? [hist.gone.lastSeen, hist.gone.firstMissing] : undefined },
    search: [
      {
        dataset: "ZÁLOHA – Finančná správa, export zoznamu platiteľov DPH (denná kópia v Obozretne)",
        total: hist.meta.vatCount,
        asOf,
        queries: [sq("IČO", ctx.ico, cur ? 1 : 0, cur ? 1 : 0, FS_LIST_URL.vat, cur ? `v zozname (registrovaný od ${skDate(cur.registeredFrom) || "?"})` : gone || "v zozname nie je")],
        rule: `použité, lebo API Finančnej správy neodpovedalo (${reason.replace(/\s+/g, " ").trim().slice(0, 300)})`,
      },
      ...(rp ? [rp.log] : []),
    ],
  };
}

export async function checkVat(ctx: Ctx): Promise<CheckResult> {
  const m = meta("fs-vat", "Registrácia DPH a dôvody na zrušenie");
  if (!key()) {
    // bez kľúča FS: aspoň registrácia DPH cez VIES
    return runCheck({ ...m, source: "EÚ VIES (registrácia DPH); zoznamy Finančnej správy manuálne" }, async () => {
      const v = ctx.profile.dic ? await vies(ctx.profile.dic) : null;
      if (!v) return { status: "manual", summary: "DPH: automatické overenie nie je aktívne (chýba kľúč FS_API_KEY) a VIES neodpovedal. Overte manuálne.", findings: [], verifyUrl: FS_LIST_URL.vat, automated: false } as any;
      if (v.valid) ctx.profile.icDph = `SK${ctx.profile.dic}`;
      return {
        status: "info",
        summary: v.valid
          ? `Registrovaný platiteľ DPH SK${ctx.profile.dic} (podľa EÚ VIES${v.name ? `, ${v.name}` : ""}). Zoznam dôvodov na zrušenie registrácie vyžaduje kľúč FS – overte manuálne.`
          : `Nie je platiteľom DPH (podľa EÚ VIES). Zoznamy Finančnej správy vyžadujú kľúč FS.`,
        findings: v.valid ? [{ severity: "positive", text: `Registrovaný platiteľ DPH SK${ctx.profile.dic} (VIES)`, penalty: -2 }] : [],
        verifyUrl: FS_LIST_URL.vat,
        data: { icDph: v.valid ? `SK${ctx.profile.dic}` : undefined, vies: v },
      };
    });
  }
  return runCheck(m, async () => {
    const [sVat, sRisk, sDel] = await Promise.all([resolve("vat"), resolve("vatRisk"), resolve("vatDeleted")]);
    let vat: SearchRows = [];
    let risk: SearchRows = [];
    let del: SearchRows = [];
    let viesNote = "";
    try {
      // FS API niekedy visí – po 14 s prejdeme na zálohu, aby kontrola stihla limit preverenia (25 s)
      [vat, risk, del] = await Promise.race([
        Promise.all([
          sVat ? search(sVat, ctx) : Promise.resolve([] as SearchRows),
          sRisk ? search(sRisk, ctx) : Promise.resolve([] as SearchRows),
          sDel ? search(sDel, ctx).catch(() => [] as SearchRows) : Promise.resolve([] as SearchRows),
        ]),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("API Finančnej správy neodpovedalo do 14 s")), VAT_API_MS)),
      ]);
    } catch (e) {
      // FS API zlyhalo – 1. záloha: náš denný index zo zoznamu platiteľov DPH (export FS), 2. záloha: EÚ VIES.
      // Zoznam platiteľov s dôvodmi na zrušenie registrácie (riziko ručenia) v zálohe nie je – ostáva na manuálne overenie.
      const fromIndex = await vatFromIndex(ctx, (e as Error).message).catch(() => null);
      if (fromIndex) return fromIndex;
      const v = ctx.profile.dic ? await vies(ctx.profile.dic) : null;
      if (!v) throw e;
      if (v.valid) ctx.profile.icDph = `SK${ctx.profile.dic}`;
      const rp = await vatRiskPart(ctx.ico);
      return {
        status: rp ? (rp.hit ? "critical" : v.valid ? "ok" : "info") : "manual",
        summary: `${v.valid ? `Registrovaný platiteľ DPH SK${ctx.profile.dic} (podľa EÚ VIES).` : "Nie je platiteľom DPH (podľa EÚ VIES)."} ${rp ? `API Finančnej správy neodpovedalo (${(e as Error).message.slice(0, 80)}). ${rp.text}` : `Zoznam platiteľov s dôvodmi na zrušenie registrácie Finančná správa nevrátila (${(e as Error).message.slice(0, 120)}) – overte manuálne alebo skúste znova.`}`,
        findings: rp?.finding ? [rp.finding] : v.valid ? [{ severity: "positive", text: `Registrovaný platiteľ DPH SK${ctx.profile.dic} (VIES)`, penalty: -2 }] : [],
        verifyUrl: rp?.hit ? FS_LIST_URL.vatRisk : FS_LIST_URL.vat,
        data: { icDph: v.valid ? `SK${ctx.profile.dic}` : undefined, vies: v },
        search: rp ? [rp.log] : undefined,
      };
    }
    const f: Finding[] = [];
    const icDph = vat[0] ? pick(vat[0], /ic_?dph/) : undefined;
    if (icDph) ctx.profile.icDph = String(icDph);
    // dátumy a druh registrácie zo záznamov (názvy stĺpcov v OpenData sa líšia – hľadá sa podľa významu)
    const skd = (v: unknown) => {
      const s = String(v ?? "").trim();
      const m1 = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m1 ? `${Number(m1[3])}. ${Number(m1[2])}. ${m1[1]}` : s;
    };
    const regFrom = vat[0] ? pick(vat[0], /datum_?reg|reg.*datum|dat_?reg/) : undefined;
    const regKind = vat[0] ? pick(vat[0], /druh|typ_?reg/) : undefined;
    const cancelledOn = vat[0] ? pick(vat[0], /zrus|dat_?zru|datum_?zru|ukon|zanik/) : undefined; // zoznam registrovaných môže niesť aj dátum zrušenia
    const delOn = del[0] ? pick(del[0], /dat_?vymaz|datum_?vymaz|vymaz/) : undefined;
    const delYear = del[0] ? pick(del[0], /rok_?porus|porusen/) : undefined;
    const delPublished = del[0] ? pick(del[0], /dat_?zverej|zverejn/) : undefined;
    const delDesc = del.length ? `vymazaný platiteľ DPH podľa § 52 ods. 8 daňového poriadku${delOn ? ` – výmaz ${skd(delOn)}` : ""}${delYear ? `, rok porušenia ${delYear}` : ""}${delPublished ? `, zverejnené ${skd(delPublished)}` : ""}` : "";
    // denný index z exportu FS (lib/sources/fsexports.ts): dátum registrácie, a história – deň, keď subjekt zo zoznamu platiteľov vypadol
    const hist = await vatHistory(ctx.ico).catch(() => ({ meta: null }) as Awaited<ReturnType<typeof vatHistory>>);
    const histLog: SearchLog | null = hist.meta
      ? {
          dataset: "Finančná správa – export zoznamu platiteľov DPH, denný index a história zrušení (od spustenia indexu)",
          total: hist.meta.vatCount,
          asOf: skd(hist.meta.date),
          queries: [sq("IČO", ctx.ico, hist.current ? 1 : 0, hist.current ? 1 : 0, FS_LIST_URL.vat, `${hist.current ? `v aktuálnom zozname (registrovaný od ${skd(hist.current.registeredFrom) || "?"})` : "v aktuálnom zozname nie je"}${hist.gone ? `; zo zoznamu vypadol medzi ${skd(hist.gone.lastSeen)} a ${skd(hist.gone.firstMissing)}` : ""}; história sa buduje od ${skd(hist.meta.firstSnapshot || hist.meta.date)}`)],
          rule: "subjekt v dennej snímke zoznamu platiteľov; zánik registrácie = deň, keď zo zoznamu vypadol (FS archív nevedie)",
        }
      : null;
    const goneWindow = !vat.length && hist.gone ? `registrácia pre DPH zanikla medzi ${skd(hist.gone.lastSeen)} a ${skd(hist.gone.firstMissing)} (podľa denných snímok zoznamu FS${hist.gone.icDph ? `, ${hist.gone.icDph}` : ""})` : "";
    if (risk.length)
      f.push({
        severity: "critical",
        text: "Platiteľ DPH v zozname Finančnej správy „dôvody na zrušenie registrácie“ – varovný signál pre ručenie odberateľa za DPH (§ 69 ods. 13 ZDPH)",
        penalty: 35,
      });
    if (!vat.length && del.length) f.push({ severity: "warning", text: `Registrácia pre DPH bola zrušená z úradnej moci (${delDesc})${goneWindow ? `; ${goneWindow}` : ""}`, penalty: 8 });
    else if (goneWindow) f.push({ severity: "warning", text: `Registrácia pre DPH zanikla – ${goneWindow}`, penalty: 6 });
    if (vat.length && cancelledOn) f.push({ severity: "warning", text: `Registrácia pre DPH zrušená dňa ${skd(cancelledOn)}${regFrom ? ` (registrovaný od ${skd(regFrom)})` : ""}${del.length ? `; ${delDesc}` : ""}`, penalty: 6 });
    if (vat.length && !risk.length && !cancelledOn) f.push({ severity: "positive", text: `Registrovaný platiteľ DPH${icDph ? ` (${icDph})` : ""}${regFrom ? ` od ${skd(regFrom)}` : ""}${regKind ? `, ${regKind}` : ""} bez dôvodov na zrušenie`, penalty: -2 });
    return {
      status: risk.length ? "critical" : f.some((x) => x.severity === "warning") ? "warning" : vat.length ? "ok" : "info",
      summary: vat.length
        ? cancelledOn
          ? `Registrácia pre DPH${icDph ? ` ${icDph}` : ""} bola zrušená dňa ${skd(cancelledOn)}${regFrom ? ` (registrovaný od ${skd(regFrom)})` : ""}.${del.length ? ` ${delDesc[0].toUpperCase()}${delDesc.slice(1)}.` : ""}`
          : `Registrovaný platiteľ DPH${icDph ? ` ${icDph}` : ""}${regFrom ? ` od ${skd(regFrom)}` : ""}${regKind ? ` (${regKind})` : ""}.${risk.length ? " POZOR: v zozname subjektov s dôvodmi na zrušenie registrácie." : ""}`
        : del.length
          ? `Nie je platiteľom DPH – registrácia bola zrušená z úradnej moci: ${delDesc}.${goneWindow ? ` ${goneWindow[0].toUpperCase()}${goneWindow.slice(1)}.` : ""}`
          : goneWindow
            ? `Nie je platiteľom DPH – ${goneWindow}.`
            : `Subjekt nie je registrovaný pre DPH (nie je v zozname registrovaných ani v zozname vymazaných platiteľov podľa § 52 ods. 8${hist.meta ? `; v denných snímkach zoznamu od ${skd(hist.meta.firstSnapshot || hist.meta.date)} nebol` : ""}; staršie riadne zrušenie registrácie FS nezverejňuje).`,
      findings: f,
      verifyUrl: risk.length ? FS_LIST_URL.vatRisk : del.length ? FS_LIST_URL.vatDeleted : FS_LIST_URL.vat,
      data: { icDph, slugs: { sVat, sRisk, sDel }, registeredFrom: regFrom || hist.current?.registeredFrom, registrationKind: regKind || hist.current?.kind, cancelledOn: cancelledOn || delOn || hist.gone?.firstMissing, cancelledWindow: hist.gone ? [hist.gone.lastSeen, hist.gone.firstMissing] : undefined, deletedExOfficio: del.length > 0, deletedYear: delYear, rows: { vat: vat.slice(0, 2), del: del.slice(0, 2) } },
      search: [vat.log, risk.log, del.log, histLog].filter(Boolean) as SearchLog[],
    };
  });
}

export async function checkIds(ctx: Ctx): Promise<CheckResult> {
  const m = meta("fs-ids", "Index daňovej spoľahlivosti");
  if (!key()) return noKey(m, "Index daňovej spoľahlivosti");
  return runCheck(m, async () => {
    let slug: string | null | undefined;
    let rows: Awaited<ReturnType<typeof search>>;
    try {
      slug = await resolve("ids");
      if (!slug) return notPublished("Index daňovej spoľahlivosti");
      rows = await search(slug, ctx);
    } catch (e) {
      const fromCopy = await idsFromCopy(ctx, errDetail(e)).catch(() => null);
      if (fromCopy) return fromCopy;
      throw e;
    }
    const url = FS_LIST_URL.ids;
    if (!rows.length) return { status: "info", summary: "Subjekt nie je hodnotený v indexe daňovej spoľahlivosti.", findings: [], verifyUrl: url, search: rows.log ? [rows.log] : undefined };
    // skutočný záznam API: { ico, dic, ids: "vysoko spoľahlivý", nazov_subjektu, obec, … }
    const raw = pick(rows[0], /^ids$|index|hodnot|spolahliv|kategor/) ?? Object.values(rows[0]).find((x) => /spo[lľ]ahliv/i.test(String(x)));
    const v = raw !== undefined ? String(raw) : "hodnotenie neuvedené";
    const fv = fold(v);
    const f: Finding[] = [];
    if (fv.includes("menej")) f.push({ severity: "warning", text: `Index daňovej spoľahlivosti: ${v}`, penalty: 20 });
    else if (fv.includes("vysoko")) f.push({ severity: "positive", text: `Index daňovej spoľahlivosti: ${v}`, penalty: -5 });
    else f.push({ severity: "info", text: `Index daňovej spoľahlivosti: ${v}`, penalty: 0 });
    return {
      status: fv.includes("menej") ? "warning" : "ok",
      summary: `Hodnotenie: ${v}.`,
      findings: f,
      verifyUrl: url,
      data: { slug, row: rows[0] },
      search: rows.log ? [rows.log] : undefined,
    };
  });
}

/**
 * Daňové priznanie k dani z príjmov PO – Finančná správa zverejňuje výšku dane podľa podaných priznaní.
 * Záznam za posledný rok = priznanie bolo podané. Chýbajúci záznam nemusí znamenať nepodanie
 * (zoznam nemusí obsahovať subjekty s nulovou daňou), preto sa hodnotí len ako informácia.
 */
export async function checkIncomeTax(ctx: Ctx): Promise<CheckResult> {
  const m = meta("fs-dppo", "Daňové priznanie k dani z príjmov");
  if (!key()) return noKey(m, "Daňové priznanie");
  return runCheck(m, async () => {
    // API FS niekedy visí – po 12 s sa o podaní priznania rozhodne podľa Registra účtovných závierok (závierka sa podáva s priznaním)
    let apiDown = "";
    let slug: string | null = null;
    let rows: SearchRows = [];
    try {
      [slug, rows] = await Promise.race([
        (async (): Promise<[string | null, SearchRows]> => {
          const sl = await resolve("incomeTax");
          return [sl, sl ? await search(sl, ctx) : []];
        })(),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("API Finančnej správy neodpovedalo do 12 s")), Number(process.env.FS_DPPO_API_MS) || 12000)),
      ]);
      if (!slug) return notPublished("Daň z príjmov PO");
    } catch (e) {
      apiDown = (e as Error).message.slice(0, 100);
      rows = [];
    }
    if (!rows.length) {
      // zoznam FS obsahuje len subjekty s nenulovou daňou → o podaní priznania hovorí Register účtovných závierok:
      // závierka sa ukladá spolu s daňovým priznaním a výkaz ziskov a strát má riadok „Daň z príjmov“
      const ruz = await Promise.race([ctx.ruzDone ?? Promise.resolve(null), new Promise<null>((r) => setTimeout(() => r(null), 12000))]);
      const d = (ruz?.data || {}) as { lastFiledYear?: number; lastFiledOn?: string; expectedYear?: number; metrics?: { period: string; incomeTax?: number; profit?: number }[] };
      const last = d.metrics?.[0];
      const taxTxt = last?.incomeTax !== undefined ? `${last.incomeTax.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u00a0\u202f]/g, " ")} €` : undefined;
      const filedOn = d.lastFiledOn ? new Date(d.lastFiledOn).toLocaleDateString("sk-SK") : undefined;
      // nová firma (vznik v tomto alebo minulom roku, ešte bez závierky) – priznanie ešte nemohla podať
      const estYear = String(ctx.profile.established || "").slice(0, 4);
      const young = !d.lastFiledYear && /^\d{4}$/.test(estYear) && Number(estYear) >= new Date().getFullYear() - 1 && (!d.expectedYear || d.expectedYear < Number(estYear));
      const ruzLine = d.lastFiledYear
        ? last?.incomeTax !== undefined
          ? `Daň z príjmov za ${last.period} podľa účtovnej závierky${filedOn ? ` (uložená ${filedOn})` : ""}: ${taxTxt}.${d.expectedYear && d.lastFiledYear < d.expectedYear ? ` Závierka za rok ${d.expectedYear} v registri nie je.` : ""}`
          : `Závierka za rok ${d.lastFiledYear}${filedOn ? ` uložená ${filedOn}` : ""} (podáva sa s daňovým priznaním); výšku dane výkaz neuvádza.${d.expectedYear && d.lastFiledYear < d.expectedYear ? ` Závierka za rok ${d.expectedYear} v registri nie je.` : ""}`
        : ruz
          ? young
            ? `Firma vznikla v roku ${estYear}, prvú závierku a daňové priznanie podáva za rok ${estYear} (zvyčajne do 31. 3. ${Number(estYear) + 1}).`
            : apiDown ? "Register účtovných závierok neuvádza žiadnu uloženú závierku." : "V zozname FS (nenulová daň) nie je a Register účtovných závierok neuvádza žiadnu uloženú závierku."
          : apiDown ? "" : "V zozname FS (nenulová daň) nie je; Register účtovných závierok neodpovedal – podanie overte v RÚZ.";
      // API FS zlyhalo a RÚZ neodpovedal (alebo je sám len zo zálohy) → chyba: prednosť má naša záloha tohto zdroja (presné údaje FS)
      if (apiDown && (!ruz || ruz.backup)) throw new Error(apiDown);
      const filedExpected = Boolean(d.expectedYear && d.lastFiledYear && d.lastFiledYear >= d.expectedYear);
      return {
        status: d.lastFiledYear && d.expectedYear && d.lastFiledYear < d.expectedYear ? "warning" : "info",
        // že zoznam FS neodpovedal, je v „Ako sme hľadali“, nie v súhrne
        summary: ruzLine,
        findings: [],
        verifyUrl: FS_LIST_URL.incomeTax,
        data: { slug, filed: filedExpected ? true : undefined, year: d.lastFiledYear, tax: last?.incomeTax, via: d.lastFiledYear ? "ruz" : undefined, definitive: Boolean(ruz) },
        search: [
          ...(rows.log ? [rows.log] : []),
          ...(apiDown ? [{ dataset: "Zoznam výšky dane z príjmov PO – OpenData Finančnej správy", queries: [], rule: `zoznam neodpovedal (${apiDown}); údaj z Registra účtovných závierok` }] : []),
          ...(ruz?.search?.length ? [{ ...ruz.search[0], dataset: `${ruz.search[0].dataset} – závierka sa podáva s daňovým priznaním; riadok „Daň z príjmov“ výkazu`, rule: "uložená závierka za očakávaný rok = priznanie podané; daň z výkazu ziskov a strát" }] : []),
        ],
      };
    }
    const withYear = rows
      .map((r) => ({ r, y: Number(String(pick(r, /^rok|obdobi|zdanovac/) ?? "").match(/\d{4}/)?.[0] || 0) }))
      .sort((a, b) => b.y - a.y);
    const top = withYear[0];
    // výška dane: číselná hodnota v stĺpci typu „dan / vyska / suma“ (nie dátum zdaňovacieho obdobia)
    const isAmount = (v: any) => /^-?[\d\s.,]+$/.test(String(v).trim()) && !/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(String(v).trim()) && !/^\d{4}-\d{2}-\d{2}/.test(String(v));
    const taxEntry = Object.entries(top.r).find(([k, v]) => /dan|vysk|suma/.test(fold(k)) && !/obdobi|datum|od$|do$/.test(fold(k)) && isAmount(v));
    const tax = taxEntry?.[1];
    return {
      status: "ok",
      summary: `Daňové priznanie podané${top.y ? ` za rok ${top.y}` : ""}${tax !== undefined ? ` – daň ${tax} €` : ""}.`,
      findings: [],
      verifyUrl: FS_LIST_URL.incomeTax,
      data: { slug, filed: true, year: top.y || undefined, tax },
      search: rows.log ? [rows.log] : undefined,
    };
  });
}

import { normalizeIban, type BankAccountResult } from "../deal";
import { vatHistory, vatRiskFromIndex } from "./fsexports";

/**
 * Overí, či je účet partnera v zozname bankových účtov platiteľov DPH oznámených Finančnej správe.
 * Výsledok: listed / not_listed / not_vat_payer / unknown (zoznam nedostupný, bez kľúča FS…).
 */
type BankSnap = { at: string; accounts: string[]; isVat: boolean };
const bankKey = (ico: string) => `fs:bank:${String(ico).replace(/\D/g, "")}`;
const fmtAt = (iso: string) => new Date(iso).toLocaleString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bratislava" });

function bankResult(iban: string, snap: BankSnap, verifyUrl: string, backup = false): BankAccountResult {
  const pre = backup ? `Zoznam Finančnej správy práve neodpovedá – posledný záznam z ${fmtAt(snap.at)}: ` : "";
  const b = backup ? { backupAt: snap.at } : {};
  if (!snap.accounts.length)
    return snap.isVat
      ? { status: "not_listed", message: `${pre}${backup ? "platiteľ" : "Platiteľ"} DPH nemá v zozname FS oznámený žiadny bankový účet.`, verifyUrl, ...b }
      : { status: "not_vat_payer", message: `${pre}${backup ? "partner" : "Partner"} nie je v zozname platiteľov DPH – zoznam účtov sa naň nevzťahuje.`, verifyUrl, ...b };
  if (snap.accounts.includes(iban)) return { status: "listed", message: `${pre}${backup ? "účet" : "Účet"} je v zozname FS (oznámených účtov: ${snap.accounts.length}).`, verifyUrl, ...b };
  return { status: "not_listed", message: `${pre}${backup ? "účet" : "Účet"} nie je medzi ${snap.accounts.length} účtami, ktoré partner oznámil FS.`, verifyUrl, ...b };
}

/**
 * Overí, či je účet partnera v zozname bankových účtov platiteľov DPH oznámených Finančnej správe.
 * Výsledok: listed / not_listed / not_vat_payer / unknown. Posledný úspešný zoznam účtov partnera sa uloží (30 dní); keď API FS
 * neodpovedá, použije sa s dátumom posledného záznamu. Technické dôvody výpadku idú len do logu, nie používateľovi.
 */
export async function checkBankAccount(ctx: Ctx, ibanIn: string): Promise<BankAccountResult> {
  const iban = normalizeIban(ibanIn);
  const verifyUrl = FS_LIST_URL.bankAccounts;
  const fallback = async (why: string): Promise<BankAccountResult> => {
    console.warn("[fs-bank]", ctx.ico, why);
    const snap = await kv().get<BankSnap>(bankKey(ctx.ico)).catch(() => null);
    if (snap) return bankResult(iban, snap, verifyUrl, true);
    return { status: "unknown", message: "Zoznam bankových účtov Finančnej správy práve neodpovedá a predchádzajúci záznam o tomto partnerovi nemáme. Overenie zopakujte o chvíľu (zmenou IBAN alebo znovu načítaním).", verifyUrl };
  };
  if (!key()) return fallback("chýba FS_API_KEY");
  try {
    const slug = await resolve("bankAccounts");
    if (!slug) return fallback("API FS zoznam bankových účtov neponúka");
    const rows = await search(slug, ctx);
    let snap: BankSnap;
    if (!rows.length) {
      // subjekt v zozname nie je: buď nie je platiteľ DPH, alebo neoznámil žiadny účet
      const vatSlug = await resolve("vat").catch(() => null);
      const isVat = vatSlug ? (await search(vatSlug, ctx).catch(() => [])).length > 0 : Boolean(ctx.profile.icDph);
      snap = { at: new Date().toISOString(), accounts: [], isVat };
    } else {
      const accounts = rows.flatMap((r) => Object.values(r).map((v) => normalizeIban(String(v ?? "")))).filter((v) => /^[A-Z]{2}\d{2}[A-Z0-9]{8,}$/.test(v));
      snap = { at: new Date().toISOString(), accounts: [...new Set(accounts)], isVat: true };
    }
    await kv().set(bankKey(ctx.ico), snap, 30 * 86400).catch(() => undefined);
    return bankResult(iban, snap, verifyUrl);
  } catch (e) {
    return fallback((e as Error).message);
  }
}
