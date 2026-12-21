import { kv } from "./auth/kv";
import { getJson } from "./http";
import { foldName } from "./aml/match";
import { KEY_NAMES } from "./sources/fsexports";

/**
 * Návrhy firiem pri písaní do poľa preverenia (IČO alebo obchodné meno) – Register právnických osôb (ŠÚ SR):
 *  - 6 – 8 číslic → `search?identifier=` (presná zhoda IČO),
 *  - text od 2 znakov → najprv vlastný index názvov podľa ZAČIATKU názvu (`fsx:names` – zoradená množina z denného exportu
 *    platiteľov DPH, `lib/sources/fsexports.ts`; okamžite, „fra“ → Franz…, Frapa…), potom, ak sú menej ako 3 návrhy,
 *  - `search?fullName=` v RPO – fulltext hľadá CELÉ SLOVÁ (bez diakritiky a veľkosti písmen) kdekoľvek v názve, takže rozpísané
 *    posledné slovo („urban partn“) sa hľadá bez neho a výsledky sa doplnkovo vyfiltrujú podľa začiatku slova.
 * Najprv existujúce subjekty, potom tie, ktorých meno sa začína hľadaným textom, kratšie mená skôr. Výsledok na 6 h v Redise.
 */
const RPO = "https://api.statistics.sk/rpo/v1/search";

export interface Suggestion {
  ico: string;
  name: string;
  /** obec sídla (index názvov) */
  town?: string;
  address?: string;
  established?: string;
  terminated?: string;
}

const current = (a?: any[]) => (a || []).filter((x) => !x?.validTo);

function addr(a: any): string {
  if (!a) return "";
  const street = [a.street, [a.regNumber || null, a.buildingNumber].filter(Boolean).join("/")].filter(Boolean).join(" ");
  return [street, [(a.postalCodes || [])[0], a.municipality?.value].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

export function mapRpoRow(r: any): Suggestion | null {
  const id = String((current(r?.identifiers)[0] || r?.identifiers?.[0])?.value || "").replace(/\D/g, "");
  const names = r?.fullNames || [];
  const name = (current(names)[0] || names[names.length - 1])?.value;
  if (!/^\d{6,8}$/.test(id) || !name) return null;
  return { ico: id.padStart(8, "0"), name, address: addr(current(r.addresses)[0] || (r.addresses || [])[0]) || undefined, established: r.establishment, terminated: r.termination };
}

export function rankSuggestions(rows: Suggestion[], q: string, limit = 8): Suggestion[] {
  const fq = foldName(q);
  const seen = new Set<string>();
  return rows
    .filter((r) => !seen.has(r.ico) && seen.add(r.ico))
    .sort((a, b) => {
      const fa = foldName(a.name), fb = foldName(b.name);
      return (a.terminated ? 1 : 0) - (b.terminated ? 1 : 0) || (fb.startsWith(fq) ? 1 : 0) - (fa.startsWith(fq) ? 1 : 0) || fa.length - fb.length;
    })
    .slice(0, limit);
}

async function rpoSearch(param: string, value: string): Promise<Suggestion[]> {
  const j = await getJson<{ results?: any[] }>(`${RPO}?${param}=${encodeURIComponent(value)}`, { timeoutMs: 8000 });
  return (j.results || []).map(mapRpoRow).filter((x): x is Suggestion => Boolean(x));
}

/** Návrhy podľa začiatku názvu z vlastného indexu (prázdne, kým nie je postavený). */
export async function prefixSearch(q: string, count = 8): Promise<Suggestion[]> {
  const fq = foldName(q);
  if (fq.length < 2) return [];
  const rows = await kv().zrangeByLex(KEY_NAMES, fq, count).catch(() => [] as string[]);
  const out: Suggestion[] = [];
  for (const m of rows) {
    const [, ico, name, town] = m.split("|");
    if (ico && name) out.push({ ico, name, town: town || undefined });
  }
  return out;
}

export async function suggestCompanies(raw: string): Promise<{ items: Suggestion[]; note?: string }> {
  const q = raw.replace(/\s+/g, " ").trim().slice(0, 120);
  const digits = q.replace(/\s/g, "");
  if (/^\d+$/.test(digits)) {
    if (digits.length < 6 || digits.length > 8) return { items: [], note: "IČO má 6 až 8 číslic" };
    return { items: (await rpoSearch("identifier", digits.padStart(8, "0"))).slice(0, 3) };
  }
  if (foldName(q).replace(/ /g, "").length < 2) return { items: [], note: "napíšte aspoň 2 znaky názvu" };
  const key = `suggest:v2:${foldName(q)}`;
  const hit = await kv().get<{ items: Suggestion[]; note?: string }>(key).catch(() => null);
  if (hit) return hit;
  const pre = await prefixSearch(q);
  let rows: Suggestion[] = [];
  if (pre.length < 3 && foldName(q).replace(/ /g, "").length >= 3) {
    const words = foldName(q).split(" ").filter(Boolean);
    rows = await rpoSearch("fullName", q).catch(() => [] as Suggestion[]);
    // posledné slovo ešte nie je dopísané: hľadať bez neho a ponechať mená, kde sa niektoré slovo ním začína
    if (!rows.length && words.length > 1) {
      const last = words[words.length - 1];
      const head = words.slice(0, -1).join(" ");
      if (head.replace(/ /g, "").length >= 3) rows = (await rpoSearch("fullName", head).catch(() => [] as Suggestion[])).filter((r) => foldName(r.name).split(" ").some((w) => w.startsWith(last)));
    }
  }
  const merged = [...pre, ...rankSuggestions(rows, q, 50).filter((r) => !pre.some((p) => p.ico === r.ico))];
  const out = { items: merged.slice(0, 8), note: merged.length ? undefined : "nič sa nenašlo – skúste celé slovo z názvu alebo IČO" };
  await kv().set(key, out, 6 * 3600).catch(() => undefined);
  return out;
}
