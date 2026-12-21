import { fetchWithTimeout } from "../http";
import { normDob } from "./match";
import type { AmlHit, AmlProvider, AmlQuery, AmlSourceType } from "./provider";

/**
 * dilisense AML Screening API (https://developers.dilisense.com) – sankčné zoznamy (EÚ, OSN, OFAC, UK a ďalšie), PEP
 * aj s rodinnými príslušníkmi, kriminálne zoznamy. GET https://api.dilisense.com/v1/checkIndividual | checkEntity,
 * hlavička `x-api-key`. Odpoveď: { timestamp, total_hits, found_records[] }. Jedno volanie = jedna spoplatnená kontrola
 * (100 mesačne zadarmo, potom 0,10 €). Pozor na podmienky: výsledky v protokoloch pre zákazníkov vyžadujú dohodu o ďalšom predaji.
 */
export const DILISENSE_BASE = "https://api.dilisense.com/v1";

export const dilisenseKey = () => process.env.DILISENSE_API_KEY || "";

const arr = (v: unknown): string[] => (Array.isArray(v) ? v : v ? [v] : []).map((x) => String(x)).filter((x) => x && x !== "0");

/** dd/mm/yyyy (dilisense) → YYYY-MM-DD */
function dobFrom(s: string): string | undefined {
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return normDob(s);
}

function listedOn(v: unknown): string | undefined {
  const s = String(v ?? "");
  if (!s || s === "0") return undefined;
  if (/^\d{10,13}$/.test(s)) return new Date(Number(s.length === 10 ? Number(s) * 1000 : s)).toISOString().slice(0, 10);
  return normDob(s);
}

export function parseDilisense(json: any): { hits: AmlHit[]; total: number } {
  const recs: any[] = Array.isArray(json?.found_records) ? json.found_records : [];
  const hits = recs.map((r): AmlHit => {
    const st = String(r.source_type || "").toUpperCase();
    const et = String(r.entity_type || "").toUpperCase();
    return {
      name: String(r.name || [arr(r.given_names).join(" "), arr(r.last_names).join(" ")].join(" ")).trim(),
      aliases: arr(r.alias_names).slice(0, 30),
      sourceType: (["SANCTION", "PEP", "CRIMINAL"].includes(st) ? st : "OTHER") as AmlSourceType,
      sourceId: String(r.source_id || ""),
      entityType: et === "INDIVIDUAL" ? "INDIVIDUAL" : et === "ENTITY" ? "ENTITY" : "OTHER",
      pepType: r.pep_type ? String(r.pep_type) : undefined,
      positions: arr(r.positions).slice(0, 5),
      dob: arr(r.date_of_birth).map(dobFrom).filter((x): x is string => Boolean(x)),
      citizenship: arr(r.citizenship),
      details: [arr(r.sanction_details).join("; "), typeof r.description === "string" ? r.description : ""].filter(Boolean).join(" – ").slice(0, 400) || undefined,
      listedOn: listedOn(r.list_date),
    };
  });
  return { hits, total: Number(json?.total_hits ?? hits.length) || hits.length };
}

export const dilisense: AmlProvider = {
  id: "dilisense",
  label: "dilisense (sankcie EÚ, OSN, OFAC, UK a ďalšie, PEP, kriminálne zoznamy)",
  url: "https://dilisense.com",
  async screen(q: AmlQuery) {
    const key = dilisenseKey();
    if (!key) throw new Error("AML poskytovateľ nie je nastavený (DILISENSE_API_KEY)");
    const p = new URLSearchParams({ names: q.name, fuzzy_search: "1" });
    if (q.kind === "P" && q.dob) {
      const [y, m, d] = q.dob.split("-");
      if (y && m && d) p.set("dob", `${d}/${m}/${y}`);
    }
    const url = `${DILISENSE_BASE}/${q.kind === "P" ? "checkIndividual" : "checkEntity"}?${p}`;
    const r = await fetchWithTimeout(url, { timeoutMs: 12000, headers: { "x-api-key": key, accept: "application/json" } });
    if (r.status === 401) throw new Error("AML poskytovateľ odmietol kľúč (HTTP 401)");
    if (r.status === 429) throw new Error("AML poskytovateľ: vyčerpaná mesačná kvóta (HTTP 429)");
    if (!r.ok) throw new Error(`AML poskytovateľ: HTTP ${r.status}`);
    return { ...parseDilisense(await r.json()), url };
  },
};
