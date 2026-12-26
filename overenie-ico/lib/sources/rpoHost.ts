import { getJson, HttpError } from "../http";

/**
 * Adresa API Registra právnických osôb. Podľa dokumentácie (rpo.minv.sk/rpo-api-doc.html, zmena k 1. 1. 2027) sa REST rozhranie
 * presúva z `api.statistics.sk/rpo/v1` na `rpoapi.minv.sk/rpo/v1`. Do 31. 12. 2026 sa skúša najprv stará adresa, od 1. 1. 2027 nová;
 * pri rýchlej chybe (DNS, spojenie, 404/410, presmerovanie, do 6 s) sa skúsi druhá a úspešná sa zapamätá v inštancii.
 * Prepísať: `RPO_BASE_URL` (jediná adresa, bez záložnej).
 */
export const RPO_OLD = "https://api.statistics.sk/rpo/v1";
export const RPO_NEW = "https://rpoapi.minv.sk/rpo/v1";
const SWITCH = Date.parse("2027-01-01T00:00:00+01:00");
let preferred: string | null = null;

export function rpoBases(now = Date.now()): string[] {
  const env = process.env.RPO_BASE_URL;
  if (env) return [env.replace(/\/$/, "")];
  const primary = preferred || (now >= SWITCH ? RPO_NEW : RPO_OLD);
  return [primary, primary === RPO_NEW ? RPO_OLD : RPO_NEW];
}
export const rpoBase = () => rpoBases()[0];
/** len pre testy */
export const resetRpoHost = () => (preferred = null);

export async function rpoJson<T = any>(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  let lastErr: unknown;
  for (const base of rpoBases()) {
    const t0 = Date.now();
    try {
      const v = await getJson<T>(`${base}${path}`, init);
      if (base !== rpoBases()[0] || !preferred) preferred = base;
      return v;
    } catch (e) {
      lastErr = e;
      const st = e instanceof HttpError ? e.status : 0;
      const hostGone = st === 404 || st === 410 || (st >= 300 && st < 400) || st === 0;
      if (!hostGone || Date.now() - t0 > 6000) throw e;
    }
  }
  throw lastErr;
}
