import { fetchWithTimeout } from "../http";
import type { CheckResult, CompanyProfile, Finding } from "../types";
import { ARES_OFFICE, aresBase, aresCompany, aresProfile } from "./ares";

/**
 * Preverenie českej firmy (IČO, ktoré nie je v RPO SR, ale je v ARES): identifikácia z ARES (základné údaje + obchodný register),
 * spoľahlivosť platiteľa DPH a zverejnené účty (MF ČR – rozhranie CRPDPH, SOAP), insolvenčný register (ISIR – verejná webová služba
 * pre CUZK, SOAP), sankčné zoznamy, PEP a médiá (spoločné s SK). Závierky (Sbírka listin), exekúcie (CEE) a živnostenský register sa
 * overujú v zdroji – v protokole sú ako odkazy bez vplyvu na skóre.
 */
export const CZ_META: Record<string, { name: string; category: CheckResult["category"]; source: string; sourceUrl: string }> = {
  "cz-ares": { name: "Obchodný register ČR a ARES", category: "register", source: "Ministerstvo financií ČR – ARES", sourceUrl: "https://ares.gov.cz" },
  "cz-vat": { name: "Spoľahlivosť platiteľa DPH a zverejnené účty (ČR)", category: "tax", source: "Ministerstvo financií ČR – registr plátců DPH (CRPDPH)", sourceUrl: "https://adisspr.mfcr.cz/adistc/adis/idpr_pub/dpr/query.faces" },
  "cz-isir": { name: "Insolvenčný register ČR", category: "insolvency", source: "Ministerstvo spravedlnosti ČR – ISIR", sourceUrl: "https://isir.justice.cz" },
  "cz-links": { name: "Závierky, exekúcie a živnostenský register (ČR)", category: "financials", source: "justice.cz, CEE, RŽP", sourceUrl: "https://or.justice.cz" },
};
export const czVatUrl = () => process.env.CZ_VAT_URL || "https://adisrws.mfcr.cz/adistc/axis2/services/rozhraniCRPDPH.rozhraniCRPDPHSOAP";
export const czIsirUrl = () => process.env.CZ_ISIR_URL || "https://isir.justice.cz:8443/isir_cuzk_ws/IsirWsCuzkService";

const now = () => new Date().toISOString();
const base = (id: string, status: CheckResult["status"], summary: string, findings: Finding[] = [], extra: Partial<CheckResult> = {}): CheckResult => ({
  id,
  ...CZ_META[id],
  status,
  summary,
  findings,
  checkedAt: now(),
  durationMs: 0,
  automated: true,
  ...extra,
});
const tag = (xml: string, name: string) => xml.match(new RegExp(`<(?:\\w+:)?${name}[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`))?.[1]?.trim();
const attr = (xml: string, name: string) => xml.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

/** Základné údaje z ARES (aj pre subjekty mimo obchodného registra – živnostníci). */
export function parseAresBasic(j: any): Partial<CompanyProfile> & { dic?: string; legalFormCode?: string } {
  const s = j?.sidlo || {};
  return {
    ico: j?.ico,
    name: j?.obchodniJmeno,
    address: s.textovaAdresa || [s.nazevUlice, s.cisloDomovni, s.nazevObce, s.psc].filter(Boolean).join(" ") || undefined,
    established: j?.datumVzniku,
    terminated: j?.datumZaniku || undefined,
    dic: j?.dic,
    legalFormCode: j?.pravniForma,
  };
}

export async function aresBasic(ico: string): Promise<{ data: ReturnType<typeof parseAresBasic> | null; status: number; error?: string }> {
  try {
    const r = await fetchWithTimeout(`${aresBase()}/ekonomicke-subjekty/${ico}`, { headers: { Accept: "application/json" }, timeoutMs: 10000 });
    if (r.status === 404) return { data: null, status: 404 };
    if (!r.ok) return { data: null, status: r.status, error: `HTTP ${r.status}` };
    return { data: parseAresBasic(await r.json()), status: r.status };
  } catch (e) {
    return { data: null, status: 0, error: (e as Error).message.slice(0, 160) };
  }
}

/** Profil českej firmy: základné údaje + štatutári a spoločníci z obchodného registra (ak je zapísaná). null = v ARES nie je. */
export async function czProfile(ico: string): Promise<{ profile: CompanyProfile & { dic?: string }; inVr: boolean } | null> {
  const [b, vr] = await Promise.all([aresBasic(ico), aresCompany(ico).catch(() => null)]);
  if (!b.data?.name && !vr?.company?.name) {
    if (b.status === 404 || vr?.status === 404) return null;
    throw Object.assign(new Error(`ARES neodpovedal (${b.error || vr?.error || "chyba"})`), { status: 502 });
  }
  const p = vr?.company?.name ? aresProfile(vr.company) : ({ ico, registrationOffice: ARES_OFFICE } as CompanyProfile);
  return {
    profile: { ...p, ico, name: b.data?.name || p.name, address: b.data?.address || p.address, established: b.data?.established, terminated: b.data?.terminated, dic: b.data?.dic, registrationOffice: ARES_OFFICE } as CompanyProfile & { dic?: string },
    inVr: Boolean(vr?.company?.name),
  };
}

export function checkCzAres(p: CompanyProfile, inVr: boolean): CheckResult {
  const f: Finding[] = [];
  if (p.terminated) f.push({ severity: "critical", text: `Subjekt zanikol ${p.terminated} (ARES)`, penalty: 100 });
  if (p.established && Date.now() - +new Date(p.established) < 365 * 864e5) f.push({ severity: "warning", text: `Subjekt vznikol ${p.established} – menej ako rok`, penalty: 10 });
  if (!inVr) f.push({ severity: "info", text: "Subjekt nie je zapísaný v obchodnom registri ČR (napr. živnostník) – štatutárov a spoločníkov ARES neuvádza", penalty: 0 });
  const st = (p.statutory || []).map((x) => x.name).slice(0, 4).join(", ");
  return base("cz-ares", p.terminated ? "critical" : f.some((x) => x.severity === "warning") ? "warning" : "ok", `${p.name}${p.address ? `, ${p.address}` : ""}${p.established ? ` · vznik ${p.established}` : ""}${st ? ` · štatutári: ${st}` : ""}`, f, {
    verifyUrl: `https://ares.gov.cz/ekonomicke-subjekty?ico=${p.ico}`,
  });
}

/** Odpoveď CRPDPH → stav platiteľa a zverejnené účty. */
export function parseCzVat(xml: string): { found: boolean; unreliable?: boolean; accounts: string[]; error?: string } {
  const fault = tag(xml, "faultstring");
  if (fault) return { found: false, accounts: [], error: fault.slice(0, 160) };
  const st = xml.match(/<(?:\w+:)?statusPlatceDPH\b[^>]*>/)?.[0] || "";
  const flag = attr(st, "nespolehlivyPlatce");
  if (!flag || flag === "NENALEZEN") return { found: false, accounts: [] };
  const accounts = [...xml.matchAll(/<(?:\w+:)?standardniUcet\b[^>]*>/g)].map((m) => `${attr(m[0], "predcisli") ? `${attr(m[0], "predcisli")}-` : ""}${attr(m[0], "cislo")}/${attr(m[0], "kodBanky")}`);
  for (const m of xml.matchAll(/<(?:\w+:)?nestandardniUcet\b[^>]*>/g)) if (attr(m[0], "cislo")) accounts.push(String(attr(m[0], "cislo")));
  return { found: true, unreliable: flag === "ANO", accounts };
}

export async function checkCzVat(p: CompanyProfile & { dic?: string }): Promise<CheckResult> {
  const t0 = Date.now();
  const dic = String(p.dic || `CZ${p.ico}`).replace(/^CZ/i, "");
  const body = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:roz="http://adis.mfcr.cz/rozhraniCRPDPH/"><soapenv:Body><roz:StatusNespolehlivyPlatceRozsirenyRequest><roz:dic>${dic}</roz:dic></roz:StatusNespolehlivyPlatceRozsirenyRequest></soapenv:Body></soapenv:Envelope>`;
  try {
    const r = await fetchWithTimeout(czVatUrl(), { method: "POST", headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: "getStatusNespolehlivyPlatceRozsireny" }, body, timeoutMs: 12000 });
    const x = parseCzVat(await r.text());
    if (x.error || (!r.ok && !x.found)) return base("cz-vat", "error", `Registr plátců DPH neodpovedal (${x.error || `HTTP ${r.status}`}). Overte v zdroji.`, [], { durationMs: Date.now() - t0, verifyUrl: CZ_META["cz-vat"].sourceUrl });
    if (!x.found) return base("cz-vat", "info", "Subjekt nie je platiteľom DPH v ČR (alebo DIČ nie je v registri).", [], { durationMs: Date.now() - t0, verifyUrl: CZ_META["cz-vat"].sourceUrl });
    if (x.unreliable) return base("cz-vat", "critical", "Nespoľahlivý platiteľ DPH (MF ČR) – pri platbe hrozí ručenie za DPH.", [{ severity: "critical", text: "Nespoľahlivý platiteľ DPH podľa MF ČR", penalty: 40 }], { durationMs: Date.now() - t0, data: { accounts: x.accounts } });
    return base("cz-vat", "ok", `Spoľahlivý platiteľ DPH${x.accounts.length ? ` · zverejnené účty: ${x.accounts.slice(0, 3).join(", ")}${x.accounts.length > 3 ? ` (+${x.accounts.length - 3})` : ""}` : " · bez zverejneného účtu"}`, x.accounts.length ? [] : [{ severity: "info", text: "Platiteľ DPH nemá zverejnený bankový účet – platba na nezverejnený účet nad limit môže viesť k ručeniu", penalty: 0 }], { durationMs: Date.now() - t0, data: { accounts: x.accounts } });
  } catch (e) {
    return base("cz-vat", "error", `Registr plátců DPH neodpovedal (${(e as Error).message.slice(0, 80)}). Overte v zdroji.`, [], { durationMs: Date.now() - t0, verifyUrl: CZ_META["cz-vat"].sourceUrl });
  }
}

/** Odpoveď ISIR → konania (spisová značka, stav, súd, odkaz). */
export function parseIsir(xml: string): { error?: string; items: { mark: string; state: string; court?: string; url?: string; active: boolean }[] } {
  const fault = tag(xml, "faultstring");
  if (fault) return { error: fault.slice(0, 160), items: [] };
  const code = tag(xml, "kodChyby");
  if (code && code !== "WS2") return { error: `${code} ${tag(xml, "textChyby") || ""}`.trim(), items: [] };
  const items = [...xml.matchAll(/<(?:\w+:)?data>([\s\S]*?)<\/(?:\w+:)?data>/g)].map((m) => {
    const d = m[1];
    const state = (tag(d, "druhStavKonkursu") || tag(d, "druhStavRizeni") || "").toUpperCase();
    const mark = [tag(d, "druhVec") || "INS", tag(d, "bcVec"), tag(d, "rocnik")].filter(Boolean).join(" ").replace(/^(\S+) (\d+) (\d{4})$/, "$1 $2/$3");
    return { mark, state, court: tag(d, "nazevOrganizace"), url: tag(d, "urlDetailRizeni"), active: !/VYŘÍZEN|VYRIZEN|SKONČEN|SKONCEN|ODŠKRT|ODSKRT|PRAVOMOC|ZRUŠEN|ZRUSEN/.test(state) };
  });
  return { items };
}

export async function checkCzIsir(p: CompanyProfile): Promise<CheckResult> {
  const t0 = Date.now();
  const body = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:typ="http://isirws.cca.cz/types/"><soapenv:Body><typ:getIsirWsCuzkDataRequest><ic>${p.ico}</ic><maxPocetVysledku>50</maxPocetVysledku></typ:getIsirWsCuzkDataRequest></soapenv:Body></soapenv:Envelope>`;
  const verifyUrl = `https://isir.justice.cz/isir/ueu/vysledek_lustrace.do?ic=${p.ico}&aktualnost=AKTUALNI_I_UKONCENA`;
  try {
    const r = await fetchWithTimeout(czIsirUrl(), { method: "POST", headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: "" }, body, timeoutMs: 12000 });
    const x = parseIsir(await r.text());
    if (x.error || !r.ok) return base("cz-isir", "error", `Insolvenčný register neodpovedal (${x.error || `HTTP ${r.status}`}). Overte v zdroji.`, [], { durationMs: Date.now() - t0, verifyUrl });
    const act = x.items.filter((i) => i.active);
    if (act.length)
      return base("cz-isir", "critical", `Insolvenčné konanie: ${act.map((i) => `${i.mark} (${i.state.toLowerCase() || "prebieha"})`).join("; ")}`, act.map((i) => ({ severity: "critical" as const, text: `Insolvenčné konanie ${i.mark}${i.court ? `, ${i.court}` : ""} – ${i.state.toLowerCase() || "prebieha"}`, penalty: 60 })), { durationMs: Date.now() - t0, verifyUrl, data: { items: x.items } });
    if (x.items.length) return base("cz-isir", "warning", `Skončené insolvenčné konanie v minulosti: ${x.items.map((i) => i.mark).join("; ")}`, [{ severity: "warning", text: "V minulosti insolvenčné konanie (skončené)", penalty: 10 }], { durationMs: Date.now() - t0, verifyUrl, data: { items: x.items } });
    return base("cz-isir", "ok", "Bez záznamu v insolvenčnom registri ČR.", [], { durationMs: Date.now() - t0, verifyUrl });
  } catch (e) {
    return base("cz-isir", "error", `Insolvenčný register neodpovedal (${(e as Error).message.slice(0, 80)}). Overte v zdroji.`, [], { durationMs: Date.now() - t0, verifyUrl });
  }
}

/** Zdroje bez verejného API – odkazy do protokolu (bez vplyvu na skóre). */
export function checkCzLinks(p: CompanyProfile): CheckResult {
  return base("cz-links", "info", "Účtovné závierky (Sbírka listin), exekúcie (Centrální evidence exekucí) a živnostenské oprávnenia overte v zdroji – odkazy nižšie.", [], {
    verifyUrl: `https://or.justice.cz/ias/ui/rejstrik-$firma?ico=${p.ico}`,
    data: {
      links: [
        { label: "Sbírka listin – účtovné závierky (justice.cz)", url: `https://or.justice.cz/ias/ui/rejstrik-$firma?ico=${p.ico}` },
        { label: "Centrální evidence exekucí (spoplatnené)", url: "https://www.ceecr.cz" },
        { label: "Živnostenský register (RŽP)", url: `https://www.rzp.cz/verejne-udaje/cs/udaje/vyber-subjektu;ico=${p.ico}` },
      ],
      penaltyIfFound: 0,
    },
  });
}
