import { proxyFor } from "./access";

// Bežný prehliadačový identifikátor – niektoré štátne weby odmietajú neznámych klientov
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Prechodná chyba spojenia (nie časový limit, nie HTTP odpoveď) – oplatí sa jeden rýchly opakovaný pokus. */
export function isTransientNetError(e: unknown): boolean {
  const err = e as Error & { cause?: { code?: string } };
  if (!err || err.name === "AbortError" || /Časový limit/.test(err.message || "")) return false;
  const code = err.cause?.code || (err as any).code || "";
  return /fetch failed|socket|other side closed|terminated/i.test(err.message || "") || /ECONNRESET|ECONNREFUSED|EPIPE|EAI_AGAIN|ENOTFOUND|ETIMEDOUT|UND_ERR_SOCKET|UND_ERR_CONNECT_TIMEOUT|UND_ERR_CLOSED/.test(code);
}

/**
 * fetch s časovým limitom; registre blokujúce dátové centrá idú cez proxy. Pri prechodnej chybe spojenia (ECONNRESET, DNS…), ktorá
 * prišla rýchlo (do 4 s), jeden opakovaný pokus po 300 ms – väčšina „fetch failed“ z registrov je krátky výpadok spojenia.
 */
export async function fetchWithTimeout(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs = 15000 } = init;
  const t0 = Date.now();
  try {
    return await fetchOnceT(url, init);
  } catch (e) {
    const spent = Date.now() - t0;
    if (!isTransientNetError(e) || spent > Math.min(4000, timeoutMs / 2) || (init as any).noRetry) throw e;
    await new Promise((r) => setTimeout(r, 300));
    return fetchOnceT(url, { ...init, timeoutMs: Math.max(2000, timeoutMs - spent - 300) });
  }
}

async function fetchOnceT(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs = 15000, ...rest } = init;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // registre blokujúce dátové centrá (justice.gov.sk) → cez proxy nastavenú v Administrácii → Prístupy k registrom
    const px = await proxyFor(url);
    if (px && /^https?:/.test(px.url)) {
      const { fetch: viaProxy } = await import("undici");
      return (await viaProxy(url, {
        ...(rest as any),
        signal: ctrl.signal,
        headers: { "User-Agent": UA, "Accept-Language": "sk,en;q=0.8", ...((rest.headers as any) || {}) },
        dispatcher: await proxyAgent(px.url),
      })) as unknown as Response;
    }
    return await fetch(url, {
      ...rest,
      signal: ctrl.signal,
      headers: { "User-Agent": UA, "Accept-Language": "sk,en;q=0.8", ...(rest.headers || {}) },
      cache: "no-store",
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error(`Časový limit vypršal (${timeoutMs / 1000}s)`);
    throw e;
  } finally {
    clearTimeout(t);
  }
}

/** Text chyby aj s príčinou („fetch failed“ samo nič nepovie – príčina je v `cause`: ECONNRESET, certifikát, DNS …). */
export function errDetail(e: unknown): string {
  const err = e as Error & { cause?: { code?: string; message?: string; cause?: { code?: string; message?: string } } };
  const c = err?.cause;
  const parts = [c?.code, c?.message, c?.cause?.code, c?.cause?.message].filter(Boolean);
  return `${err?.message || String(e)}${parts.length ? ` (${[...new Set(parts)].join(" – ")})` : ""}`;
}

/** Načítanie cez proxy z Administrácie (Prístupy) bez ohľadu na zoznam domén – záloha pri zdroji, ktorý server nedosiahne priamo. */
export async function fetchViaProxy(url: string, timeoutMs = 120000): Promise<Response | null> {
  const { getProxyConfig } = await import("./access");
  const px = await getProxyConfig().catch(() => null);
  if (!px || !/^https?:/.test(px.url)) return null;
  const { fetch: viaProxy } = await import("undici");
  return (await viaProxy(url, { signal: AbortSignal.timeout(timeoutMs), headers: { "User-Agent": UA }, dispatcher: await proxyAgent(px.url) } as any)) as unknown as Response;
}

const agents = new Map<string, unknown>();
async function proxyAgent(url: string): Promise<any> {
  if (!agents.has(url)) {
    const { ProxyAgent } = await import("undici");
    agents.set(url, new ProxyAgent(url));
  }
  return agents.get(url);
}

export async function getJson<T = any>(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const res = await fetchWithTimeout(url, { ...init, headers: { Accept: "application/json", ...(init.headers || {}) } });
  if (!res.ok) {
    // text chyby zo servera (napr. „Column is not searchable“) – pomáha pri diagnostike
    const body = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 160);
    const e = new HttpError(res.status, `HTTP ${res.status} z ${new URL(url).host}${body ? ` (${body})` : ""}`);
    (e as any).body = body;
    throw e;
  }
  return (await res.json()) as T;
}

export async function getText(url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<string> {
  const res = await fetchWithTimeout(url, init);
  if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status} z ${new URL(url).host}`);
  return await res.text();
}

/** Jednoduchá pamäťová cache (v rámci jednej inštancie servera). */
const memo = new Map<string, { exp: number; value: unknown }>();
export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && hit.exp > Date.now()) return hit.value as T;
  const value = await fn();
  memo.set(key, { exp: Date.now() + ttlMs, value });
  return value;
}

export function stripHtml(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** Odstráni diakritiku a zníži písmená – na porovnávanie textov. */
export { fold } from "./text";
