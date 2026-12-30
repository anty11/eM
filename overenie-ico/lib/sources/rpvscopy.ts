import { kv } from "../auth/kv";
import { getJson } from "../http";

/**
 * Nočná kópia Registra partnerov verejného sektora (OpenData RPVS) – záloha, keď API RPVS neodpovedá. Uchováva len zápis
 * (IČO → id partnera, číslo vložky, platnosť); konečných užívateľov výhod pozná naša záloha posledného výsledku.
 * Kľúče: `rpvsx:ico` (hash), `rpvsx:meta`. Pri chybe ostáva posledný úspešný stav.
 */
const BASE = "https://rpvs.gov.sk/opendatav2";
const KEY = "rpvsx:ico";
const META = "rpvsx:meta";
export interface RpvsCopyMeta { at?: string; date?: string; count?: number; error?: string; errorAt?: string }

export async function buildRpvsCopy(maxPages = 400): Promise<RpvsCopyMeta> {
  const prev = (await kv().get<RpvsCopyMeta>(META).catch(() => null)) || {};
  try {
    const rows: [string, string][] = [];
    // RPVS od 12/2026 odmieta $top („The limit of '0' for Top query has been exceeded“) – stránkujeme podľa nextLink, inak $skip
    let url: string | null = `${BASE}/PartneriVerejnehoSektora?$expand=Partner`;
    let skip = 0;
    let pageSize = 0;
    for (let page = 0; url && page < maxPages; page++) {
      const raw: any = await getJson<any>(url, { timeoutMs: 30000 });
      const list: any[] = Array.isArray(raw) ? raw : raw?.value || [];
      for (const x of list) {
        const ico = String(x?.Ico ?? "").replace(/\D/g, "");
        if (ico.length < 6) continue;
        rows.push([ico.padStart(8, "0"), [x?.Partner?.Id ?? x?.PartnerId ?? "", x?.Partner?.CisloVlozky ?? "", x?.PlatnostDo ?? ""].join("|")]);
      }
      const next = raw?.["@odata.nextLink"] || raw?.["odata.nextLink"];
      if (next) url = String(next).startsWith("http") ? String(next) : `${BASE}/${String(next).replace(/^\//, "")}`;
      else if (list.length && (!pageSize || list.length >= pageSize)) { pageSize = pageSize || list.length; skip += list.length; url = `${BASE}/PartneriVerejnehoSektora?$expand=Partner&$skip=${skip}`; }
      else url = null;
    }
    if (rows.length < 5000) throw new Error(`RPVS vrátil neočakávane málo zápisov (${rows.length})`);
    // pri viacerých zápisoch jedného IČO vyhráva platný (bez PlatnostDo alebo v budúcnosti)
    const byIco = new Map<string, string>();
    for (const [ico, v] of rows) {
      const old = byIco.get(ico);
      const valid = (s: string) => { const d = s.split("|")[2]; return !d || new Date(d) > new Date(); };
      if (!old || (!valid(old) && valid(v))) byIco.set(ico, v);
    }
    const tmp = `${KEY}:${Date.now()}`;
    const all = [...byIco.entries()];
    for (let i = 0; i < all.length; i += 4000) await kv().hset(tmp, Object.fromEntries(all.slice(i, i + 4000)));
    await kv().rename(tmp, KEY);
    const meta: RpvsCopyMeta = { at: new Date().toISOString(), date: new Date().toISOString().slice(0, 10), count: byIco.size };
    await kv().set(META, meta);
    return meta;
  } catch (e) {
    const meta: RpvsCopyMeta = { ...prev, error: (e as Error).message.slice(0, 300), errorAt: new Date().toISOString() };
    await kv().set(META, meta).catch(() => undefined);
    return meta;
  }
}

export async function rpvsCopyMeta(): Promise<RpvsCopyMeta | null> {
  return kv().get<RpvsCopyMeta>(META).catch(() => null);
}

/** Zápis v RPVS podľa nočnej kópie. Null = kópia nie je alebo je staršia ako 45 dní. */
export async function rpvsFromCopy(ico: string): Promise<{ asOf: string; hit?: { partnerId: string; cislo: string; until: string } } | null> {
  const m = await rpvsCopyMeta();
  if (!m?.at || !m.date || Date.now() - +new Date(m.at) > 45 * 864e5) return null;
  const v = await kv().hget(KEY, ico).catch(() => null);
  if (!v) return { asOf: m.date };
  const [partnerId = "", cislo = "", until = ""] = v.split("|");
  return { asOf: m.date, hit: { partnerId, cislo, until } };
}
