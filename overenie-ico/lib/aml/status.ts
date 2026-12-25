import { listsMeta } from "./lists";
import { pepMeta } from "./pep";

/** Verejný stav zoznamov (sankcie a PEP) – kedy sa naposledy úspešne obnovili a koľko záznamov majú. Bez chybových detailov. */
export interface ListsStatus {
  sanctionsAt: string | null;
  counts: Partial<Record<"EU" | "UN" | "OFAC" | "UK", number>>;
  pepAt: string | null;
  pepCount: number;
}

export async function listsStatus(): Promise<ListsStatus> {
  const [m, p] = await Promise.all([listsMeta().catch(() => null), pepMeta().catch(() => null)]);
  const counts: ListsStatus["counts"] = {};
  let latest = "";
  for (const [id, v] of Object.entries(m?.lists || {})) {
    if (!v || !v.count) continue;
    counts[id as keyof ListsStatus["counts"]] = v.count;
    if (v.at && v.at > latest) latest = v.at;
  }
  let pepAt = "";
  for (const part of Object.values(p?.parts || {})) if (part?.at && part.at > pepAt) pepAt = part.at;
  return { sanctionsAt: latest || null, counts, pepAt: pepAt || p?.at || null, pepCount: p?.count || 0 };
}
