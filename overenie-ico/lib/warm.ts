import { loadIndex } from "./aml/lists";
import { loadPepIndex } from "./aml/pep";
import { fsExportsMeta } from "./sources/fsexports";

/**
 * Zobudenie funkcie pred preverením („studený štart“): rozhranie zavolá `GET /api/check?warm=1` (resp. `/api/aml/screen?warm=1`)
 * hneď po otvorení klientskej sekcie. Funkcia sa spustí, načíta do pamäte index sankčných zoznamov a PEP (najväčšie dáta) a nadviaže
 * spojenie s databázou – preverenie potom nečaká a pomalšie registre stihnú limit. Volanie nič nezapisuje a nemení.
 */
export interface WarmResult {
  ok: boolean;
  cold: boolean;
  instance: string;
  ms: number;
  sanctions: boolean;
  pep: boolean;
  fsIndex: boolean;
}

export async function warmUp(instance: string, cold: boolean): Promise<WarmResult> {
  const t = Date.now();
  const [sanctions, pep, fsIndex] = await Promise.all([
    loadIndex().then(Boolean).catch(() => false),
    loadPepIndex().then(Boolean).catch(() => false),
    fsExportsMeta().then(Boolean).catch(() => false),
  ]);
  return { ok: true, cold, instance, ms: Date.now() - t, sanctions, pep, fsIndex };
}
