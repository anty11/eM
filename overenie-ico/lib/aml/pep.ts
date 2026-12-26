import { createHash } from "node:crypto";
import { kv } from "../auth/kv";
import { fetchWithTimeout } from "../http";
import { buildIndex, loadEntries, saveEntries, searchIndex, type Indexed, type SanctionEntry } from "./lists";
import { normDob } from "./match";
import type { AmlProvider } from "./provider";

/**
 * Vlastný zoznam politicky exponovaných osôb (PEP) z Wikidata – údaje CC0 (voľne aj na komerčné použitie), dopyt SPARQL
 * na query.wikidata.org. Nočná úloha (/api/cron/pep) postaví zoznam osôb, ktoré funkciu zastávajú alebo ju skončili
 * v posledných 13 mesiacoch (zákon č. 297/2008 § 6: PEP ostáva osoba aspoň 12 mesiacov po skončení funkcie).
 * Pokrytie (každá časť samostatný dopyt, zlyhanie jednej neruší ostatné):
 *  - SK  všetky funkcie s pôsobnosťou na Slovensku alebo v slovenskej obci / kraji (vláda, poslanci NR SR, sudcovia, NBS,
 *        veľvyslanci, primátori, predsedovia VÚC … – nakoľko sú vo Wikidata; zoznam funkcií podľa FSJ „Zoznam významných
 *        verejných funkcií“ k § 6 zákona),
 *  - susedné a významné krajiny (CZ, HU, PL, AT, UA, DE, RU, BY) a inštitúcie EÚ – funkcie s celoštátnou pôsobnosťou,
 *  - hlavy štátov a predsedovia vlád všetkých krajín.
 * Len žijúce osoby (bez dátumu úmrtia P570) – zmenší dopyty (historické osoby bez dátumu konca funkcie) a zodpovedá definícii PEP.
 * Rodinných príslušníkov a blízke osoby Wikidata nepokrýva – rieši sa čestným vyhlásením klienta (AML dotazník).
 */
export const WD_SPARQL = "https://query.wikidata.org/sparql";
/** QLever (Univerzita Freiburg) – rýchly verejný SPARQL nad tými istými dátami Wikidata (CC0); prvá voľba, WDQS záloha. */
export const QLEVER_SPARQL = "https://qlever.cs.uni-freiburg.de/api/wikidata";
/** Predpony – QLever ich vyžaduje výslovne, WDQS ich prijme tiež. */
const PREFIXES = `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
`;
const UA = "ObozretneBot/1.0 (https://obozretne.sk; info@obozretne.sk) AML-PEP";
const partKey = (k: string) => `aml:pep:part:${k}`;
const META_KEY = "aml:pep:meta";

/** Hranica „skončil funkciu najviac pred 13 mesiacmi“ ako literál xsd:dateTime. */
const since = () => new Date(Date.now() - 396 * 864e5).toISOString().slice(0, 10) + "T00:00:00Z";

const SELECT = `SELECT ?p ?sk ?en ?dob ?posLabel ?start ?end WHERE {`;
/** Bez služby wikibase:label (pri tisícoch riadkov pomalá) – názov funkcie priamo z rdfs:label v jednom jazyku. */
const TAIL = (lang: string) => `
  OPTIONAL { ?st pq:P582 ?end }
  FILTER(!BOUND(?end) || ?end >= "${since()}"^^xsd:dateTime)
  ?p wdt:P31 wd:Q5 .
  FILTER NOT EXISTS { ?p wdt:P570 [] }
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?p wdt:P569 ?dob }
  OPTIONAL { ?p rdfs:label ?sk FILTER(LANG(?sk) = "sk") }
  OPTIONAL { ?p rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?pos rdfs:label ?posLabel FILTER(LANG(?posLabel) = "${lang.split(",")[0]}") }
}`;

/** Dopyty (časti zoznamu). Kľúč = ISO kód / skratka pre stav v diagnostike. */
export function pepQueries(): Record<string, { label: string; sparql: string }> {
  const country = (q: string, lang: string) =>
    `${SELECT}
  ?pos wdt:P1001 wd:${q} .
  ?p p:P39 ?st . ?st ps:P39 ?pos .${TAIL(lang)}`;
  return {
    SK: {
      label: "Slovensko – celoštátne funkcie",
      sparql: `${SELECT}
  { ?pos wdt:P1001 wd:Q214 } UNION { ?pos wdt:P17 wd:Q214 }
  ?p p:P39 ?st . ?st ps:P39 ?pos .${TAIL("sk,en")}`,
    },
    "SK-LOCAL": {
      label: "Slovensko – obce, mestá a kraje (primátori, starostovia, predsedovia VÚC)",
      sparql: `${SELECT}
  ?j wdt:P17 wd:Q214 . ?pos wdt:P1001 ?j .
  ?p p:P39 ?st . ?st ps:P39 ?pos .${TAIL("sk,en")}`,
    },
    // veľvyslanci SR (FSJ pri kontrolách upozorňuje, že ich povinné osoby prehliadajú) – funkcie „veľvyslanec Slovenska v …“
    "SK-DIPLO": {
      label: "Slovensko – veľvyslanci a vedúci zastupiteľských úradov",
      sparql: `${SELECT}
  ?pos wdt:P279+ wd:Q121998 .
  { ?pos wdt:P1001 wd:Q214 } UNION { ?pos wdt:P17 wd:Q214 } UNION { ?pos wdt:P642 wd:Q214 } UNION { ?pos wdt:P137 wd:Q214 }
  ?p p:P39 ?st . ?st ps:P39 ?pos .${TAIL("sk,en")}`,
    },
    CZ: { label: "Česko", sparql: country("Q213", "cs,sk,en") },
    HU: { label: "Maďarsko", sparql: country("Q28", "hu,en") },
    PL: { label: "Poľsko", sparql: country("Q36", "pl,en") },
    AT: { label: "Rakúsko", sparql: country("Q40", "de,en") },
    DE: { label: "Nemecko", sparql: country("Q183", "de,en") },
    UA: { label: "Ukrajina", sparql: country("Q212", "uk,en") },
    RU: { label: "Rusko", sparql: country("Q159", "ru,en") },
    BY: { label: "Bielorusko", sparql: country("Q184", "be,ru,en") },
    EU: { label: "Inštitúcie EÚ (poslanci EP, komisári …)", sparql: country("Q458", "en,sk") },
    HEADS: {
      label: "Hlavy štátov a predsedovia vlád (svet)",
      sparql: `SELECT ?p ?sk ?en ?dob ?posLabel ?start ?end WHERE {
  ?c wdt:P31 wd:Q6256 .
  { ?c p:P35 ?st . ?st ps:P35 ?p . BIND(wd:Q48352 AS ?pos) } UNION { ?c p:P6 ?st . ?st ps:P6 ?p . BIND(wd:Q2285706 AS ?pos) }${TAIL("sk,en")}`,
    },
  };
}

interface Binding {
  [k: string]: { value: string } | undefined;
}

const year = (iso?: string) => (iso ? iso.slice(0, 4) : "");

/** Výsledky SPARQL → záznamy osôb (jedna osoba = jeden záznam so všetkými funkciami). */
export function parsePep(bindings: Binding[], part: string, into = new Map<string, SanctionEntry>()): Map<string, SanctionEntry> {
  for (const b of bindings) {
    const uri = b.p?.value || "";
    const q = uri.slice(uri.lastIndexOf("/") + 1);
    if (!/^Q\d+$/.test(q)) continue;
    const names = [b.sk?.value, b.en?.value].filter((x): x is string => Boolean(x && !/^Q\d+$/.test(x)));
    const pos = b.posLabel?.value && !/^Q\d+$/.test(b.posLabel.value) ? b.posLabel.value : "";
    const span = b.start?.value || b.end?.value ? ` (${year(b.start?.value) || "?"}–${b.end?.value ? year(b.end.value) : ""})` : "";
    const e = into.get(q) || { id: `WD:${q}`, type: "P" as const, names: [], dob: [], country: [], positions: [] };
    for (const n of names) if (!e.names.includes(n)) e.names.push(n);
    const d = normDob(b.dob?.value?.slice(0, 10));
    if (d && !e.dob!.includes(d)) e.dob!.push(d);
    if (!e.country!.includes(part)) e.country!.push(part);
    const line = pos ? `${pos}${span}` : "";
    if (line && !e.positions!.includes(line) && e.positions!.length < 6) e.positions!.push(line);
    e.program = e.positions![0];
    if (e.names.length) into.set(q, e);
  }
  return into;
}

export interface PepPart {
  count: number;
  /** čas poslednej úspešnej obnovy časti */
  at?: string;
  ms: number;
  error?: string;
  errorAt?: string;
  /** verzia dopytu (odtlačok jeho znenia bez dátumu) – po zmene dopytu sa pokles počtu nepovažuje za chybu */
  v?: string;
}
export interface PepMeta {
  /** čas poslednej zmeny zoznamu (ktorejkoľvek časti) */
  at: string;
  count: number;
  parts: Record<string, PepPart>;
}

export async function pepMeta(): Promise<PepMeta | null> {
  return kv().get<PepMeta>(META_KEY).catch(() => null);
}

const sha1 = (t: string) => createHash("sha1").update(t).digest("hex").slice(0, 10);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Jeden dopyt na jeden endpoint; pri preťažení (429, 5xx) alebo prerušenom prenose ešte jeden pokus po pauze. */
async function sparqlAt(base: string, sparql: string, timeoutMs: number, retries: number): Promise<Binding[]> {
  const host = new URL(base).host;
  for (let attempt = 0; ; attempt++) {
    let r: Response;
    try {
      r = await fetchWithTimeout(`${base}?format=json&query=${encodeURIComponent(PREFIXES + sparql)}`, { timeoutMs, headers: { "User-Agent": UA, accept: "application/sparql-results+json" } });
      if (r.ok) {
        const j = (await r.json()) as { results?: { bindings?: Binding[] } };
        return j.results?.bindings || [];
      }
    } catch (e) {
      // spojenie prerušené počas prenosu („terminated“, ECONNRESET) – raz znova; časový limit nie (trval by znova rovnako)
      if (attempt < retries && !/Časový limit/.test((e as Error).message)) {
        await sleep(3000);
        continue;
      }
      throw new Error(`${host}: ${(e as Error).message}`);
    }
    if (attempt < retries && (r.status === 429 || r.status >= 500)) {
      await sleep(Math.min(15, Number(r.headers.get("retry-after")) || 5) * 1000);
      continue;
    }
    throw new Error(`${host} HTTP ${r.status}`);
  }
}

/**
 * Dopyt SPARQL: najprv QLever (rýchly, bez 60 s limitu WDQS), pri zlyhaní WDQS (query.wikidata.org). Chyba uvádza oba pokusy.
 */
export async function runSparql(sparql: string, timeoutMs = 55000, retries = 1): Promise<Binding[]> {
  try {
    return await sparqlAt(QLEVER_SPARQL, sparql, Math.min(timeoutMs, 45000), 0);
  } catch (e1) {
    try {
      return await sparqlAt(WD_SPARQL, sparql, timeoutMs, retries);
    } catch (e2) {
      throw new Error(`${(e1 as Error).message}; ${(e2 as Error).message}`);
    }
  }
}

/** Časť staršia ako toľko hodín sa pri obnove robí znova (inak sa preskočí – úspešné časti sa nemusia opakovať). */
const PART_MAX_AGE_H = 20;

/**
 * Obnova zoznamu PEP PO ČASTIACH: každá časť (krajina) sa ukladá samostatne (`aml:pep:part:{K}`), takže zlyhanie jednej (časový
 * limit, preťaženie Wikidata) nezmaže ostatné a jej predchádzajúca verzia ostáva. Dopyty idú postupne (zdieľané adresy Vercelu
 * Wikidata pri súbežných dopytoch odmieta – 429/502), s jedným opakovaním. Rozpočet času `budgetMs` (cron 300 s): ďalšia časť sa
 * nezačne, ak by sa nestihla – dokončí ju ďalšie spustenie (cron beží viackrát denne). Bez `only` sa robia časti chýbajúce,
 * zlyhané alebo staršie ako 20 h, najprv tie najstaršie. Časť s menej ako polovicou predchádzajúceho počtu sa neprepíše.
 */
export async function buildPep(only?: string[], budgetMs = 240000): Promise<PepMeta> {
  if ((await kv().incr("aml:pep:lock", 600)) !== 1) throw new Error("obnova zoznamu PEP už beží");
  const t0 = Date.now();
  try {
    const meta: PepMeta = (await pepMeta()) || { at: "", count: 0, parts: {} };
    meta.parts = meta.parts || {};
    const all = pepQueries();
    const fresh = (k: string) => meta.parts[k]?.at && !meta.parts[k].error && Date.now() - +new Date(meta.parts[k].at!) < PART_MAX_AGE_H * 3600_000;
    const todo = (only || Object.keys(all))
      .filter((k) => all[k] && (only || !fresh(k)))
      .sort((a, b) => +new Date(meta.parts[a]?.at || 0) - +new Date(meta.parts[b]?.at || 0));
    for (const k of todo) {
      if (Date.now() - t0 >= budgetMs - 50000) break;
      const t1 = Date.now();
      const prev = meta.parts[k];
      try {
        const part = [...parsePep(await runSparql(all[k].sparql), k).values()];
        const v = sha1(all[k].sparql.replace(/"\d{4}-\d{2}-\d{2}T00:00:00Z"/g, ""));
        if (prev?.count && prev.v === v && part.length < prev.count * 0.5) throw new Error(`neočakávane málo osôb (${part.length}, predtým ${prev.count}) – ponechaná predchádzajúca verzia`);
        await saveEntries(partKey(k), part);
        meta.parts[k] = { count: part.length, at: new Date().toISOString(), ms: Date.now() - t1, v };
        meta.at = new Date().toISOString();
      } catch (e) {
        meta.parts[k] = { ...(prev || { count: 0, ms: 0 }), ms: Date.now() - t1, error: (e as Error).message.slice(0, 300), errorAt: new Date().toISOString() };
      }
      await kv().set(META_KEY, { ...meta, count: Object.values(meta.parts).reduce((s, p) => s + (p.at ? p.count : 0), 0) });
    }
    meta.count = Object.values(meta.parts).reduce((s, p) => s + (p.at ? p.count : 0), 0);
    await kv().set(META_KEY, meta);
    memo = null;
    return meta;
  } finally {
    await kv().del("aml:pep:lock");
  }
}

let memo: { loadedAt: number; idx: Indexed } | null = null;

/** Index zo všetkých uložených častí; tá istá osoba z viacerých častí sa zlúči. */
export async function loadPepIndex(): Promise<Indexed | null> {
  const meta = await pepMeta();
  if (!meta) return null;
  if (memo && memo.idx.at === meta.at && Date.now() - memo.loadedAt < 3600_000) return memo.idx;
  const by = new Map<string, SanctionEntry>();
  for (const [k, p] of Object.entries(meta.parts || {})) {
    if (!p.at) continue;
    for (const e of await loadEntries(partKey(k))) {
      const ex = by.get(e.id);
      if (!ex) by.set(e.id, e);
      else for (const f of ["names", "dob", "country", "positions"] as const) ex[f] = [...new Set([...(ex[f] || []), ...(e[f] || [])])];
    }
  }
  // časti, ktoré ešte nemajú vlastnú verziu: osoby zo zoznamu pred obnovou po častiach (v2.11.48, jeden kľúč `aml:pep:WD`)
  const missing = new Set(Object.keys(pepQueries()).filter((k) => !meta.parts?.[k]?.at));
  if (missing.size)
    for (const e of await loadEntries("aml:pep:WD").catch(() => [] as SanctionEntry[]))
      if (!by.has(e.id) && (e.country || []).some((c) => missing.has(c))) by.set(e.id, e);
  const entries = [...by.values()].map((e) => ({ ...e, list: "PEP" }));
  if (!entries.length) return null;
  memo = { loadedAt: Date.now(), idx: buildIndex(meta.at, entries) };
  return memo.idx;
}

/** Poskytovateľ nad vlastným zoznamom PEP (len osoby – obchodné mená sa nepreverujú). */
export const ownPep: AmlProvider = {
  id: "pep",
  label: "vlastný zoznam PEP (Wikidata, CC0)",
  url: "https://www.wikidata.org",
  async screen(q) {
    const idx = await loadPepIndex();
    if (!idx) throw new Error("zoznam PEP sa pripravuje (nočná úloha alebo Diagnostika → postaviť teraz)");
    return { hits: q.kind === "P" ? searchIndex(idx, q) : [], total: idx.entries.length, url: "" };
  },
};
