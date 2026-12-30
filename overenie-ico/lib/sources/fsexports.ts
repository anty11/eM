import { gunzipSync, gzipSync, unzipSync } from "fflate";
import { fetchWithTimeout, fold } from "../http";
import { kv } from "../auth/kv";
import { foldName } from "../aml/match";

/**
 * Exporty informačných zoznamov Finančnej správy (https://www.financnasprava.sk/sk/elektronicke-sluzby/verejne-sluzby/zoznamy/
 * exporty-z-online-informacnych, ZIP s XML, „pravidelne aktualizované“, len aktuálny stav – archív FS nemá):
 *  - ds_dphs.zip  Zoznam daňových subjektov registrovaných pre DPH (~13 MB)
 *
 * Nočná úloha (/api/cron/fs-exports) z neho postaví index v Redise:
 *  - `fsx:vat:cur`   hash IČO → „IČ DPH|dátum registrácie|druh“ (aktuálny zoznam platiteľov) + množina IČO ako gzip (`fsx:vat:set`)
 *  - `fsx:vat:gone`  hash IČO → „naposledy v zozname|prvýkrát chýba|IČ DPH|druh“ – HISTÓRIA ZRUŠENÍ: subjekt, ktorý včera v zozname bol
 *                    a dnes nie je, dostane okno zániku registrácie s presnosťou na deň (od spustenia úlohy; FS archív nevedie,
 *                    preto sa história buduje dopredu). Vymazaní z úradnej moci (§ 52 ods. 8) majú presný dátum v `ds_dphv` (OpenData).
 *  - `fsx:meta`      { at, vatCount, vatRowTag, vatFields, goneAdded } – diagnostika a stav dát v protokole
 * (Registrácia pre spotrebné dane – cis_spds.zip – sa od v2.11.32 nespracúva: zdroj bol z preverenia odstránený.)
 */
export const FS_EXPORT = {
  vat: "https://report.financnasprava.sk/ds_dphs.zip",
  /** Zoznam platiteľov DPH, u ktorých nastali dôvody na zrušenie registrácie (rovnaký zoznam ako OpenData `ds_dphz`) */
  vatRisk: "https://report.financnasprava.sk/ds_dphz.zip",
  /** Zoznam daňových dlžníkov a index daňovej spoľahlivosti – záloha, keď API OpenData server odmieta (ECONNRESET) */
  debtors: process.env.FS_EXPORT_DEBTORS || "https://report.financnasprava.sk/ds_dsdd.zip",
  ids: process.env.FS_EXPORT_IDS || "https://report.financnasprava.sk/ds_ids.zip",
};
/** Index daňovej spoľahlivosti – FS v 12/2026 zrušila ds_ids.zip (HTTP 404); skúšame aj názvy datasetov z OpenData. */
export const IDS_CANDIDATES = [...new Set([FS_EXPORT.ids, "https://report.financnasprava.sk/ds_iz_ran.zip", "https://report.financnasprava.sk/ds_idsp.zip", "https://report.financnasprava.sk/ds_indexds.zip", "https://report.financnasprava.sk/ds_iz.zip"])];

/** Prvý export zo zoznamu, ktorý existuje (pri 404 skúsi ďalší); chyba obsahuje všetky skúšané adresy. */
export async function downloadFirst(urls: string[]) {
  const errs: string[] = [];
  for (const u of urls) {
    try {
      return { ...(await downloadExport(u)), url: u };
    } catch (e) {
      const m = (e as Error).message;
      errs.push(m);
      if (!/HTTP 404/.test(m)) break;
    }
  }
  throw new Error(errs.join("; "));
}
const KEY_DEBT = "fsx:debt"; // IČO → „názov|suma“
const KEY_DEBTN = "fsx:debtn"; // názov bez diakritiky → „názov|suma“ (zoznam nemusí mať IČO)
const KEY_IDS = "fsx:ids"; // IČO → hodnotenie
const KEY_RISK = "fsx:vatrisk";
const KEY_CUR = "fsx:vat:cur";
const KEY_SET = "fsx:vat:set";
const KEY_GONE = "fsx:vat:gone";
const KEY_META = "fsx:meta";
/** Ako dlho sa denná kópia exportu FS používa pri výpadku API (s dátumom „Posledný záznam z …“); predvolene 45 dní – výpadky FS trvajú aj 2 týždne. */
export const copyMaxMs = () => (Number(process.env.FS_COPY_MAX_DAYS) || 45) * 864e5;

export interface FsxMeta {
  at: string;
  date: string;
  vatCount: number;
  vatRowTag?: string;
  vatFields?: string[];
  goneAdded?: number;
  goneTotal?: number;
  firstSnapshot?: string;
  error?: string;
  /** index názvov firiem na návrhy pri písaní (`fsx:names`) */
  namesCount?: number;
  namesError?: string;
  /** zoznam s dôvodmi na zrušenie registrácie DPH (`fsx:vatrisk`) – kedy bol naposledy úspešne stiahnutý */
  riskAt?: string;
  riskDate?: string;
  riskCount?: number;
  riskError?: string;
  /** zoznam daňových dlžníkov (`fsx:debt`, `fsx:debtn`) a index daňovej spoľahlivosti (`fsx:ids`) */
  debtAt?: string;
  debtDate?: string;
  debtCount?: number;
  debtError?: string;
  idsAt?: string;
  idsDate?: string;
  idsCount?: number;
  idsError?: string;
}

/** Zoradená množina „názov bez diakritiky|IČO|názov|obec“ – návrhy firiem podľa začiatku názvu (`lib/suggest.ts`). */
export const KEY_NAMES = "fsx:names";
export const nameMember = (name: string, ico: string, town = "") => `${foldName(name).slice(0, 80)}|${ico}|${name.replace(/\|/g, "/").slice(0, 140)}|${town.replace(/\|/g, "/").slice(0, 60)}`;

/** Stiahne ZIP a vráti text prvého XML (alebo CSV) v archíve. */
export async function downloadExport(url: string): Promise<{ name: string; text: string; bytes: number }> {
  const r = await fetchWithTimeout(url, { timeoutMs: 120000 });
  if (!r.ok) throw new Error(`HTTP ${r.status} pri sťahovaní ${url}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  const files = unzipSync(buf);
  const name = Object.keys(files).find((n) => /\.xml$/i.test(n)) || Object.keys(files).find((n) => /\.csv$/i.test(n)) || Object.keys(files)[0];
  if (!name) throw new Error("archív je prázdny");
  return { name, text: new TextDecoder("utf-8").decode(files[name]), bytes: buf.length };
}

/**
 * Riadky z XML bez znalosti schémy: značka riadku = najčastejší prvok s vnorenými prvkami, polia = listové prvky riadku (CDATA a entity rozbalené).
 * Nezávisí od názvov FS (menia sa) – diagnostika `fs-exports` ukáže zistenú značku a polia.
 */
export function parseXmlRows(xml: string, max = 2_000_000): { rowTag: string; rows: Record<string, string>[]; fields: string[] } {
  const body = xml.replace(/^﻿/, "").replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, "");
  const root = body.match(/<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>/);
  if (!root) return { rowTag: "", rows: [], fields: [] };
  const afterRoot = body.slice((root.index || 0) + root[0].length);
  // značka riadku = najčastejší prvok, ktorý obsahuje ďalšie prvky (FS: <ITEM> v <DS_DPHS>; pred ním býva napr.
  // <DatumAktualizacieZoznamu> – 27. 12. 2026 sa omylom bral ako riadok a index sa nepostavil)
  const sample = afterRoot.slice(0, 400_000);
  const counts = new Map<string, number>();
  const contRe = /<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>\s*<(?![\/!?])/g;
  let cm: RegExpExecArray | null;
  while ((cm = contRe.exec(sample))) {
    counts.set(cm[1], (counts.get(cm[1]) || 0) + 1);
    contRe.lastIndex = cm.index + cm[0].length - 1;
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const first = afterRoot.match(/<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>/);
  if (!best && !first) return { rowTag: "", rows: [], fields: [] };
  const rowTag = best && best[1] > 1 ? best[0] : best ? best[0] : first![1];
  const rowRe = new RegExp(`<${rowTag}(?:\\s[^>]*)?>([\\s\\S]*?)</${rowTag}>`, "g");
  const leafRe = /<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))<\/\1>/g;
  const unesc = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).trim();
  const rows: Record<string, string>[] = [];
  const fields = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(afterRoot)) && rows.length < max) {
    const row: Record<string, string> = {};
    let l: RegExpExecArray | null;
    leafRe.lastIndex = 0;
    while ((l = leafRe.exec(m[1]))) {
      const v = unesc(l[2] ?? l[3] ?? "");
      if (v) row[l[1]] = v;
      fields.add(l[1]);
    }
    if (Object.keys(row).length) rows.push(row);
  }
  return { rowTag, rows, fields: [...fields] };
}

const pick = (row: Record<string, string>, re: RegExp) => Object.entries(row).find(([k, v]) => re.test(fold(k)) && v)?.[1];
const icoOf = (row: Record<string, string>) => {
  const v = pick(row, /(^|_)ico($|_)/) || "";
  const d = v.replace(/\D/g, "");
  return /^\d{6,8}$/.test(d) ? d.padStart(8, "0") : "";
};
const isoDate = (v?: string) => {
  const s = String(v || "").trim();
  const a = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (a) return `${a[1]}-${a[2]}-${a[3]}`;
  const b = s.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  return b ? `${b[3]}-${b[2].padStart(2, "0")}-${b[1].padStart(2, "0")}` : s;
};

const packSet = (icos: string[]) => Buffer.from(gzipSync(new TextEncoder().encode(icos.join("\n")))).toString("base64");
const unpackSet = (s: string) => new TextDecoder().decode(gunzipSync(new Uint8Array(Buffer.from(s, "base64")))).split("\n").filter(Boolean);
const CHUNK = 200_000; // znakov base64 na pole hashu (Upstash: požiadavka do 1 MB)

async function saveSet(key: string, icos: string[]) {
  const packed = packSet(icos);
  const fields: Record<string, string> = { n: String(Math.ceil(packed.length / CHUNK)) };
  for (let i = 0; i * CHUNK < packed.length; i++) fields[`c${i}`] = packed.slice(i * CHUNK, (i + 1) * CHUNK);
  await kv().del(key);
  await kv().hset(key, fields);
}
async function loadSet(key: string): Promise<string[] | null> {
  const all = await kv().hgetall(key).catch(() => ({}) as Record<string, string>);
  const n = Number(all.n || 0);
  if (!n) return null;
  let packed = "";
  for (let i = 0; i < n; i++) packed += all[`c${i}`] || "";
  try {
    return unpackSet(packed);
  } catch {
    return null;
  }
}

async function hsetChunked(key: string, entries: [string, string][]) {
  for (let i = 0; i < entries.length; i += 4000) await kv().hset(key, Object.fromEntries(entries.slice(i, i + 4000)));
}

/** Nočná obnova: stiahne export platiteľov DPH, prepíše aktuálny index a doplní históriu zrušení. */
export async function buildFsExports(): Promise<FsxMeta> {
  const today = new Date().toISOString().slice(0, 10);
  const prevMeta = await kv().get<FsxMeta>(KEY_META).catch(() => null);
  const meta: FsxMeta = { at: new Date().toISOString(), date: today, vatCount: 0, firstSnapshot: prevMeta?.firstSnapshot || today, goneTotal: prevMeta?.goneTotal || 0 };
  if ((await kv().incr("fsx:lock", 900)) !== 1) throw new Error("obnova už beží");
  try {
    // 1)–4) platitelia DPH, história zrušení, index názvov – zlyhanie (napr. výpadok FS) nezastaví ostatné kópie; ostáva posledný úspešný stav
    try {
      // 1) platitelia DPH
      const vat = await downloadExport(FS_EXPORT.vat);
      const parsed = parseXmlRows(vat.text);
      meta.vatRowTag = parsed.rowTag;
      meta.vatFields = parsed.fields.slice(0, 20);
      const cur = new Map<string, string>();
      const names = new Map<string, string>();
      for (const r of parsed.rows) {
        const ico = icoOf(r);
        if (!ico) continue;
        const icdph = pick(r, /ic_?dph|icdph/) || "";
        const reg = isoDate(pick(r, /datum_?reg|reg.*datum|dat_?reg|od$/));
        const kind = pick(r, /druh|typ_?reg/) || "";
        cur.set(ico, [icdph, reg, kind].join("|"));
        const nm = pick(r, /(^|_)(nazov|obchodne_meno|meno)/);
        if (nm && !names.has(ico)) names.set(ico, nameMember(nm, ico, pick(r, /(^|_)(obec|mesto)($|_)/) || ""));
      }
      if (cur.size < 100_000) throw new Error(`zoznam platiteľov DPH má neočakávane málo záznamov (${cur.size}; značka riadku „${parsed.rowTag}“, polia: ${parsed.fields.slice(0, 12).join(", ")})`);
      meta.vatCount = cur.size;
      // 2) história zrušení: včera v zozname, dnes nie
      const prev = await loadSet(KEY_SET);
      let goneAdded = 0;
      if (prev && prev.length > 100_000 && prevMeta?.date && prevMeta.date < today) {
        const prevCur = await kv().hgetall(KEY_CUR).catch(() => ({}) as Record<string, string>);
        const gone: [string, string][] = [];
        for (const ico of prev) {
          if (cur.has(ico)) continue;
          const [icdph = "", , kind = ""] = (prevCur[ico] || "").split("|");
          gone.push([ico, [prevMeta.date, today, icdph, kind].join("|")]);
        }
        if (gone.length) await hsetChunked(KEY_GONE, gone);
        goneAdded = gone.length;
        // subjekt, ktorý sa do zoznamu vrátil (nová registrácia), z histórie zrušení nemažeme – ostáva záznam o prerušení
      }
      meta.goneAdded = goneAdded;
      meta.goneTotal = (prevMeta?.goneTotal || 0) + goneAdded;
      // 3) prepis aktuálneho indexu (nový kľúč, potom prepnutie)
      const tmp = `${KEY_CUR}:${Date.now()}`;
      await hsetChunked(tmp, [...cur.entries()]);
      await kv().rename(tmp, KEY_CUR);
      await saveSet(KEY_SET, [...cur.keys()]);
      // 4) index názvov na návrhy pri písaní (chyba nezastaví index DPH)
      try {
        if (names.size < 50_000) throw new Error(`málo názvov (${names.size}) – pole s názvom sa v exporte nenašlo (polia: ${parsed.fields.slice(0, 12).join(", ")})`);
        const tmpN = `${KEY_NAMES}:${Date.now()}`;
        const all = [...names.values()];
        for (let i = 0; i < all.length; i += 1000) await kv().zaddLex(tmpN, all.slice(i, i + 1000));
        await kv().rename(tmpN, KEY_NAMES);
        meta.namesCount = names.size;
      } catch (e) {
        meta.namesError = (e as Error).message.slice(0, 300);
      }
    } catch (e) {
      meta.error = (e as Error).message.slice(0, 300);
      if (prevMeta?.at) Object.assign(meta, { at: prevMeta.at, date: prevMeta.date, vatCount: prevMeta.vatCount, vatRowTag: prevMeta.vatRowTag, vatFields: prevMeta.vatFields, namesCount: prevMeta.namesCount });
    }
    // 5) zoznam s dôvodmi na zrušenie registrácie (záloha pri výpadku API FS; chyba nezastaví index DPH)
    try {
      const r = await downloadExport(FS_EXPORT.vatRisk);
      const pr = parseXmlRows(r.text);
      const risk: [string, string][] = [];
      for (const row of pr.rows) {
        const ico = icoOf(row);
        if (ico) risk.push([ico, [pick(row, /ic_?dph|icdph/) || "", isoDate(pick(row, /datum|dat_|od$/))].join("|")]);
      }
      if (pr.rows.length > 0 && !risk.length) throw new Error(`v zozname sa nenašlo IČO (značka „${pr.rowTag}“, polia: ${pr.fields.slice(0, 12).join(", ")})`);
      const tmpR = `${KEY_RISK}:${Date.now()}`;
      if (risk.length) {
        await hsetChunked(tmpR, risk);
        await kv().rename(tmpR, KEY_RISK);
      } else await kv().del(KEY_RISK);
      meta.riskAt = new Date().toISOString();
      meta.riskDate = today;
      meta.riskCount = risk.length;
    } catch (e) {
      meta.riskError = (e as Error).message.slice(0, 300);
      if (prevMeta?.riskAt) Object.assign(meta, { riskAt: prevMeta.riskAt, riskDate: prevMeta.riskDate, riskCount: prevMeta.riskCount });
    }
    await kv().set(KEY_META, meta); // ak by ďalšie (väčšie) exporty nestihli limit funkcie, index DPH ostane uložený
    // 6) zoznam daňových dlžníkov a 7) index daňovej spoľahlivosti – záloha pri výpadku API (chyba nezastaví ostatné)
    try {
      const r = await downloadExport(FS_EXPORT.debtors);
      const pr = parseXmlRows(r.text);
      const byIco: [string, string][] = [];
      const byName: [string, string][] = [];
      for (const row of pr.rows) {
        const name = pick(row, /nazov|obchodne|meno|subjekt/) || "";
        const amount = pick(row, /suma|nedoplat|dlh|vysk|eur/) || "";
        const val = `${name.replace(/\|/g, "/").slice(0, 160)}|${amount}`;
        const ico = icoOf(row);
        if (ico) byIco.push([ico, val]);
        if (name) byName.push([foldName(name).slice(0, 120), val]);
      }
      if (pr.rows.length > 0 && !byIco.length && !byName.length) throw new Error(`v zozname sa nenašlo IČO ani názov (značka „${pr.rowTag}“, polia: ${pr.fields.slice(0, 12).join(", ")})`);
      for (const [key, rows] of [[KEY_DEBT, byIco], [KEY_DEBTN, byName]] as const) {
        const tmp = `${key}:${Date.now()}`;
        if (rows.length) {
          await hsetChunked(tmp, rows);
          await kv().rename(tmp, key);
        } else await kv().del(key);
      }
      Object.assign(meta, { debtAt: new Date().toISOString(), debtDate: today, debtCount: Math.max(byIco.length, byName.length) });
    } catch (e) {
      meta.debtError = (e as Error).message.slice(0, 300);
      if (prevMeta?.debtAt) Object.assign(meta, { debtAt: prevMeta.debtAt, debtDate: prevMeta.debtDate, debtCount: prevMeta.debtCount });
    }
    try {
      const r = await downloadFirst(IDS_CANDIDATES);
      const pr = parseXmlRows(r.text);
      const ids: [string, string][] = [];
      for (const row of pr.rows) {
        const ico = icoOf(row);
        const v = pick(row, /^ids$|index|hodnot|spolahliv|kategor/) || Object.values(row).find((x) => /spo[lľ]ahliv/i.test(x)) || "";
        if (ico && v) ids.push([ico, v.slice(0, 60)]);
      }
      if (pr.rows.length > 0 && !ids.length) throw new Error(`v indexe sa nenašlo IČO s hodnotením (značka „${pr.rowTag}“, polia: ${pr.fields.slice(0, 12).join(", ")})`);
      const tmp = `${KEY_IDS}:${Date.now()}`;
      if (ids.length) {
        await hsetChunked(tmp, ids);
        await kv().rename(tmp, KEY_IDS);
      } else await kv().del(KEY_IDS);
      Object.assign(meta, { idsAt: new Date().toISOString(), idsDate: today, idsCount: ids.length });
    } catch (e) {
      meta.idsError = (e as Error).message.slice(0, 300);
      if (prevMeta?.idsAt) Object.assign(meta, { idsAt: prevMeta.idsAt, idsDate: prevMeta.idsDate, idsCount: prevMeta.idsCount });
    }
    await kv().set(KEY_META, meta);
    return meta;
  } finally {
    await kv().del("fsx:lock");
  }
}

export async function fsExportsMeta(): Promise<FsxMeta | null> {
  return kv().get<FsxMeta>(KEY_META).catch(() => null);
}

/** Platiteľ DPH podľa denného indexu + história zrušenia (okno dní), ak subjekt zo zoznamu vypadol. */
export async function vatHistory(ico: string): Promise<{ meta: FsxMeta | null; current?: { icDph: string; registeredFrom: string; kind: string }; gone?: { lastSeen: string; firstMissing: string; icDph: string; kind: string } }> {
  const meta = await fsExportsMeta();
  if (!meta) return { meta: null };
  const [c, g] = await Promise.all([kv().hget(KEY_CUR, ico).catch(() => null), kv().hget(KEY_GONE, ico).catch(() => null)]);
  const out: Awaited<ReturnType<typeof vatHistory>> = { meta };
  if (c) {
    const [icDph = "", registeredFrom = "", kind = ""] = c.split("|");
    out.current = { icDph, registeredFrom, kind };
  }
  if (g) {
    const [lastSeen = "", firstMissing = "", icDph = "", kind = ""] = g.split("|");
    out.gone = { lastSeen, firstMissing, icDph, kind };
  }
  return out;
}

/**
 * Zoznam platiteľov DPH s dôvodmi na zrušenie registrácie z dennej kópie exportu FS. Null, ak kópia nie je alebo je staršia ako
 * 10 dní – vtedy sa zoznam overuje manuálne.
 */
export async function vatRiskFromIndex(ico: string): Promise<{ asOf: string; count: number; hit?: { icDph: string; since: string } } | null> {
  const meta = await fsExportsMeta();
  // zoznam sa mení pomaly (desiatky subjektov týždenne) – kópia do 10 dní stačí, dátum je vo výsledku
  if (!meta?.riskAt || !meta.riskDate || Date.now() - +new Date(meta.riskAt) > copyMaxMs()) return null;
  const v = await kv().hget(KEY_RISK, ico).catch(() => undefined);
  if (v === undefined) return null;
  const out: { asOf: string; count: number; hit?: { icDph: string; since: string } } = { asOf: meta.riskDate, count: meta.riskCount || 0 };
  if (v) {
    const [icDph = "", since = ""] = v.split("|");
    out.hit = { icDph, since };
  }
  return out;
}

/** Daňový dlžník podľa dennej kópie zoznamu FS (podľa IČO, inak podľa názvov). Null = kópia nie je alebo je staršia ako 10 dní. */
export async function debtorFromIndex(ico: string, names: string[]): Promise<{ asOf: string; count: number; hit?: { name: string; amount: string; by: "ico" | "name" } } | null> {
  const meta = await fsExportsMeta();
  if (!meta?.debtAt || !meta.debtDate || !meta.debtCount || Date.now() - +new Date(meta.debtAt) > copyMaxMs()) return null;
  const out: { asOf: string; count: number; hit?: { name: string; amount: string; by: "ico" | "name" } } = { asOf: meta.debtDate, count: meta.debtCount };
  const v = await kv().hget(KEY_DEBT, ico).catch(() => null);
  const split = (x: string, by: "ico" | "name") => { const [name = "", amount = ""] = x.split("|"); return { name, amount, by }; };
  if (v) return { ...out, hit: split(v, "ico") };
  for (const n of names.filter(Boolean)) {
    const w = await kv().hget(KEY_DEBTN, foldName(n).slice(0, 120)).catch(() => null);
    if (w) return { ...out, hit: split(w, "name") };
  }
  return out;
}

/** Index daňovej spoľahlivosti podľa dennej kópie FS. Null = kópia nie je alebo je staršia ako 10 dní. */
export async function idsFromIndex(ico: string): Promise<{ asOf: string; value?: string } | null> {
  const meta = await fsExportsMeta();
  if (!meta?.idsAt || !meta.idsDate || !meta.idsCount || Date.now() - +new Date(meta.idsAt) > copyMaxMs()) return null;
  const v = await kv().hget(KEY_IDS, ico).catch(() => null);
  return { asOf: meta.idsDate, ...(v ? { value: v } : {}) };
}
