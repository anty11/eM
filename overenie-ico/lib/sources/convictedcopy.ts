import { kv } from "../auth/kv";
import { fetchWithTimeout } from "../http";
import bundled from "../data/convicted.json";

/**
 * Denná kópia zoznamu právoplatne odsúdených právnických osôb – otvorené údaje Generálnej prokuratúry SR (jeden CSV súbor, v katalógu
 * data.slovensko.sk „Zoznam odsúdených právnických osôb“). Cron `/api/cron/convicted` 04:10 UTC. Ukladá sa len to, čo aplikácia zobrazuje:
 * názov, súd, spisová značka, dátumy, paragrafy a druhy trestov – voľný text rozsudku nie (môže obsahovať mená osôb).
 * Kľúče: `convx:ico` (hash IČO → JSON), `convx:meta`. Pri chybe alebo podozrivom súbore ostáva posledný dobrý zoznam; kým sa nestiahne
 * prvý, platí súbor v aplikácii (`lib/data/convicted.json`, 31. 12. 2026).
 */
export const CONVICTED_CSV = "https://www.genpro.gov.sk/fileadmin/Otvorene_udaje/gpsr_zoznam_odsudenych_pravnickych_osob.csv";
const KEY = "convx:ico";
const META = "convx:meta";
const MIN_FIRMS = 300;

export interface Conviction { court: string; date: string | null; ref: string | null; final: string | null; sections: string[]; penalties: string[] }
export interface ConvictedFirm { name: string; zid: string | null; items: Conviction[] }
export interface ConvictedMeta { at?: string; lastFinal?: string; count?: number; modified?: string; skipped?: number; error?: string; errorAt?: string }
export interface ConvictedState { at: string; /** kedy bol súbor v zdroji naposledy zmenený (Last-Modified) */ modified?: string; lastFinal: string; count: number; origin: "download" | "bundled" }

const BUNDLED = bundled as { received: string; lastFinal: string; count: number; firms: Record<string, ConvictedFirm> };

const KINDS: [string, RegExp][] = [
  ["zrusenie", /zrušeni\p{L}*\s+právnickej\s+osoby/iu],
  ["zakaz-cinnosti", /zákaz\p{L}*\s+(?:výkonu\s+)?činnosti|zákaz\p{L}*\s+vykonávať/iu],
  ["zakaz-vo", /zákaz\p{L}*\s+účasti\s+vo\s+verejnom\s+obstar/iu],
  ["zakaz-dotacii", /zákaz\p{L}*\s+prijímať/iu],
  ["prepadnutie", /prepadnuti\p{L}*/iu],
  ["penazny", /peňažn\p{L}+\s+trest|\d\s*(?:EUR|€)/iu],
  ["zverejnenie", /zverejneni\p{L}*/iu],
];
/** Preklepy v názvoch súdov v zdroji. */
const COURT_FIX: [string, string][] = [["Mestký súd", "Mestský súd"], ["Okresnžý súd", "Okresný súd"], ["Košíce", "Košice"], ["Humené", "Humenné"], ["Špeciaiizovaný", "Špecializovaný"]];
const DATE = "(\\d{1,2})\\.\\s*(\\d{1,2})\\.\\s*(\\d{4})";
const iso = (m: RegExpMatchArray | null) => (m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null);

/** CSV s bodkočiarkou a úvodzovkami (RFC 4180). */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else q = false;
    } else if (ch === '"' && cell === "") q = true;
    else if (ch === ";") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** Stĺpec „Odsúdenia“ rozdelí podľa poradových čísel 1., 2., … (ak sa nedá, ostane jeden záznam – firma sa nikdy nestratí). */
function splitItems(raw: string, n: number): string[] {
  const t = raw.replace(/"/g, "");
  const pos = [0];
  for (let i = 2; i <= n; i++) {
    const re = new RegExp(`;\\s*${i}\\. (?=\\p{L})`, "gu");
    re.lastIndex = pos[pos.length - 1];
    const m = re.exec(t);
    if (!m) return [t];
    pos.push(m.index);
  }
  return pos.map((p, i) => t.slice(p, pos[i + 1] ?? t.length));
}

function parseItem(t: string): Conviction {
  const head = t.split(/trestný čin:|trest:/)[0];
  let court = head.replace(/^[^\p{L}\d]*\d+\.\s*/u, "").split(";")[0].trim();
  for (const [bad, good] of COURT_FIX) court = court.replace(bad, good);
  const crimes = [...t.matchAll(/trestný čin:([\s\S]*?)(?=trestný čin:|trest:|$)/g)].map((m) => m[1]).join(" ");
  const pen = t.match(/trest:([\s\S]*)$/)?.[1] || "";
  return {
    court,
    date: iso(head.match(new RegExp(`(?:Rozsudok|Trestný rozkaz|Uznesenie)\\s+${DATE}`))),
    ref: head.match(/spisová značka\s+([^;]+)/)?.[1].trim() || null,
    final: iso(head.match(new RegExp(`právoplatnosť\\s+${DATE}`))),
    sections: [...new Set([...crimes.matchAll(/§\s*(\d{3}[a-z]?)(?![\p{L}\d])/gu)].map((m) => m[1]))],
    penalties: KINDS.filter(([, re]) => re.test(pen)).map(([k]) => k),
  };
}

/** Rozobratie CSV; pri neznámej hlavičke alebo neúplnom súbore chyba (starý zoznam ostane). */
export function parseConvictedCsv(text: string, today = new Date().toISOString().slice(0, 10)): { firms: Record<string, ConvictedFirm>; lastFinal: string; skipped: number } {
  const [head = [], ...rows] = csvRows(text.replace(/^\uFEFF/, ""));
  const col = (name: string) => {
    const i = head.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`v súbore chýba stĺpec „${name}“`);
    return i;
  };
  const cName = col("Názov právnickej osoby"), cIco = col("IČO"), cItems = col("Odsúdenia"), cN = col("Počet záznamov v zozname");
  const cUrl = head.findIndex((h) => h.trim() === "Detail URL");
  const firms: Record<string, ConvictedFirm> = {};
  let skipped = 0;
  for (const r of rows) {
    const digits = (r[cIco] || "").replace(/\D/g, "").replace(/^0+/, "");
    if (!digits || digits.length > 8 || !r[cItems]?.trim()) { skipped++; continue; }
    const ico = digits.padStart(8, "0");
    const items = splitItems(r[cItems], Number(r[cN]) || 1).map(parseItem);
    if (firms[ico]) firms[ico].items.push(...items);
    else firms[ico] = { name: r[cName].trim(), zid: (cUrl >= 0 && r[cUrl]?.match(/_zid=(\d+)/)?.[1]) || null, items };
  }
  // preklep v roku (dátum v budúcnosti) nesmie posunúť „posledné odsúdenie“
  const finals = Object.values(firms).flatMap((f) => f.items.map((i) => i.final)).filter((d): d is string => !!d && d <= today).sort();
  return { firms, lastFinal: finals[finals.length - 1] || "", skipped };
}

export async function convictedCopyMeta(): Promise<ConvictedMeta | null> {
  return kv().get<ConvictedMeta>(META).catch(() => null);
}

/** Stiahne a skontroluje súbor; nový zoznam sa prepne naraz (rename). */
export async function buildConvictedCopy(): Promise<ConvictedMeta> {
  const prev = (await convictedCopyMeta()) || {};
  try {
    const r = await fetchWithTimeout(CONVICTED_CSV, { timeoutMs: 45000 });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const { firms, lastFinal, skipped } = parseConvictedCsv(new TextDecoder("utf-8", { fatal: true }).decode(await r.arrayBuffer()));
    const count = Object.keys(firms).length;
    const before = prev.count || BUNDLED.count;
    if (count < MIN_FIRMS || count < before * 0.8) throw new Error(`súbor má len ${count} firiem (naposledy ${before}) – zrejme neúplný`);
    if (skipped > count * 0.02) throw new Error(`${skipped} riadkov sa nedalo prečítať – zmenený formát súboru`);
    if (!lastFinal) throw new Error("v súbore nie je žiadny dátum právoplatnosti – zmenený formát súboru");
    const tmp = `${KEY}:${Date.now()}`;
    await kv().hset(tmp, Object.fromEntries(Object.entries(firms).map(([ico, f]) => [ico, JSON.stringify(f)])));
    await kv().rename(tmp, KEY);
    const mod = r.headers.get("last-modified");
    const meta: ConvictedMeta = { at: new Date().toISOString(), lastFinal, count, skipped, ...(mod && !Number.isNaN(+new Date(mod)) ? { modified: new Date(mod).toISOString() } : {}) };
    await kv().set(META, meta);
    return meta;
  } catch (e) {
    const meta: ConvictedMeta = { ...prev, error: (e as Error).message.slice(0, 300), errorAt: new Date().toISOString() };
    await kv().set(META, meta).catch(() => undefined);
    return meta;
  }
}

/** Zoznam, ktorý platí teraz: stiahnutý, inak súbor v aplikácii. */
export async function convictedState(): Promise<ConvictedState> {
  const m = await convictedCopyMeta();
  if (m?.at && m.lastFinal && m.count) return { at: m.at, modified: m.modified, lastFinal: m.lastFinal, count: m.count, origin: "download" };
  return { at: `${BUNDLED.received}T00:00:00Z`, lastFinal: BUNDLED.lastFinal, count: BUNDLED.count, origin: "bundled" };
}

/** Firma podľa IČO v platnom zozname. Chyba úložiska sa vyhodí – „nenašla sa“ sa nesmie tvrdiť bez prečítania zoznamu. */
export async function convictedLookup(ico: string): Promise<{ state: ConvictedState; firm: ConvictedFirm | null }> {
  const state = await convictedState();
  if (state.origin === "bundled") return { state, firm: BUNDLED.firms[ico] || null };
  const v = await kv().hget(KEY, ico);
  return { state, firm: v ? ((typeof v === "string" ? JSON.parse(v) : v) as ConvictedFirm) : null };
}
