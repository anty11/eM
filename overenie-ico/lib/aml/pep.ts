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
 * Rodinných príslušníkov a blízke osoby Wikidata nepokrýva – rieši sa čestným vyhlásením klienta (AML dotazník).
 */
export const WD_SPARQL = "https://query.wikidata.org/sparql";
const UA = "ObozretneBot/1.0 (https://obozretne.sk; info@obozretne.sk) AML-PEP";
const KEY = "aml:pep:WD";
const META_KEY = "aml:pep:meta";

/** Hranica „skončil funkciu najviac pred 13 mesiacmi“ ako literál xsd:dateTime. */
const since = () => new Date(Date.now() - 396 * 864e5).toISOString().slice(0, 10) + "T00:00:00Z";

const SELECT = `SELECT ?p ?sk ?en ?dob ?posLabel ?start ?end WHERE {`;
const TAIL = (lang: string) => `
  ?p wdt:P31 wd:Q5 .
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?st pq:P582 ?end }
  FILTER(!BOUND(?end) || ?end >= "${since()}"^^xsd:dateTime)
  OPTIONAL { ?p wdt:P569 ?dob }
  OPTIONAL { ?p rdfs:label ?sk FILTER(LANG(?sk) = "sk") }
  OPTIONAL { ?p rdfs:label ?en FILTER(LANG(?en) = "en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang}". }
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

export interface PepMeta {
  at: string;
  count: number;
  parts: Record<string, { count: number; error?: string; ms: number }>;
}

export async function pepMeta(): Promise<PepMeta | null> {
  return kv().get<PepMeta>(META_KEY).catch(() => null);
}

export async function runSparql(sparql: string, timeoutMs = 50000): Promise<Binding[]> {
  const r = await fetchWithTimeout(`${WD_SPARQL}?format=json&query=${encodeURIComponent(sparql)}`, { timeoutMs, headers: { "User-Agent": UA, accept: "application/sparql-results+json" } });
  if (!r.ok) throw new Error(`Wikidata HTTP ${r.status}`);
  const j = (await r.json()) as { results?: { bindings?: Binding[] } };
  return j.results?.bindings || [];
}

/**
 * Nočná obnova zoznamu PEP. Časti idú po štyroch (Wikidata povoľuje 5 súbežných dopytov z jednej adresy), každá najviac 50 s – spolu do ~150 s. Zoznam sa prepíše, len ak vyšlo aspoň
 * 70 % počtu osôb z predchádzajúcej obnovy a časť SK neskončila chybou – inak ostáva predchádzajúci (s chybou v stave).
 */
export async function buildPep(only?: string[]): Promise<PepMeta> {
  if ((await kv().incr("aml:pep:lock", 900)) !== 1) throw new Error("obnova zoznamu PEP už beží");
  try {
    const prev = await pepMeta();
    const qs = Object.entries(pepQueries()).filter(([k]) => !only || only.includes(k));
    const all = new Map<string, SanctionEntry>();
    const parts: PepMeta["parts"] = {};
    for (let i = 0; i < qs.length; i += 4) {
      await Promise.all(
        qs.slice(i, i + 4).map(async ([k, q]) => {
          const t0 = Date.now();
          try {
            const part = parsePep(await runSparql(q.sparql), k);
            for (const [id, e] of part) {
              const ex = all.get(id);
              if (!ex) all.set(id, e);
              else for (const f of ["names", "dob", "country", "positions"] as const) ex[f] = [...new Set([...(ex[f] || []), ...(e[f] || [])])];
            }
            parts[k] = { count: part.size, ms: Date.now() - t0 };
          } catch (e) {
            parts[k] = { count: 0, error: (e as Error).message.slice(0, 300), ms: Date.now() - t0 };
          }
        }),
      );
    }
    const entries = [...all.values()];
    const meta: PepMeta = { at: new Date().toISOString(), count: entries.length, parts };
    const prevOk = prev && prev.count > 0;
    if (!only && (parts.SK?.error || (prevOk && entries.length < prev!.count * 0.7) || entries.length < 100)) {
      const keep: PepMeta = { ...(prev || { at: "", count: 0, parts: {} }), parts: { ...parts } };
      await kv().set(META_KEY, { ...keep, lastError: `obnova neúplná (${entries.length} osôb) – ponechaný predchádzajúci zoznam`, lastErrorAt: meta.at });
      throw new Error(`zoznam PEP neúplný (${entries.length} osôb${parts.SK?.error ? `, SK: ${parts.SK.error}` : ""}) – ponechaný predchádzajúci`);
    }
    if (only && prevOk) {
      // čiastočná obnova (diagnostika): doplní k existujúcemu zoznamu
      for (const e of await loadEntries(KEY)) if (!all.has(e.id.slice(3))) all.set(e.id.slice(3), e);
      meta.count = all.size;
      meta.parts = { ...prev!.parts, ...parts };
    }
    await saveEntries(KEY, [...all.values()]);
    await kv().set(META_KEY, meta);
    memo = null;
    return meta;
  } finally {
    await kv().del("aml:pep:lock");
  }
}

let memo: { loadedAt: number; idx: Indexed } | null = null;

export async function loadPepIndex(): Promise<Indexed | null> {
  const meta = await pepMeta();
  if (!meta?.count) return null;
  if (memo && memo.idx.at === meta.at && Date.now() - memo.loadedAt < 3600_000) return memo.idx;
  const entries = (await loadEntries(KEY)).map((e) => ({ ...e, list: "PEP" }));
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
