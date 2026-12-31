import { createHash } from "node:crypto";
import { fetchWithTimeout, fold, stripHtml } from "../http";
import type { CheckResult, Ctx, Finding, SearchLog } from "../types";
import { sq } from "../searchlog";
import { MANUAL, UVO_PARKED } from "./manual";
import { kv } from "../auth/kv";
import { describeStep } from "../browser/steps";
import { classifyNotice } from "./ov";

/**
 * Registre bez API, ale s verejným vyhľadávaním (justice.gov.sk – diskvalifikácie, ÚVO – zákaz účasti, VšZP a Union – dlžníci).
 * Server položí dopyt priamo registru (bez AI) a odpoveď vyhodnotí PRÍSNE:
 *  - „found“ len vtedy, keď odpoveď obsahuje riadok s IČO (alebo menom štatutára pri diskvalifikáciách),
 *  - „clean“ len vtedy, keď register výslovne napíše, že nič nenašiel,
 *  - inak ostáva kontrola na manuálne overenie (nikdy sa nevyhodnotí „bez záznamu“ len preto, že sme odpoveď neprečítali).
 * Presné adresy a parametre vyhľadávania sa dolaďujú podľa diagnostiky (/api/diag?source=…): každý pokus si odloží výňatok odpovede.
 * Dopyty sú zdvorilé: jeden dopyt na IČO a register, výsledok sa drží 24 h v pamäti (`cached`).
 */
export interface Attempt {
  /** Register, ktorému dopyt patrí (vyhodnotenie podľa registra) */
  source?: string;
  url: string;
  method?: "GET" | "POST";
  body?: string;
  contentType?: string;
  /** Načítať cez Edge runtime vlastného nasadenia (iné sieťové adresy) – pre weby blokujúce dátové centrá */
  viaEdge?: boolean;
  /** Prípravný krok (napr. vypnutie ochrany formulára) – jeho cookies sa pošlú s hlavným dopytom */
  pre?: { url: string; method?: "GET" | "POST"; body?: string };
  /** Viac prípravných krokov za sebou v jednej relácii (cookies sa zbierajú a posielajú ďalej), napr. stránka → vypnutie ochrany formulára */
  pres?: { url: string; method?: "GET" | "POST"; body?: string }[];
  /** Len na diagnostiku – nie je to dopyt do registra (napr. hľadanie otvorených dát) */
  info?: string;
  /** Popis pokusu (zobrazí sa v diagnostike; pokus sa normálne vyhodnocuje) */
  label?: string;
}

/** Adresa vlastného nasadenia (Vercel) a token pre interné volanie Edge načítania. */
function selfOrigin(): string | null {
  const h = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return h ? `https://${h}` : process.env.SELF_ORIGIN || null;
}
function internalToken(): string {
  return createHash("sha256").update(`edgefetch:${process.env.SESSION_SECRET || "dev-only-secret-dev-only-secret-dev-only"}`).digest("hex");
}
async function fetchViaEdge(url: string, timeoutMs: number): Promise<{ status: number; body: string; contentType: string | null } | null> {
  const origin = selfOrigin();
  if (!origin) return null;
  const r = await fetchWithTimeout(`${origin}/api/edgefetch?url=${encodeURIComponent(url)}`, { headers: { "x-internal": internalToken() }, timeoutMs: timeoutMs + 3000 });
  const j = await r.json().catch(() => null);
  if (!j || typeof j.status !== "number") throw new Error(`edge: ${j?.error || `HTTP ${r.status}`}`);
  return { status: j.status, body: String(j.body || ""), contentType: j.contentType || null };
}

/**
 * Skriptovaný dopyt cez prehliadač na serveri. Na nasadení ide cez oddelenú funkciu /api/browser/flow (jediná s pribaleným Chromiom),
 * lokálne a v testoch priamo. Chyby sa vracajú ako výsledok „unknown“ s popisom.
 */
/**
 * Strop pre skript v prehliadači v rámci preverenia (diagnostika má 50 s). Záťažová skúška 6. 10. 2026: Union p95 13 s, OV pri súbežnosti
 * až 50 s (časový limit) – OV radšej skôr skončí ako manuálne s dôvodom, než aby držal celé preverenie.
 */
/**
 * Limity na beh prehliadača (ms). Limit registrov bez API je 55 s; v jednom preverení bežia až 3 behy naraz (OV, Union, exekúcie)
 * a inštancia prehliadača pustí naraz BROWSER_MAX_PER_INSTANCE (4) – OV číta až 10 strán a má najvyššiu hodnotu,
 * preto dostáva najviac času. Pri zlyhaní pred polovicou limitu sa beh raz zopakuje (studený štart Chromia, ETXTBSY, výpadok spojenia).
 */
const BROWSER_FLOW_TIMEOUT: Record<"union" | "ov" | "exek" | "vszp", number> = { union: 40000, ov: 48000, exek: 40000, vszp: 35000 };

export async function browserFlow(source: "union" | "ov" | "exek" | "vszp", ico: string, diag?: boolean): Promise<import("../browser/flows").FlowResult & { apiTemplate?: { url: string; method: string; post?: string } }> {
  const origin = selfOrigin();
  const t0 = Date.now();
  const limit = diag ? 50000 : BROWSER_FLOW_TIMEOUT[source];
  const once = async (): Promise<import("../browser/flows").FlowResult & { apiTemplate?: { url: string; method: string; post?: string } }> => {
    // Zámerne bez priameho importu lib/browser – inak by sa Chromium pribalilo aj k funkcii preverenia. Lokálne nastavte SELF_ORIGIN.
    if (!origin) throw new Error("adresa nasadenia nie je známa (SELF_ORIGIN / VERCEL_URL) – prehliadač sa volá cez /api/browser/flow");
    const r = await fetchWithTimeout(`${origin}/api/browser/flow`, { method: "POST", headers: { "x-internal": internalToken(), "content-type": "application/json" }, body: JSON.stringify({ source, ico, diag }), timeoutMs: Math.max(5000, limit - (Date.now() - t0)) });
    const j = await r.json().catch(() => null);
    if (!j || !j.verdict) throw new Error(`prehliadač: ${j?.error || `HTTP ${r.status}`}`);
    return j;
  };
  try {
    const first = await once().catch((e) => ({ verdict: "unknown" as const, rows: [] as string[], url: "", ms: Date.now() - t0, error: (e as Error).message.slice(0, 300) }));
    // neúspech s chybou (nie „bez výsledku“) a ostáva aspoň polovica limitu → jeden opakovaný pokus
    const transient = first.verdict === "unknown" && first.error && !/formulár|pole IČO|nenašlo/.test(first.error);
    if (transient && !diag && Date.now() - t0 < limit / 2) {
      const second = await once().catch((e) => ({ verdict: "unknown" as const, rows: [] as string[], url: "", ms: Date.now() - t0, error: (e as Error).message.slice(0, 300) }));
      return second.verdict !== "unknown" ? { ...second, retried: true } as any : { ...second, error: `${second.error || first.error} (2 pokusy)` };
    }
    return first;
  } catch (e) {
    return { verdict: "unknown", rows: [], url: "", ms: Date.now() - t0, error: (e as Error).message.slice(0, 300) };
  }
}

/** Hlavičky bežného prehliadača – niektoré weby (nginx/WAF) odmietajú požiadavky bez nich. */
const BROWSER_HEADERS: Record<string, string> = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
  "Accept-Language": "sk-SK,sk;q=0.9,cs;q=0.8,en;q=0.7",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Cache-Control": "max-age=0",
};

/** Z JS balíka jednostránkovej aplikácie (Union portál) vytiahne kandidátov na adresy API. */
export function apiHints(js: string): string[] {
  const out = new Set<string>();
  for (const m of js.matchAll(/["'`](https?:\/\/[^"'`\s]{6,160}|\/[A-Za-z0-9_\-./{}$]{2,120})["'`]/g)) {
    const u = m[1];
    if (/api|rest|service|dlzn|debt|search|vyhlad|zoznam|graphql|odata/i.test(u) && !/\.(js|css|png|svg|woff2?|ico|jpg)(\?|$)/i.test(u)) out.add(u);
  }
  return [...out].slice(0, 60);
}
export interface ProbeOutcome {
  result: "found" | "clean" | "unknown";
  /** záznam vyhľadávania (do kontroly aj pri manuálnom výsledku) */
  search?: SearchLog[];
  rows: string[];
  attempts: { url: string; status?: number; ms: number; error?: string; excerpt: string; verdict: "found" | "clean" | "unknown"; evidence?: string; searched?: { query: string; returned: number | null; matched: number; note?: string }; forms?: string[]; scripts?: string[]; links?: string[]; inlineScripts?: string[]; apiHints?: string[]; codeAround?: string[]; around?: string[]; snips?: string[]; mainHtml?: string; frames?: string[]; mainText?: string; selects?: string[]; chunks?: string[]; raw?: string; contentType?: string; info?: string; /** dopyt podľa mena osoby (ÚVO) */ person?: string }[];
}

/** Text hlavného obsahu (od <main>/<h1>) – bez navigácie, na čítanie výsledkov v diagnostike. */
export function mainText(html: string): string {
  const i = Math.max(html.search(/<main\b/i), html.search(/<h1\b/i), html.search(/id=["']main["']/i));
  return stripHtml(i > 0 ? html.slice(i) : html).slice(0, 5000);
}

/** Výberové polia formulárov s hodnotami možností (napr. typ vyhľadávania ÚVO). */
export function selectOptions(html: string): string[] {
  return (html.match(/<select\b[^>]*>[\s\S]*?<\/select>/gi) || []).slice(0, 6).map((sel) => {
    const name = sel.match(/name=["']([^"']+)["']/i)?.[1] || "(bez mena)";
    const opts = (sel.match(/<option\b[^>]*>[\s\S]*?<\/option>/gi) || []).slice(0, 20).map((o) => `${o.match(/value=["']([^"']*)["']/i)?.[1] ?? ""}=${stripHtml(o).slice(0, 40)}`);
    return `${name}: ${opts.join(" | ")}`;
  });
}

/**
 * Vyhodnotenie podľa registra. VšZP: výsledková tabuľka (Obchodné meno · Obec · Ulica · PSČ · Pohľadávka …) neobsahuje IČO,
 * preto sa pri dopyte podľa IČO počítajú dátové riadky tabuľky; „Nenašli sa žiadne záznamy.“ = bez záznamu.
 */
export function judgeFor(source: string, html: string, needles: string[]): { verdict: "found" | "clean" | "unknown"; rows: string[]; evidence?: string } {
  const ico = needles[0] || "";
  if (source === "union") {
    try {
      const j = JSON.parse(html);
      const data: any[] = Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : [];
      const total = typeof j?.totalRows === "number" ? j.totalRows : data.length;
      const hit = data.filter((r) => String(r?.rplIco ?? r?.ico ?? "").replace(/\s/g, "") === ico);
      if (hit.length) return { verdict: "found", rows: hit.slice(0, 5).map((r) => `${r.rplNazov || r.nazov || ""} · IČO ${ico} · pohľadávka ${r.suma ?? "?"} €${r.obec ? ` · ${r.obec}` : ""}`), evidence: JSON.stringify(hit[0]).slice(0, 300) };
      if (total === 0) return { verdict: "clean", rows: [], evidence: "totalRows = 0" };
      return { verdict: "unknown", rows: [] }; // filter zrejme nezabral (server vrátil iných dlžníkov)
    } catch {
      return { verdict: "unknown", rows: [] };
    }
  }
  if (source === "uvo") {
    const main = mainText(html);
    const f = fold(main);
    const term = fold(ico); // IČO alebo meno osoby (bez diakritiky)
    // hľadaný výraz býva v odpovedi len zakódovaný v adrese (Nov%C3%A1k, Agnieszka%20Olenderek) – porovnávame aj dekódovanú stránku
    let decoded = html;
    try {
      decoded = decodeURIComponent(html.replace(/&amp;/g, "&").replace(/\+/g, " ").replace(/%(?![0-9a-f]{2})/gi, "%25"));
    } catch {
      /* neplatné kódovanie – ostane pôvodné */
    }
    const echoed = fold(html).includes(term) || fold(decoded).includes(term);
    const m = f.match(/(\d+)\s+zaznam/);
    // ÚVO (10/2026) pri prázdnom výsledku namiesto „0 záznamov“ píše „Zadaný výraz nebol nájdený.“ – platí len pre dopyt podľa IČO
    // (IČO je v odpovedi ako hľadaný výraz); pri hľadaní podľa názvu sa pokračuje dopytom podľa IČO
    if (echoed && !m && /zadany vyraz nebol najdeny/.test(f)) {
      const i = f.indexOf("zadany vyraz nebol najdeny");
      return { verdict: "clean", rows: [], evidence: main.slice(Math.max(0, i - 40), i + 40) };
    }
    if (echoed && m) {
      const n = Number(m[1]);
      if (n === 0) return { verdict: "clean", rows: [], evidence: main.slice(Math.max(0, (m.index || 0) - 60), (m.index || 0) + 60) };
      if (f.includes(`ico ${term}`) || f.includes(term)) {
        const i = f.indexOf(term);
        const row = main.slice(Math.max(0, i - 220), i + 160);
        if (/z[aá]kaz/i.test(row)) return { verdict: "found", rows: [row], evidence: row };
      }
    }
    return { verdict: "unknown", rows: [] };
  }
  if (source === "vszp") {
    const text = stripHtml(html);
    const f = fold(text);
    const head = f.indexOf("obchodne meno");
    const echoed = fold(html).includes(fold(needles[0] || ""));
    if (head >= 0 && echoed) {
      const after = text.slice(head);
      if (/nena[sš]li sa [zž]iadne z[aá]znamy/i.test(after.slice(0, 400))) return { verdict: "clean", rows: [], evidence: after.slice(0, 160) };
      // dátové riadky tabuľky za hlavičkou
      const tables = html.match(/<table[\s\S]*?<\/table>/gi) || [];
      const results = tables.find((t) => /obchodn[eé] meno/i.test(stripHtml(t)) && /poh[lľ]ad[aá]vka/i.test(stripHtml(t)));
      if (results) {
        const rows = (results.match(/<tr[\s\S]*?<\/tr>/gi) || []).map((r) => stripHtml(r)).filter((r) => /\d/.test(r) && !/obchodn[eé] meno/i.test(r));
        if (rows.length) return { verdict: "found", rows: rows.slice(0, 10), evidence: rows[0].slice(0, 200) };
      }
    }
  }
  return judge(html, needles);
}

/** Textové okolie hľadaných reťazcov v odpovedi (diagnostika) – kde sa IČO alebo hlásenie o výsledku nachádza. */
export function around(html: string, needles: string[], max = 6): string[] {
  const text = stripHtml(html);
  const f = fold(text);
  const out: string[] = [];
  for (const n of [...needles, "žiadn", "nenašl", "nenachádz", "neboli", "dlžník", "záznam"]) {
    const i = f.indexOf(fold(n));
    if (i >= 0) out.push(`…${text.slice(Math.max(0, i - 160), i + 220)}…`);
    if (out.length >= max) break;
  }
  return out;
}

/** Úryvky kódu okolo kľúčových slov v JS balíku (diagnostika SPA) – odhalia volania API. */
export function codeAround(js: string, words: string[], max = 6): string[] {
  const out: string[] = [];
  for (const w of words) {
    let from = 0;
    while (out.length < max) {
      const i = js.indexOf(w, from);
      if (i < 0) break;
      out.push(js.slice(Math.max(0, i - 260), i + 260).replace(/\s+/g, " "));
      from = i + w.length;
    }
  }
  return out;
}

/** Z HTML vytiahne formuláre (action, metóda, polia) a skripty – na doladenie dopytov podľa diagnostiky bez prístupu k stránke. */
export function describePage(html: string): { forms: string[]; scripts: string[]; links: string[] } {
  const links = (html.match(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi) || [])
    .map((a) => {
      const href = a.match(/href=["']([^"'#]+)["']/i)?.[1] || "";
      const text = stripHtml(a).slice(0, 60);
      return `${text} → ${href}`;
    })
    .filter((l) => /zakaz|register|vyhlad|search|api|export|csv|xml|json|opendata|otvoren|dlzn|zoznam|diskvalif/i.test(l))
    .slice(0, 40);
  const forms = (html.match(/<form[\s\S]*?<\/form>/gi) || []).slice(0, 6).map((f) => {
    const action = f.match(/action=["']([^"']*)["']/i)?.[1] || "(bez action)";
    const method = f.match(/method=["']([^"']*)["']/i)?.[1] || "GET";
    const fields = (f.match(/<(input|select|textarea|button)\b[^>]*>/gi) || [])
      .map((i) => {
        const name = i.match(/name=["']([^"']*)["']/i)?.[1];
        const type = i.match(/type=["']([^"']*)["']/i)?.[1] || i.match(/^<(\w+)/)?.[1];
        const value = i.match(/value=["']([^"']{0,40})["']/i)?.[1];
        return name ? `${name}:${type}${value ? `=${value}` : ""}` : null;
      })
      .filter(Boolean);
    return `${method.toUpperCase()} ${action} [${fields.join(", ")}]`;
  });
  const scripts = (html.match(/<script[^>]*\ssrc=["']([^"']+)["']/gi) || []).map((s) => s.match(/src=["']([^"']+)["']/i)![1]).slice(0, 15);
  return { forms, scripts, links };
}

/** Vložené skripty, ktoré volajú server (ajax/fetch/eID/api) – diagnostika TYPO3 a pod. */
export function inlineScripts(html: string): string[] {
  return (html.match(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/gi) || [])
    .map((s) => s.replace(/<\/?script[^>]*>/gi, "").trim())
    .filter((s) => /ajax|fetch\(|XMLHttpRequest|eID|\/api\/|action=|dataTable|DataTable/i.test(s))
    .slice(0, 5)
    .map((s) => s.replace(/\s+/g, " ").slice(0, 700));
}

const NO_RESULTS = /(ziadne|ziadny|neboli najdene|nebol najdeny|nenasli sa|nenasiel sa|sa nenachadza|nenachadza sa|nebol zisteny|0 zaznamov|pocet zaznamov: 0|no records|no results|nothing found)/;

/** Riadky tabuľky, ktoré obsahujú hľadaný identifikátor (IČO alebo meno). */
export function matchingRows(html: string, needles: string[]): string[] {
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const hits = rows.map((r) => stripHtml(r)).filter((t) => needles.some((n) => n && fold(t).includes(fold(n))));
  if (hits.length) return hits.slice(0, 10);
  // JSON odpovede (Union portál a pod.)
  try {
    const j = JSON.parse(html);
    const arr = Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : Array.isArray(j?.items) ? j.items : Array.isArray(j?.content) ? j.content : null;
    if (arr) return arr.filter((x: any) => needles.some((n) => n && JSON.stringify(x).includes(n))).slice(0, 10).map((x: any) => JSON.stringify(x).slice(0, 300));
  } catch {
    /* nie je JSON */
  }
  return [];
}

export function judge(html: string, needles: string[]): { verdict: "found" | "clean" | "unknown"; rows: string[]; evidence?: string } {
  const rows = matchingRows(html, needles);
  if (rows.length) return { verdict: "found", rows };
  const text = fold(stripHtml(html));
  // JSON prázdne pole = register odpovedal, nič nenašiel
  if (/^\s*(\[\s*\]|\{\s*"(data|items|content)"\s*:\s*\[\s*\][^}]*\})\s*$/.test(html.trim())) return { verdict: "clean", rows: [], evidence: "prázdna odpoveď JSON" };
  // „bez záznamu“ len keď register výslovne hlási prázdny výsledok, hlásenie sa týka hľadania (v okolí je slovo o zázname / dlžníkovi / výsledku / subjekte)
  // a zároveň v odpovedi vidno náš dopyt (IČO v poli formulára) – navigačné texty typu „žiadne poplatky“ sa tak neuznajú
  const raw = fold(html);
  const echoed = needles.some((n) => n && raw.includes(fold(n)));
  if (echoed) {
    for (const m of text.matchAll(new RegExp(NO_RESULTS.source, "g"))) {
      const win = text.slice(Math.max(0, m.index! - 120), m.index! + m[0].length + 120);
      // dôkaz začína hlásením registra (nie 120 znakov hlavičky tabuľky pred ním), aby bolo v protokole vidieť, čo register povedal
      if (/(zaznam|dlzn|vysledk|subjekt|osob|zhod|polozk|record|result)/.test(win)) return { verdict: "clean", rows: [], evidence: text.slice(Math.max(0, m.index! - 30), m.index! + m[0].length + 110).trim() };
    }
  }
  return { verdict: "unknown", rows: [] };
}

export async function probe(attempts: Attempt[], needles: string[], timeoutMsIn = 12000, opts: { diag?: boolean; budgetMs?: number } = {}): Promise<ProbeOutcome> {
  const out: ProbeOutcome = { result: "unknown", rows: [], attempts: [] };
  // celkový čas na všetky pokusy – pomalý register (napr. VšZP) nesmie zdržať preverenie, po vypršaní ide záloha
  const start = Date.now();
  for (const a of attempts) {
    const left = opts.budgetMs ? opts.budgetMs - (Date.now() - start) : Infinity;
    if (left < 1500) break;
    const timeoutMs = Math.min(timeoutMsIn, left);
    const t0 = Date.now();
    try {
      let cookie = "";
      const jar = new Map<string, string>();
      for (const pre of [...(a.pres || []), ...(a.pre ? [a.pre] : [])]) {
        const pr = await fetchWithTimeout(pre.url, { method: pre.method || "GET", body: pre.body, headers: { ...BROWSER_HEADERS, ...(pre.body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}), ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}) }, timeoutMs, redirect: "manual" });
        const setCookies = (pr.headers as any).getSetCookie?.() as string[] | undefined;
        for (const c of setCookies && setCookies.length ? setCookies : [pr.headers.get("set-cookie") || ""]) {
          const kv = c.split(";")[0];
          const i = kv.indexOf("=");
          if (i > 0) jar.set(kv.slice(0, i).trim(), kv.slice(i + 1));
        }
        await pr.arrayBuffer().catch(() => undefined);
      }
      cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
      let status: number, html: string, contentType: string | null;
      if (a.viaEdge) {
        const e = await fetchViaEdge(a.url, timeoutMs);
        if (!e) {
          out.attempts.push({ url: a.url, ms: Date.now() - t0, error: "Edge načítanie nie je k dispozícii (bez adresy nasadenia)", excerpt: "", verdict: "unknown", info: a.info });
          continue;
        }
        ({ status, body: html, contentType } = e);
      } else {
        const r = await fetchWithTimeout(a.url, {
          method: a.method || "GET",
          body: a.body,
          headers: { ...BROWSER_HEADERS, ...(a.body ? { "Content-Type": a.contentType || "application/x-www-form-urlencoded", Origin: new URL(a.url).origin, Referer: a.url, "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "navigate" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
          timeoutMs,
        });
        status = r.status;
        html = await r.text();
        contentType = r.headers.get("content-type");
      }
      const ok = status >= 200 && status < 300;
      const j = ok && !a.info ? judgeFor(a.source || "", html, needles) : { verdict: "unknown" as const, rows: [] };
      const d = describePage(html);
      // web registra vrátil stránku s vlastnou chybou (VšZP 12/2026: „nastala chyba pri vykonávaní komponenty zoznam dlznikov2023
      // (komponenta neexistuje)“) – vyhľadávanie je mimo prevádzky na strane registra, nie u nás
      const siteDown = /nastala chyba pri vykon[aá]van[ií] komponenty|komponenta neexistuje/i.test(html) ? "vyhľadávanie na webe registra je mimo prevádzky (chyba na strane registra)" : undefined;
      const rec: ProbeOutcome["attempts"][number] = { ...(siteDown ? { error: siteDown } : {}), url: a.url, status, ms: Date.now() - t0, excerpt: stripHtml(html).slice(0, opts.diag ? 3000 : 1500), verdict: j.verdict, evidence: j.evidence, forms: d.forms, scripts: d.scripts, links: d.links, raw: html.slice(0, opts.diag ? 3000 : 1500), contentType: contentType || undefined, info: [a.info, a.label, a.viaEdge ? "[cez Edge]" : ""].filter(Boolean).join(" ") || undefined };
      if (opts.diag) {
        rec.around = around(html, needles);
        // HTML okolia formulára a hlásení (ochrana formulára, pole názvu, výsledok) – na doladenie bez prístupu k registru
        // VšZP: obsah stránky okolo zoznamu (bez skriptov) – kde je formulár, odkaz alebo súbor so zoznamom
        if (a.source === "vszp") {
          const i0 = Math.max(0, html.indexOf("580/2004") - 3000);
          rec.mainHtml = html.slice(i0, i0 + 20000).replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\s+/g, " ");
          rec.frames = (html.match(/<iframe[^>]*>/gi) || []).slice(0, 5);
        }
        rec.snips = ["ochran", "name=\"nazov", "name='nazov", "<form", "Nena", "Obchodn", "Vyh"].flatMap((k) => {
          const i = html.indexOf(k);
          return i >= 0 ? [`${k}: ${html.slice(Math.max(0, i - 200), i + 600).replace(/\s+/g, " ")}`] : [];
        });
        rec.inlineScripts = inlineScripts(html);
        rec.mainText = mainText(html);
        rec.selects = selectOptions(html);
      }
      // jednostránková aplikácia bez obsahu – v diagnostike prezrieme jej skripty a vytiahneme adresy API a kód okolo kľúčových slov
      if (opts.diag && j.verdict === "unknown" && d.scripts.length && stripHtml(html).length < 400) {
        const hints = new Set<string>();
        const code: string[] = [];
        for (const src of d.scripts.filter((s) => !/^https?:/.test(s) || new URL(s).origin === new URL(a.url).origin).slice(0, 3)) {
          try {
            const js = (await (await fetchWithTimeout(new URL(src, a.url).toString(), { timeoutMs })).text()).slice(0, 4_000_000);
            apiHints(js).forEach((h) => hints.add(h));
            for (const m of js.matchAll(/["'`](https?:\/\/[^"'`\s]{8,160})["'`]/g)) if (!/\.(js|css|png|svg|woff2?|ico|jpg)(\?|$)/i.test(m[1]) && !/w3\.org|schema\.org|react|npm|github/i.test(m[1])) hints.add(m[1]);
            code.push(...codeAround(js, ["dlznici", "dlznik", "baseURL", "baseUrl", "VITE_", "/pub/"], 8));
          } catch {
            /* skript sa nepodarilo načítať */
          }
        }
        rec.apiHints = [...hints].slice(0, 80);
        rec.codeAround = code.slice(0, 10);
        // lenivo načítané časti aplikácie (Vue/Vite) týkajúce sa dlžníkov – v nich je volanie API
        const chunkNames = [...new Set((rec.codeAround.join(" ").match(/\.\/(Debtors[^"')]+\.js|[A-Za-z]*[Dd]lzn[^"')]+\.js)/g) || []).map((m) => m.replace(/^\.\//, "")))];
        const chunks: string[] = [];
        for (const name of chunkNames.slice(0, 2)) {
          try {
            const js = (await (await fetchWithTimeout(new URL(`/assets/${name}`, a.url).toString(), { timeoutMs })).text()).slice(0, 2_000_000);
            chunks.push(`${name}: ${apiHints(js).join(" , ")}`);
            chunks.push(...codeAround(js, ["api", "axios", ".get(", ".post(", "dlzn", "ico"], 8).map((c) => `${name} › ${c}`));
          } catch {
            /* časť sa nepodarilo načítať */
          }
        }
        rec.chunks = chunks.slice(0, 14);
      }
      out.attempts.push(rec);
      if (j.verdict !== "unknown") {
        out.result = j.verdict;
        out.rows = j.rows;
        return out;
      }
    } catch (e) {
      out.attempts.push({ url: a.url, ms: Date.now() - t0, error: (e as Error).message, excerpt: "", verdict: "unknown", info: a.info });
    }
  }
  return out;
}

const enc = encodeURIComponent;

/** Pokusy o dopyt pre jednotlivé registre – poradie od najpravdepodobnejšieho; dolaďuje sa podľa diagnostiky. */
export function attemptsFor(id: string, ctx: Ctx): { attempts: Attempt[]; needles: string[] } {
  const ico = ctx.ico;
  const statutory = (ctx.profile.statutory || []).map((s) => s.name).filter(Boolean);
  switch (id) {
    case "diskv": {
      // Register diskvalifikácií: rozhoduje lib/sources/diskv.ts (API Infosud, dopyt podľa IČO a priezvisk štatutárov);
      // stránka justice.gov.sk je len obal aplikácie – tu ostáva jediný pokus pre diagnostiku
      return {
        attempts: [{ url: `https://obcan.justice.sk/pilot/api/ress-isu-service/v1/diskvalifikacia?query=${ico}&page=1&size=50`, label: "API Infosud podľa IČO" }],
        needles: [ico, ...statutory],
      };
    }
    case "uvo": {
      const base = "https://www.uvo.gov.sk/zaujemca-uchadzac/registre-o-hospodarskych-subjektoch/register-osob-so-zakazom";
      return {
        attempts: [
          // globálne vyhľadávanie ÚVO, výber searchType=OSZ („Osoba so zákazom“); výsledok „N záznamov“ / „Zadaný výraz nebol nájdený.“ + bloky s IČO.
          // Najprv podľa IČO (jediný dopyt, ktorý dáva „Zadaný výraz nebol nájdený“ = bez záznamu), až potom podľa obchodného mena
          // (register môže indexovať len názov; nález sa potvrdí IČO v zázname). ÚVO býva pomalé – 14 s na dopyt, 30 s spolu.
          { url: `https://www.uvo.gov.sk/vyhladavanie/globalne-vyhladavanie?globalSearch=${ico}&searchType=OSZ` },
          ...(ctx.profile.name ? [{ url: `https://www.uvo.gov.sk/vyhladavanie/globalne-vyhladavanie?globalSearch=${enc(ctx.profile.name)}&searchType=OSZ`, label: "podľa názvu" }] : []),
          { url: base, info: "stránka registra" },
        ],
        needles: [ico],
      };
    }
    case "vszp": {
      // Formulár (WebJET): POST typ (0 = samoplatitelia, 1 = zamestnávatelia a SZČO), nazov, docid=227, proceed=true; pred ním vypnutie ochrany formulára
      const base = "https://www.vszp.sk/platitelia/platenie-poistneho/zoznam-dlznikov.html";
      const body = `typ=1&nazov=${ico}&docid=227&proceed=true`;
      const pre = { url: `https://www.vszp.sk/components/form/spamprotectiondisable.jsp?backurl=${enc("/platitelia/platenie-poistneho/zoznam-dlznikov.html")}`, method: "POST" as const, body: "words=" };
      // relácia ako v prehliadači: stránka (JSESSIONID) → odkaz „deaktivovať ochranu formulárov“ (GET) → odoslanie formulára
      const session = [{ url: base }, { url: `https://www.vszp.sk/components/form/spamprotectiondisable.jsp?backurl=${enc("/platitelia/platenie-poistneho/zoznam-dlznikov.html")}` }];
      return {
        attempts: [
          { url: base, method: "POST", body, pres: session, label: "relácia + POST" },
          { url: base, method: "POST", body, pre },
          { url: base, method: "POST", body },
          { url: `${base}?typ=1&nazov=${ico}&docid=227&proceed=true` },
          { url: base, method: "POST", body: `typ=0&nazov=${ico}&docid=227&proceed=true`, pre },
        ],
        needles: [ico],
      };
    }
    case "union": {
      // Portál Union (Vue): POST /ehip-server/rest/debtors s JSON { order, count, start, <hľadaný text> } → { data: [{ rplNazov, rplIco, suma, typZs, … }], totalRows }
      // názov poľa pre hľadaný text sa doladí podľa diagnostiky – skúšajú sa bežné varianty; nesprávne pole = server vráti všetkých (nikdy „bez záznamu“)
      const api = "https://portal.unionzp.sk/ehip-server/rest/debtors";
      const body = (key: string) => JSON.stringify({ order: { ascending: false, property: "dlznikId" }, count: 50, start: 0, [key]: ico });
      return {
        attempts: ["searchText", "text", "hladanyText", "search", "filter", "query", "ico", "rplIco"].map((k) => ({ url: api, method: "POST" as const, body: body(k), contentType: "application/json", label: `pole ${k}` })),
        needles: [ico],
      };
    }
    default:
      return { attempts: [], needles: [] };
  }
}

/** Posledné zverejnenie zoznamu dlžníkov zdravotnej poisťovne – k 20. dňu mesiaca (zákon č. 580/2004 Z. z., § 25). */
export function lastPublication(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), 20);
  return d.getTime() <= now.getTime() ? d : new Date(now.getFullYear(), now.getMonth() - 1, 20);
}

export const PUBLIC_QUERY_IDS = ["diskv", "vszp", "union"] as const;

function amountIn(rows: string[]): string | undefined {
  for (const r of rows) {
    const m = r.match(/(\d{1,3}(?:[  .]\d{3})*(?:[,.]\d{2})?)\s*(€|eur)/i);
    if (m) return `${m[1].replace(/ /g, " ")} €`;
  }
  return undefined;
}

/**
 * Pokus o automatické overenie registra bez API. Vráti výsledok kontroly, alebo null, keď odpoveď registra nebola jednoznačná
 * (vtedy ostáva pôvodná manuálna kontrola). `diag` = výňatky odpovedí pre diagnostiku (len na /api/diag).
 */
/** Obchodný vestník cez prehliadač (keď import vydaní nie je zapnutý): skriptované vyhľadanie podľa IČO a roztriedenie oznámení. */
/** Záznam vyhľadávania v Obchodnom vestníku cez stránku (pevný postup v prehliadači). */
export function ovSearchLog(ico: string, r: { url: string; searched?: { query: string; returned: number | null; matched: number; note?: string }; error?: string }): SearchLog[] {
  return [
    {
      dataset: "Obchodný vestník (MS SR) – vyhľadávanie zverejnených podaní",
      queries: [sq("IČO", r.searched?.query || ico, r.searched?.returned ?? null, r.searched?.matched ?? 0, r.url, r.searched?.note || r.error)],
      rule: "podania subjektu (vyhľadané podľa IČO) za 3 roky; negatívne = likvidácia, konkurz, reštrukturalizácia, zrušenie, zníženie základného imania, výzva veriteľom, dražba; „bez záznamu“ len po prečítaní všetkých strán",
    },
  ];
}

export async function checkOvViaBrowser(ctx: Ctx): Promise<CheckResult | null> {
  if (process.env.BROWSER_DISABLED === "1") return null;
  const def = MANUAL.find((m) => m.id === "ov")!;
  const t0 = Date.now();
  const r = await browserFlow("ov", ctx.ico);
  if (r.verdict === "unknown") {
    const err = new Error(r.error || "výsledok sa nedal vyhodnotiť");
    (err as Error & { search?: SearchLog[] }).search = ovSearchLog(ctx.ico, r);
    throw err;
  }
  // každé negatívne oznámenie samostatne (druh, dátum, subjekt); postih raz za každý druh (konkurz / likvidácia / zrušenie / exekúcia …)
  const seen = new Set<string>();
  const f: Finding[] = r.verdict === "found"
    ? r.rows.slice(0, 20).map((row) => {
        const label = row.split(":")[0].trim();
        const c = classifyNotice(label);
        const first = !seen.has(c.label);
        seen.add(c.label);
        return { severity: c.severity === "info" ? def.severityIfFound : c.severity, text: `Obchodný vestník: ${row}`, penalty: first ? (c.severity === "info" ? def.penaltyIfFound : c.penalty) : 0 };
      })
    : [];
  return {
    id: def.id,
    category: def.category,
    name: def.name,
    source: def.source,
    sourceUrl: def.sourceUrl,
    verifyUrl: r.url || def.verifyUrl(ctx.ico, ctx.profile.name),
    status: r.verdict === "found" ? (f.some((x) => x.severity === "critical") ? "critical" : "warning") : "ok",
    summary: r.verdict === "found" ? `${r.rows.length} ${r.rows.length === 1 ? "negatívne oznámenie" : r.rows.length < 5 ? "negatívne oznámenia" : "negatívnych oznámení"} v Obchodnom vestníku za posledné 3 roky (vyhľadané podľa IČO ${ctx.ico}${r.searched?.returned != null ? `, prečítaných ${r.searched.returned} podaní` : ""}): ${r.rows.join("; ")}.` : `Bez negatívneho oznámenia v Obchodnom vestníku – vyhľadané podľa IČO ${ctx.ico} priamo vo Vestníku; ${r.evidence || ""}.`,
    findings: f,
    search: ovSearchLog(ctx.ico, r),
    data: { penaltyIfFound: def.penaltyIfFound, severityIfFound: def.severityIfFound, rows: r.rows, queriedUrl: r.url, via: "browser", steps: r.steps || (r.actions || []).filter((l) => !/^wait/.test(l.action)).map(describeStep).slice(0, 30) },
    checkedAt: new Date().toISOString(),
    durationMs: Date.now() - t0,
    automated: true,
  };
}

const REGISTER_NAME: Record<string, string> = {
  uvo: "Úrad pre verejné obstarávanie – register osôb so zákazom (globálne vyhľadávanie ÚVO)",
  vszp: "VšZP – zoznam dlžníkov (vyhľadávanie na vszp.sk)",
  union: "Union ZP – zoznam dlžníkov (portál Union)",
  diskv: "Register diskvalifikácií (MS SR)",
};

/** Záznam vyhľadávania z pokusov dopytu do registra bez API – každý pokus: podľa čoho, odpoveď (HTTP, hlásenie), počet záznamov. */
export function searchFromOutcome(id: string, ctx: Ctx, outcome: ProbeOutcome): SearchLog[] {
  // Union: API portálu bez tokenu aplikácie vracia 401 pri každom názve poľa – jeden riadok namiesto ôsmich
  const unauthorized = id === "union" ? outcome.attempts.filter((a) => a.status === 401 && !a.searched) : [];
  const fields = unauthorized.map((a) => (a.info || "").replace(/^pole /, "")).filter(Boolean);
  const queries = outcome.attempts
    .filter((a) => !a.info?.startsWith("otvorené dáta") && !a.info?.startsWith("stránka registra"))
    .filter((a) => !unauthorized.includes(a) || a === unauthorized[0])
    .map((a) => {
      if (unauthorized.includes(a)) return sq("IČO", ctx.ico, null, 0, a.url.replace(/\?.*$/, ""), `API portálu Union (${unauthorized.length} ${unauthorized.length === 1 ? "pole" : "polia"}: ${fields.join(", ")}): HTTP 401 – vyžaduje token aplikácie; použil sa prehliadač na serveri`);
      const byName = /podľa názvu/.test(a.info || "");
      if (a.person && a.searched) return sq("mena osoby", a.searched.query, a.searched.returned, a.searched.matched, a.url, [(a.info || "").replace(/^podľa mena osoby: [^(]*\(/, "").replace(/\)$/, ""), a.searched.note].filter(Boolean).join("; "));
      if (a.searched) return sq(byName ? "obchodného mena" : "IČO", a.searched.query, a.searched.returned, a.searched.matched, a.url, [a.info, a.searched.note].filter(Boolean).join("; "));
      const returned = a.verdict === "clean" ? 0 : a.verdict === "found" ? Math.max(1, outcome.rows.length) : null;
      const note = [
        a.info,
        a.error ? `chyba: ${a.error.slice(0, 100)}` : a.status ? `HTTP ${a.status}` : "",
        a.evidence ? `odpoveď: „${a.evidence.replace(/\s+/g, " ").trim().slice(0, 100)}“` : a.verdict === "unknown" && !a.error ? "odpoveď sa nedala vyhodnotiť" : "",
      ]
        .filter(Boolean)
        .join("; ");
      return sq(byName ? "obchodného mena" : "IČO", byName ? ctx.profile.name || "" : ctx.ico, returned, a.verdict === "found" ? returned ?? 1 : 0, a.url.replace(/([?&](key|token)=)[^&]+/gi, "$1…"), note);
    });
  return [{ dataset: REGISTER_NAME[id] || id, queries, rule: id === "uvo" ? "záznam s IČO subjektu v registri osôb so zákazom (hlásenie „Zadaný výraz nebol nájdený“ = bez záznamu); podľa mien štatutárov a spoločníkov – FO: zhoda mena = možná zhoda, overiť totožnosť" : "riadok s IČO subjektu; „bez záznamu“ len pri výslovnom hlásení registra o prázdnom výsledku" }];
}

/** Register diskvalifikácií sa nepodarilo prehľadať – aj tak povieme čo, kde a prečo (nie len „nebolo tam“). */
function diskvFailLog(ctx: Ctx, url: string, note: string): SearchLog[] {
  return [{ dataset: "Register diskvalifikácií (MS SR, API Infosud)", queries: [sq("IČO", ctx.ico, null, 0, url, note)], rule: "rozhodnutie s IČO subjektu alebo menom štatutára; výsledok sa nedal získať – overte ručne" }];
}

/** Meno bez titulov (Ing., JUDr., PhD., MBA…) – na dopyt do registra, ktorý tituly neindexuje. */
const plainName = (name: string) =>
  name
    .replace(/,.*$/, "")
    .split(/\s+/)
    .filter((w) => !/^(ing|mgr|judr|mudr|phdr|rndr|bc|doc|prof|paeddr|mvdr|pharmdr|dr|dis|mba|phd|csc|llm|msc|bsba|arch|akad|art|ba|ma|drsc|thdr|rsdr|dipl)\.?,?$/i.test(w))
    .join(" ")
    .trim();

interface UvoPersonAttempt {
  person: string;
  attempt: ProbeOutcome["attempts"][number];
}

/** ÚVO – globálne vyhľadávanie osôb so zákazom podľa mena osoby (štatutár, spoločník – FO); najviac 4 osoby, súbežne. */
async function uvoPersonProbes(ctx: Ctx): Promise<UvoPersonAttempt[]> {
  const { diskvPersons } = await import("./diskv");
  // len fyzické osoby – spoločník právnická osoba (s.r.o., a.s., S.A., GmbH …) sa podľa mena osoby nehľadá (ÚVO vráti nevyhodnotiteľný výsledok)
  const LEGAL = /(^|[\s,])(s\.?\s?r\.?\s?o\.?|spol\.|a\.\s?s\.?|k\.\s?s\.|v\.\s?o\.\s?s\.|družstvo|s\.\s?a\.?|sa|gmbh|ag|se|ltd\.?|limited|llc|inc\.?|plc|b\.\s?v\.?|bv|n\.\s?v\.?|nv|s\.\s?r\.\s?l\.?|srl|sp\.\s?z\s?o\.\s?o\.?|a\.\s?g\.?|holding|fund|trust)(?=$|[\s,.])/i;
  const people = diskvPersons(ctx)
    .filter((x) => x.kind !== "former" && !LEGAL.test(x.name))
    .map((x) => ({ ...x, name: plainName(x.name) }))
    .filter((x) => x.name.split(" ").length >= 2)
    .slice(0, 4);
  return Promise.all(
    people.map(async (x) => {
      const url = `https://www.uvo.gov.sk/vyhladavanie/globalne-vyhladavanie?globalSearch=${enc(x.name)}&searchType=OSZ`;
      const t0 = Date.now();
      const info = `podľa mena osoby: ${x.name} (${x.label})`;
      try {
        const r = await fetchWithTimeout(url, { headers: BROWSER_HEADERS, timeoutMs: 12000 });
        const html = await r.text();
        // „bez záznamu“ len ak stránka potvrdí, že hľadala práve toto meno (judgeFor) – inak by mohla vzniknúť falošná čistá odpoveď
        const j = r.ok ? judgeFor("uvo", html, [x.name]) : { verdict: "unknown" as const, rows: [], evidence: undefined };
        const n = Number((fold(mainText(html)).match(/(\d+)\s+zaznam/) || [])[1]);
        return { person: x.name, attempt: { url, status: r.status, ms: Date.now() - t0, excerpt: stripHtml(html).slice(0, 400), verdict: j.verdict, evidence: j.evidence, info, person: x.name, searched: { query: x.name, returned: j.verdict === "clean" ? 0 : Number.isFinite(n) ? n : null, matched: j.verdict === "found" ? 1 : 0, note: j.verdict === "found" ? "zhoda mena – overiť totožnosť" : j.verdict === "clean" ? "register hlási „Zadaný výraz nebol nájdený“" : "odpoveď sa nedala vyhodnotiť" } } };
      } catch (e) {
        return { person: x.name, attempt: { url, ms: Date.now() - t0, error: (e as Error).message, excerpt: "", verdict: "unknown" as const, info, person: x.name, searched: { query: x.name, returned: null, matched: 0, note: `chyba: ${(e as Error).message.slice(0, 80)}` } } };
      }
    }),
  );
}

/**
 * Prečo sa automatický dopyt nepodaril: rozhodujúce pokusy (podľa IČO a názvu), nie doplnkové dopyty podľa mien osôb – tie sú v zozname
 * posledné a zakrývali skutočnú príčinu. Pri odpovedi bez výsledku aj začiatok textu, ktorý register vrátil (napr. ochrana pred robotmi).
 */
export function failReason(attempts: ProbeOutcome["attempts"]): string {
  const main = attempts.filter((a) => !a.person && !/stránka registra/.test(a.info || ""));
  return (main.length ? main : attempts)
    .map((a, i) => `${a.info || (i === 0 ? "podľa IČO" : a.url)}: ${a.error || `HTTP ${a.status ?? "?"}${a.verdict === "unknown" ? ` – výsledok sa nedal vyhodnotiť, odpoveď: „${(a.excerpt || "prázdna").replace(/\s+/g, " ").trim().slice(0, 90)}“` : ""}`} (${Math.round(a.ms / 100) / 10} s)`)
    .join(" | ")
    .slice(0, 400);
}

export async function queryPublicRegister(id: string, ctx: Ctx, opts: { diag?: boolean } = {}): Promise<{ check: CheckResult | null; outcome: ProbeOutcome }> {
  const def = id === "uvo" ? UVO_PARKED : MANUAL.find((m) => m.id === id);
  const { attempts, needles } = attemptsFor(id, ctx);
  if (!def || !attempts.length) return { check: null, outcome: { result: "unknown", rows: [], attempts: [] } };
  const t0 = Date.now();
  // Register diskvalifikácií: API aplikácie Infosud (celý register v Redise, porovnanie štatutárov) – stránka sama dáta nemá
  if (id === "diskv") {
    try {
      const { checkDiskv, DISKV_API } = await import("./diskv");
      const check = await checkDiskv(ctx);
      const attempt = { url: DISKV_API, ms: Date.now() - t0, excerpt: check?.summary || "bez rozhodnutia – nepoznáme štatutárov (RPO) alebo výsledkov bolo viac, ako sa dá prečítať", verdict: (check ? (check.status === "ok" ? "clean" : check.status === "manual" ? "unknown" : "found") : "unknown") as "found" | "clean" | "unknown", info: "API Infosud" };
      if (check) return { check, outcome: { result: attempt.verdict, rows: (check.data?.rows as string[]) || [], attempts: [attempt] } };
      if (!opts.diag) return { check: null, outcome: { result: "unknown", rows: [], attempts: [attempt], search: diskvFailLog(ctx, DISKV_API, attempt.excerpt) } };
    } catch (e) {
      const search = (e as Error & { search?: SearchLog[] }).search || diskvFailLog(ctx, "https://obcan.justice.sk/pilot/api/ress-isu-service/v1/diskvalifikacia", `chyba: ${(e as Error).message.slice(0, 160)}`);
      if (!opts.diag) return { check: null, outcome: { result: "unknown", rows: [], attempts: [{ url: "diskv-api", ms: Date.now() - t0, error: (e as Error).message, excerpt: "", verdict: "unknown" }], search } };
    }
  }
  // ÚVO: pomalý web nesmie držať celé preverenie – kratší limit na pokus a strop 15 s na celý dopyt (potom manuálne s dôvodom)
  // VšZP neodpovedá serverom dátových centier (všetky pokusy vypršia) – po neúspechu 6 hodín rovno záloha, nech preverenie nečaká
  // VšZP zverejňuje zoznam raz mesačne (k 20. dňu) – výsledok overený po poslednom zverejnení platí do ďalšieho (šetrí platenú proxy)
  if (id === "vszp" && !opts.diag) {
    const m = await kv().get<{ check: CheckResult; at: string }>(`vszpm:${ctx.ico}`).catch(() => null);
    if (m?.check && +new Date(m.at) >= +lastPublication(new Date())) {
      const d = new Date(m.at).toLocaleDateString("sk-SK", { timeZone: "Europe/Bratislava" });
      return { check: { ...m.check, summary: `${m.check.summary.replace(/\s*Overené .*$/, "")} Overené ${d} v zozname zverejnenom k ${lastPublication(new Date()).toLocaleDateString("sk-SK")}.`, checkedAt: new Date().toISOString(), durationMs: 0 }, outcome: { result: m.check.status === "ok" ? "clean" : "found", rows: (m.check.data?.rows as string[]) || [], attempts: [] } };
    }
  }
  const breaker = id === "vszp" && !opts.diag ? await kv().get<string>(`cb:${id}`).catch(() => null) : null;
  if (breaker) {
    const attempt = { url: attempts[0].url, ms: 0, error: `register naposledy neodpovedal (${breaker}) – ďalší pokus o niekoľko hodín`, excerpt: "", verdict: "unknown" as const };
    const outcome: ProbeOutcome = { result: "unknown", rows: [], attempts: [attempt] };
    return { check: null, outcome: { ...outcome, search: searchFromOutcome(id, ctx, outcome) } };
  }
  // VšZP býva pomalá aj nedostupná zo serverov – najviac 18 s spolu (8 s na pokus), potom záloha FirmAPI
  // VšZP mimo diagnostiky len prvé 2 pokusy – každý ide cez platenú proxy
  const probeP = probe((id === "vszp" && !opts.diag ? attempts.slice(0, 1) : attempts).map((a) => ({ ...a, source: id })), needles, id === "uvo" ? 14000 : id === "vszp" ? 8000 : undefined, { ...opts, ...(id === "vszp" ? { budgetMs: 18000 } : {}) });
  // ÚVO: súbežne aj podľa mien osôb (štatutári, spoločníci – FO): zákaz účasti môže mať aj fyzická osoba – podnikateľ;
  // zhoda mena = možná zhoda (overiť totožnosť), nie nález s IČO
  const personsP = id === "uvo" ? uvoPersonProbes(ctx) : Promise.resolve([] as UvoPersonAttempt[]);
  const outcome =
    id === "uvo" && !opts.diag
      ? await Promise.race([probeP, new Promise<ProbeOutcome>((res) => setTimeout(() => res({ result: "unknown", rows: [], attempts: [{ url: attempts[0].url, ms: 30000, error: "ÚVO neodpovedalo do 30 s", excerpt: "", verdict: "unknown" }] }), 30000))])
      : await probeP;
  const persons = id === "uvo" ? await Promise.race([personsP, new Promise<UvoPersonAttempt[]>((res) => setTimeout(() => res([]), Math.max(2000, 30000 - (Date.now() - t0))))]) : [];
  for (const pa of persons) outcome.attempts.push(pa.attempt);
  const personHits = persons.filter((pa) => pa.attempt.verdict === "found");
  const personsUnknown = persons.filter((pa) => pa.attempt.verdict === "unknown");
  // Union: API portálu vyžaduje token aplikácie (401) → skriptovaný dopyt cez prehliadač na serveri (bez AI)
  if (outcome.result === "unknown" && id === "union" && process.env.BROWSER_DISABLED !== "1") {
    const r = await browserFlow("union", ctx.ico, opts.diag);
    outcome.attempts.push({ url: r.url, ms: r.ms, error: r.error, excerpt: (r.rendered || "").slice(0, opts.diag ? 6000 : 400), verdict: r.verdict, evidence: r.evidence, info: "prehliadač na serveri (skript)", searched: r.searched });
    if (r.verdict !== "unknown") {
      outcome.result = r.verdict;
      outcome.rows = r.rows;
    }
  }
  // VšZP: formulár je zašifrovaný v JavaScripte (WebJET) – priamy dopyt ho nevidí, vyplní ho prehliadač na serveri cez slovenskú proxy
  if (outcome.result === "unknown" && id === "vszp" && process.env.BROWSER_DISABLED !== "1" && !outcome.attempts.every((a) => a.error && /limit|timeout|abort/i.test(a.error)) && !outcome.attempts.some((a) => /mimo prevádzky/.test(a.error || ""))) {
    const r = await browserFlow("vszp", ctx.ico, opts.diag);
    outcome.attempts.push({ url: r.url, ms: r.ms, error: r.error, excerpt: (r.rendered || "").slice(0, opts.diag ? 20000 : 400), verdict: r.verdict, evidence: r.evidence, info: "prehliadač na serveri (skript)", searched: r.searched });
    if (r.verdict !== "unknown") {
      outcome.result = r.verdict;
      outcome.rows = r.rows;
    }
  }
  if (outcome.result === "unknown") {
    // VšZP: vypršanie → 6 h prestávka; odpoveď bez rozpoznaného výsledku (formulár sa zmenil) → 12 h – každý pokus ide cez platenú
    // slovenskú proxy (stránka má ~300 kB), opakovanie bez šance na výsledok by míňalo dáta; diagnostika prestávku obchádza
    if (id === "vszp" && outcome.attempts.length) {
      const timeouts = outcome.attempts.every((a) => a.error && /limit|timeout|abort/i.test(a.error));
      await kv().set(`cb:${id}`, new Date().toISOString().slice(0, 16).replace("T", " "), (timeouts ? 6 : 12) * 3600).catch(() => undefined);
    }
    return { check: null, outcome: { ...outcome, search: searchFromOutcome(id, ctx, outcome) } };
  }
  const now = new Date().toISOString();
  const used = outcome.attempts.find((a) => a.verdict !== "unknown");
  const f: Finding[] = [];
  let summary: string;
  if (outcome.result === "found") {
    const amount = amountIn(outcome.rows);
    f.push({ severity: def.severityIfFound, text: `${def.name}: záznam nájdený${amount ? ` (${amount})` : ""}`, penalty: def.penaltyIfFound });
    summary = `Záznam nájdený: ${outcome.rows[0].slice(0, 240)}`;
  } else {
    const u = outcome.attempts.find((a) => a.verdict === "clean" && !a.person);
    // technická odpoveď registra (napr. „totalRows = 0“) je v „Ako sme hľadali“, nie v súhrne
    summary = `Subjekt v zozname nie je (vyhľadané podľa ${/podľa názvu/.test(u?.info || "") ? "obchodného mena" : "IČO"}).`;
  }
  if (id === "uvo" && persons.length) {
    const names = persons.map((pa) => pa.person).join(", ");
    if (personHits.length) {
      const who = personHits.map((pa) => pa.person).join(", ");
      f.push({ severity: "warning", text: `ÚVO – register osôb so zákazom: možná zhoda mena osoby (${who}) – ${personHits[0].attempt.evidence?.slice(0, 160) || ""}`, penalty: def.penaltyIfFound, cap: "caution", ask: `Overte, či je ${who} tá istá osoba ako v registri osôb so zákazom (ÚVO) – porovnajte IČO / adresu v zázname.` });
      summary += ` Podľa mien osôb (${names}): možná zhoda – ${who}, overte totožnosť.`;
    } else summary += ` Podľa mien osôb (${names}): ${personsUnknown.length ? `bez záznamu (${persons.length - personsUnknown.length}), neodpovedalo (${personsUnknown.length})` : "bez záznamu"}.`;
  }
  const result: { check: CheckResult; outcome: ProbeOutcome } = {
    check: {
      id: def.id,
      category: def.category,
      name: def.name,
      source: def.source,
      sourceUrl: def.sourceUrl,
      verifyUrl: used?.url || def.verifyUrl(ctx.ico, ctx.profile.name),
      status: outcome.result === "found" ? (def.severityIfFound === "critical" ? "critical" : "warning") : personHits.length ? "warning" : "ok",
      summary,
      findings: f,
      data: { penaltyIfFound: def.penaltyIfFound, severityIfFound: def.severityIfFound, rows: outcome.rows, queriedUrl: used?.url, persons: persons.map((pa) => ({ name: pa.person, verdict: pa.attempt.verdict })), ...(opts.diag ? { diag: outcome.attempts } : {}) },
      search: searchFromOutcome(id, ctx, outcome),
      checkedAt: now,
      durationMs: Date.now() - t0,
      automated: true,
    },
    outcome,
  };
  if (id === "vszp" && !opts.diag) await kv().set(`vszpm:${ctx.ico}`, { check: result.check, at: now }, 40 * 86400).catch(() => undefined);
  return result;
}
