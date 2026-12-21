import { gunzipSync, gzipSync } from "fflate";
import { kv } from "../auth/kv";
import { errDetail, fetchViaProxy, fetchWithTimeout } from "../http";
import { nameScore, nameTokens, normDob, translit } from "./match";
import type { AmlHit, AmlProvider, AmlQuery } from "./provider";

/**
 * Vlastné sankčné zoznamy – oficiálne, bezplatné, aj na komerčné použitie. Nočná úloha (/api/cron/sanctions) ich stiahne,
 * prevedie na jednotný tvar a uloží do Redisu (každý zoznam zvlášť, gzip po častiach); preverenie ich číta z pamäte inštancie
 * a porovnáva mená vlastným algoritmom (`lib/aml/match.ts`). Zlyhanie jedného zoznamu nezmaže jeho predchádzajúcu verziu.
 *  - EU   konsolidovaný zoznam finančných sankcií EÚ (FSF, XML 1.1) – platí aj v SR
 *  - UN   konsolidovaný zoznam Bezpečnostnej rady OSN (XML)
 *  - OFAC Specially Designated Nationals (USA, CSV SDN + ALT)
 *  - UK   UK Sanctions List (FCDO, CSV – stĺpce sa hľadajú podľa názvov hlavičky)
 * Slovensko vlastný národný zoznam nevedie – vykonáva sankcie EÚ a OSN (zákon č. 289/2016 Z. z.).
 */
export type ListId = "EU" | "UN" | "OFAC" | "UK";

export const LISTS: Record<ListId, { label: string; urls: string[]; min: number }> = {
  EU: { label: "EÚ – konsolidovaný zoznam finančných sankcií", urls: ["https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw"], min: 1000 },
  UN: { label: "OSN – konsolidovaný zoznam Bezpečnostnej rady", urls: ["https://scsanctions.un.org/resources/xml/en/consolidated.xml"], min: 300 },
  OFAC: {
    label: "USA – OFAC SDN",
    urls: ["https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV", "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ALT.CSV"],
    min: 3000,
  },
  UK: { label: "UK – UK Sanctions List (FCDO)", urls: ["https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv"], min: 500 },
};

/** Jeden záznam zoznamu v jednotnom tvare. */
export interface SanctionEntry {
  id: string;
  type: "P" | "E";
  names: string[];
  dob?: string[];
  country?: string[];
  program?: string;
  listed?: string;
  /** PEP: funkcie osoby („poslanec NR SR (od 2023)“) */
  positions?: string[];
}

// ---------- pomocníci na XML a CSV (bez knižníc, ako parser exportov FS) ----------

const unesc = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .trim();

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) out[m[1].replace(/^\w+:/, "")] = unesc(m[2]);
  return out;
}
/** Bloky <tag …>…</tag> (aj s prefixom menného priestoru). */
const blocks = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`, "g"))].map((m) => ({ attrs: attrs(m[1] || ""), body: m[2] || "" }));
const text = (xml: string, tag: string) => blocks(xml, tag).map((b) => unesc(b.body)).filter(Boolean);
const uniq = <T,>(a: T[]) => [...new Set(a.filter(Boolean))];

/** CSV s úvodzovkami (RFC 4180). */
export function parseCsv(s: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cur);
      cur = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cur);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cur = "";
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim() && x !== "\x1a")) rows.push(row);
  return rows;
}

// ---------- parsery jednotlivých zoznamov ----------

/** EÚ FSF XML 1.1: <sanctionEntity> s <subjectType code="person|enterprise">, <nameAlias wholeName>, <birthdate>, <citizenship>. */
export function parseEu(xml: string): SanctionEntry[] {
  return blocks(xml, "sanctionEntity").map((e) => {
    const st = blocks(e.body, "subjectType")[0]?.attrs || {};
    const type = /person/i.test(st.code || "") || st.classificationCode === "P" ? "P" : "E";
    const names = uniq(blocks(e.body, "nameAlias").map((n) => n.attrs.wholeName || [n.attrs.firstName, n.attrs.middleName, n.attrs.lastName].filter(Boolean).join(" ")));
    const dob = uniq(blocks(e.body, "birthdate").map((b) => normDob(b.attrs.birthdate || [b.attrs.year, b.attrs.monthOfYear, b.attrs.dayOfMonth].filter(Boolean).join("-")) || ""));
    const country = uniq(blocks(e.body, "citizenship").map((c) => c.attrs.countryIso2Code || c.attrs.countryDescription || ""));
    const reg = blocks(e.body, "regulation")[0]?.attrs || {};
    return { id: `EU:${e.attrs.euReferenceNumber || e.attrs.logicalId}`, type, names, dob, country, program: reg.programme, listed: reg.publicationDate || e.attrs.designationDate } as SanctionEntry;
  }).filter((e) => e.names.length);
}

/** OSN consolidated.xml: <INDIVIDUAL> (FIRST_NAME … FOURTH_NAME, INDIVIDUAL_ALIAS, INDIVIDUAL_DATE_OF_BIRTH) a <ENTITY>. */
export function parseUn(xml: string): SanctionEntry[] {
  const out: SanctionEntry[] = [];
  for (const [tag, type] of [["INDIVIDUAL", "P"], ["ENTITY", "E"]] as const) {
    for (const b of blocks(xml, tag)) {
      if (!/<DATAID>/.test(b.body)) continue;
      const main = ["FIRST_NAME", "SECOND_NAME", "THIRD_NAME", "FOURTH_NAME"].map((t) => text(b.body, t)[0] || "").filter(Boolean).join(" ");
      const aliases = blocks(b.body, `${tag}_ALIAS`).map((a) => text(a.body, "ALIAS_NAME")[0] || "");
      const dob = blocks(b.body, "INDIVIDUAL_DATE_OF_BIRTH").map((d) => normDob(text(d.body, "DATE")[0] || text(d.body, "YEAR")[0] || "") || "");
      const country = blocks(b.body, "NATIONALITY").flatMap((n) => text(n.body, "VALUE"));
      out.push({ id: `UN:${text(b.body, "REFERENCE_NUMBER")[0] || text(b.body, "DATAID")[0]}`, type, names: uniq([main, ...aliases]), dob: uniq(dob), country: uniq(country), program: text(b.body, "UN_LIST_TYPE")[0], listed: text(b.body, "LISTED_ON")[0] });
    }
  }
  return out.filter((e) => e.names.length);
}

/** „PRIEZVISKO, Meno“ → „Meno PRIEZVISKO“ (OFAC). */
const flip = (n: string) => (/^[^,]+,\s*[^,]+$/.test(n) ? n.replace(/^([^,]+),\s*(.+)$/, "$2 $1") : n);

/** OFAC SDN.CSV (bez hlavičky: ent_num, SDN_Name, SDN_Type, Program, …, Remarks) + ALT.CSV (ent_num, alt_num, alt_type, alt_name). */
export function parseOfac(sdnCsv: string, altCsv = ""): SanctionEntry[] {
  const nul = (v?: string) => (v && v.trim() !== "-0-" ? v.trim() : "");
  const alts = new Map<string, string[]>();
  for (const r of parseCsv(altCsv)) {
    const id = nul(r[0]);
    const n = nul(r[3]);
    if (id && n) alts.set(id, [...(alts.get(id) || []), flip(n)]);
  }
  const out: SanctionEntry[] = [];
  for (const r of parseCsv(sdnCsv)) {
    const id = nul(r[0]);
    const name = nul(r[1]);
    if (!id || !/^\d+$/.test(id) || !name) continue;
    const t = nul(r[2]).toLowerCase();
    if (t === "vessel" || t === "aircraft") continue;
    const rem = nul(r[11]);
    const dob = uniq([...rem.matchAll(/DOB\s+(?:circa\s+)?([^;]+?)(?:;|$)/gi)].map((m) => normDob(m[1].replace(/\s+to\s+.*/, "")) || ""));
    const country = uniq([...rem.matchAll(/(?:nationality|citizen)\s+([A-Za-z .'-]+?)(?:;|\.|$)/gi)].map((m) => m[1].trim()));
    out.push({ id: `OFAC:${id}`, type: t === "individual" ? "P" : "E", names: uniq([flip(name), ...(alts.get(id) || [])]), dob, country, program: nul(r[3]) });
  }
  return out;
}

/**
 * UK Sanctions List (CSV FCDO). Úvodný riadok môže byť dátum zostavy – hlavička je prvý riadok so stĺpcom „Unique ID“ / „Group ID“.
 * Meno: „Name 1“ … „Name 5“ + „Name 6“ (priezvisko), inak stĺpec „Name“ / „Full name“. Riadky s rovnakým ID = aliasy.
 */
export function parseUk(csv: string): SanctionEntry[] {
  const rows = parseCsv(csv.replace(/^\uFEFF/, ""));
  const hi = rows.findIndex((r) => r.some((c) => /unique id|group id/i.test(c)));
  if (hi < 0) return [];
  const h = rows[hi].map((c) => c.trim().toLowerCase());
  const col = (re: RegExp) => h.findIndex((c) => re.test(c));
  const iId = col(/^unique id$/) >= 0 ? col(/^unique id$/) : col(/group id/);
  const iN = [1, 2, 3, 4, 5].map((n) => h.indexOf(`name ${n}`));
  const i6 = h.indexOf("name 6");
  const iFull = col(/^(full name|name|primary name)$/);
  const iType = col(/designation type|entity type|individual, entity|^type$|group type/);
  const iDob = col(/d\.?o\.?b|date of birth/);
  const iNat = col(/nationalit/);
  const iReg = col(/regime/);
  const iDate = col(/date designated|designated on|listed on|date of designation/);
  const by = new Map<string, SanctionEntry>();
  for (const r of rows.slice(hi + 1)) {
    const id = (r[iId] || "").trim();
    if (!id) continue;
    const name = i6 >= 0 ? [...iN.filter((i) => i >= 0).map((i) => r[i] || ""), r[i6] || ""].map((x) => x.trim()).filter(Boolean).join(" ") : (r[iFull] || "").trim();
    const t = (r[iType] || "").toLowerCase();
    if (/ship|vessel/.test(t)) continue;
    const e = by.get(id) || { id: `UK:${id}`, type: /individual|person/.test(t) ? "P" : "E", names: [], dob: [], country: [], program: (r[iReg] || "").trim() || undefined, listed: (r[iDate] || "").trim() || undefined };
    if (name) e.names = uniq([...e.names, name]);
    const d = normDob((r[iDob] || "").replace(/^(\d{2})\/(\d{2})\/(\d{4}).*/, "$3-$2-$1"));
    if (d) e.dob = uniq([...(e.dob || []), d]);
    if (iNat >= 0 && r[iNat]?.trim()) e.country = uniq([...(e.country || []), ...r[iNat].split(/[,;]/).map((x) => x.trim())]);
    by.set(id, e);
  }
  return [...by.values()].filter((e) => e.names.length);
}

export function parseList(id: ListId, texts: string[]): SanctionEntry[] {
  if (id === "EU") return parseEu(texts[0]);
  if (id === "UN") return parseUn(texts[0]);
  if (id === "OFAC") return parseOfac(texts[0], texts[1]);
  return parseUk(texts[0]);
}

// ---------- uloženie v Redise (gzip po častiach – Upstash: požiadavka do 1 MB) ----------

const CHUNK = 200_000;
const listKey = (id: ListId) => `aml:list:${id}`;
const META_KEY = "aml:lists:meta";

export interface ListsMeta {
  at: string;
  lists: Partial<Record<ListId, { count: number; at: string; bytes?: number; error?: string; lastError?: string; lastErrorAt?: string }>>;
}

export async function saveEntries(key: string, entries: SanctionEntry[]) {
  const packed = Buffer.from(gzipSync(new TextEncoder().encode(JSON.stringify(entries)))).toString("base64");
  const n = Math.ceil(packed.length / CHUNK);
  const tmp = `${key}:${Date.now()}`;
  for (let i = 0; i < n; i += 3) {
    const f: Record<string, string> = {};
    for (let j = i; j < Math.min(n, i + 3); j++) f[`c${j}`] = packed.slice(j * CHUNK, (j + 1) * CHUNK);
    await kv().hset(tmp, f);
  }
  await kv().hset(tmp, { n: String(n) });
  await kv().rename(tmp, key);
}

export async function loadEntries(key: string): Promise<SanctionEntry[]> {
  const n = Number(await kv().hget(key, "n").catch(() => null)) || 0;
  if (!n) return [];
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => kv().hget(key, `c${i}`)));
  try {
    return JSON.parse(new TextDecoder().decode(gunzipSync(new Uint8Array(Buffer.from(parts.join(""), "base64")))));
  } catch {
    return [];
  }
}

export async function listsMeta(): Promise<ListsMeta | null> {
  return kv().get<ListsMeta>(META_KEY).catch(() => null);
}

/**
 * Stiahnutie súboru: 2 pokusy priamo, potom cez proxy z Administrácie (ak je nastavená) – niektoré servery (napr. webgate.ec.europa.eu)
 * odmietajú spojenia z dátových centier alebo spojenie prerušia. Chyba uvádza príčinu z každého pokusu.
 */
export async function download(url: string): Promise<string> {
  const errs: string[] = [];
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetchWithTimeout(url, { timeoutMs: 120000 });
      if (r.ok) {
        const t = await r.text();
        // výpadok zdroja: server vráti HTML stránku (napr. EÚ → sorry.ec.europa.eu „Server temporarily unavailable“) namiesto súboru
        if (/^\s*<!doctype html|^\s*<html/i.test(t)) {
          errs.push(`server vrátil stránku „${(t.match(/<title>([^<]*)<\/title>/i)?.[1] || "HTML").trim()}“ namiesto zoznamu (výpadok zdroja)`);
          continue;
        }
        return t;
      }
      errs.push(`HTTP ${r.status}`);
      if (r.status === 404) break;
    } catch (e) {
      errs.push(errDetail(e));
    }
  }
  try {
    const r = await fetchViaProxy(url);
    if (r?.ok) return await r.text();
    errs.push(r ? `cez proxy HTTP ${r.status}` : "proxy nie je nastavená (Administrácia → Prístupy)");
  } catch (e) {
    errs.push(`cez proxy: ${errDetail(e)}`);
  }
  throw new Error(`${errs.join("; ")} – ${new URL(url).host}`);
}

/** Nočná obnova: každý zoznam samostatne; zlyhaný alebo podozrivo malý zoznam ponechá predchádzajúcu verziu. */
export async function buildLists(only?: ListId[]): Promise<ListsMeta> {
  if ((await kv().incr("aml:lists:lock", 900)) !== 1) throw new Error("obnova sankčných zoznamov už beží");
  try {
    const prev = (await listsMeta()) || { at: "", lists: {} };
    const meta: ListsMeta = { at: new Date().toISOString(), lists: { ...prev.lists } };
    await Promise.all(
      (Object.keys(LISTS) as ListId[])
        .filter((id) => !only || only.includes(id))
        .map(async (id) => {
          try {
            const texts = await Promise.all(LISTS[id].urls.map(download));
            const entries = parseList(id, texts);
            if (entries.length < LISTS[id].min) throw new Error(`neočakávane málo záznamov (${entries.length}) – zmenil sa formát? Začiatok súboru: ${texts[0].slice(0, 200).replace(/\s+/g, " ")}`);
            await saveEntries(listKey(id), entries);
            meta.lists[id] = { count: entries.length, at: meta.at, bytes: texts.reduce((s, t) => s + t.length, 0) };
          } catch (e) {
            const old = prev.lists[id];
            meta.lists[id] = { count: old?.count || 0, at: old?.at || "", lastError: (e as Error).message.slice(0, 400), lastErrorAt: meta.at, ...(old?.count ? {} : { error: (e as Error).message.slice(0, 400) }) };
          }
        }),
    );
    await kv().set(META_KEY, meta);
    memo = null;
    return meta;
  } finally {
    await kv().del("aml:lists:lock");
  }
}

// ---------- index v pamäti inštancie a vyhľadávanie ----------

export interface Indexed {
  at: string;
  entries: (SanctionEntry & { list: string })[];
  /** prvé 3 znaky slova (po prepise) → čísla záznamov */
  block: Map<string, number[]>;
}
let memo: { loadedAt: number; idx: Indexed } | null = null;

const blockKeys = (name: string, kind: "P" | "E") => uniq(nameTokens(name, kind).filter((t) => t.length >= 2).map((t) => translit(t).slice(0, 3)));

/** Index v pamäti: prvé 3 znaky slov mien (po prepise) → čísla záznamov. */
export function buildIndex(at: string, entries: Indexed["entries"]): Indexed {
  const block = new Map<string, number[]>();
  entries.forEach((e, i) => {
    for (const n of e.names) for (const k of blockKeys(n, e.type)) {
      const a = block.get(k);
      if (!a) block.set(k, [i]);
      else if (a[a.length - 1] !== i) a.push(i);
    }
  });
  return { at, entries, block };
}

export async function loadIndex(): Promise<Indexed | null> {
  const meta = await listsMeta();
  if (!meta) return null;
  if (memo && memo.idx.at === meta.at && Date.now() - memo.loadedAt < 3600_000) return memo.idx;
  const entries: Indexed["entries"] = [];
  for (const id of Object.keys(LISTS) as ListId[]) for (const e of await loadEntries(listKey(id))) entries.push({ ...e, list: id });
  if (!entries.length) return null;
  memo = { loadedAt: Date.now(), idx: buildIndex(meta.at, entries) };
  return memo.idx;
}

/** Kandidáti zo zoznamov pre jedno meno (skóre ≥ 0,88; konečné rozhodnutie robí `classifyHits`). */
export function searchIndex(idx: Indexed, q: AmlQuery): AmlHit[] {
  const cand = new Set<number>();
  for (const k of blockKeys(q.name, q.kind)) for (const i of idx.block.get(k) || []) cand.add(i);
  const hits: (AmlHit & { _s: number })[] = [];
  for (const i of cand) {
    const e = idx.entries[i];
    if (q.kind === "P" && e.type !== "P") continue;
    const s = Math.max(...e.names.map((n) => nameScore(q.name, n, q.kind)));
    if (s < 0.88) continue;
    hits.push({
      _s: s,
      name: e.names[0],
      aliases: e.names.slice(1, 30),
      sourceType: e.list === "PEP" ? "PEP" : "SANCTION",
      sourceId: e.list,
      pepType: e.list === "PEP" ? e.program : undefined,
      positions: e.positions,
      entityType: e.type === "P" ? "INDIVIDUAL" : "ENTITY",
      dob: e.dob,
      // PEP: v poli country sú časti zoznamu (SK, SK-LOCAL, HEADS…) – na zobrazenie krajina, kde osoba pôsobí
      citizenship: e.list === "PEP" ? [...new Set((e.country || []).map((c) => PEP_PART_COUNTRY[c]).filter(Boolean))] : e.country,
      details: e.list === "PEP" ? e.id : [e.program ? `program ${e.program}` : "", e.id].filter(Boolean).join(", "),
      listedOn: e.listed ? normDob(e.listed) : undefined,
    });
  }
  return hits.sort((a, b) => b._s - a._s).slice(0, 20).map(({ _s, ...h }) => h);
}

const PEP_PART_COUNTRY: Record<string, string> = { SK: "Slovensko", "SK-LOCAL": "Slovensko", CZ: "Česko", HU: "Maďarsko", PL: "Poľsko", AT: "Rakúsko", DE: "Nemecko", UA: "Ukrajina", RU: "Rusko", BY: "Bielorusko", EU: "EÚ" };

export const LIST_LABEL = (id: string) => (LISTS as Record<string, { label: string }>)[id]?.label;

/** Poskytovateľ nad vlastnými zoznamami (bez poplatkov). Bez postaveného indexu hlási chybu „zoznamy sa pripravujú“. */
export const ownLists: AmlProvider = {
  id: "lists",
  label: "vlastné sankčné zoznamy EÚ, OSN, OFAC (USA), UK",
  url: "https://www.sanctionsmap.eu",
  async screen(q) {
    const idx = await loadIndex();
    if (!idx) throw new Error("sankčné zoznamy sa pripravujú (nočná úloha alebo Diagnostika → postaviť teraz)");
    return { hits: searchIndex(idx, q), total: idx.entries.length, url: "" };
  },
};
