import { randomBytes } from "node:crypto";
import { kv } from "./auth/kv";
import { orgKey } from "./orgs";

/**
 * Jednorazové overenia (účty bez balíka, `Org.oneOff`). Každý nákup = jedno overenie (kredit) svojho druhu s platnosťou
 * 30 dní: `partner` (preverenie partnera), `aml` (AML overenie) alebo `complete` (oboje k tomu istému subjektu).
 * Overenie sa „spotrebuje“ pri prvom spustení kontrol a priradí sa k subjektu (IČO, pri fyzickej osobe meno + dátum narodenia);
 * ďalšie spustenie k tomu istému subjektu v rámci platnosti je bez ďalšieho overenia (opravy, doplnenie splnomocnenca).
 * Koncepty: pri jednorazovom účte jeden koncept na každé ešte nespustené overenie daného druhu.
 * Kľúč `org:{id}:credits` (pole, najnovšie na konci).
 */
export type CreditKind = "partner" | "aml" | "complete";
export type CreditPart = "check" | "aml";
export const CREDIT_DAYS = 30;
export const CREDIT_LABEL: Record<CreditKind, string> = { partner: "Preverenie partnera", aml: "AML overenie", complete: "Partner + AML (preverenie partnera aj AML overenie)" };

export interface CreditUse { at: string; subject: string; label?: string }
export interface Credit {
  id: string;
  kind: CreditKind;
  orderId?: string;
  boughtAt: string;
  expiresAt: string;
  check?: CreditUse;
  aml?: CreditUse;
  /** predĺženia platnosti správcom platformy (na žiadosť zákazníka) */
  extended?: { at: string; by: string; days: number; note?: string }[];
}

export const partsOf = (k: CreditKind): CreditPart[] => (k === "partner" ? ["check"] : k === "aml" ? ["aml"] : ["check", "aml"]);
const key = (orgId: string) => orgKey(orgId, "credits");
const active = (c: Credit, now = Date.now()) => +new Date(c.expiresAt) > now;
/** Subjekt overenia v jednotnom tvare: IČO, alebo „meno|dátum narodenia“ malými písmenami bez diakritiky. */
export function subjectKey(s: { ico?: string; name?: string; dob?: string }): string {
  if (s.ico) return `ico:${String(s.ico).replace(/\D/g, "")}`;
  const n = String(s.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  return `fo:${n}|${String(s.dob || "").slice(0, 10)}`;
}

export async function listCredits(orgId: string): Promise<Credit[]> {
  return (await kv().get<Credit[]>(key(orgId))) || [];
}
async function save(orgId: string, list: Credit[]) {
  await kv().set(key(orgId), list.slice(-500));
}

export async function addCredit(orgId: string, kind: CreditKind, orderId?: string, now = new Date()): Promise<Credit> {
  const c: Credit = {
    id: randomBytes(6).toString("hex"),
    kind,
    orderId,
    boughtAt: now.toISOString(),
    expiresAt: new Date(+now + CREDIT_DAYS * 864e5).toISOString(),
  };
  const list = await listCredits(orgId);
  list.push(c);
  await save(orgId, list);
  return c;
}

/**
 * Overenie pred spustením kontrol: vráti kredit, ktorý sa použije, alebo null (nie je voľné overenie).
 * Najprv kredit už priradený k tomu istému subjektu (opakované spustenie zadarmo), inak najskôr expirujúci voľný.
 */
export async function useCredit(orgId: string, part: CreditPart, subject: string, label?: string, now = new Date()): Promise<Credit | null> {
  const list = await listCredits(orgId);
  const live = list.filter((c) => active(c, +now) && partsOf(c.kind).includes(part));
  const same = live.find((c) => c[part]?.subject === subject);
  if (same) return same;
  // pri Partner + AML musí ísť o ten istý subjekt v oboch častiach
  const free = live
    .filter((c) => !c[part] && (c.kind !== "complete" || !c[part === "check" ? "aml" : "check"] || c[part === "check" ? "aml" : "check"]!.subject === subject))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0];
  if (!free) return null;
  free[part] = { at: now.toISOString(), subject, label: label?.slice(0, 160) };
  await save(orgId, list);
  return free;
}

/** Vrátenie overenia, ak kontrola nič nenašla (napr. IČO neexistuje) – použité len vtedy, keď ho toto spustenie práve priradilo. */
export async function releaseCredit(orgId: string, id: string, part: CreditPart, subject: string): Promise<void> {
  const list = await listCredits(orgId);
  const c = list.find((x) => x.id === id);
  if (!c || c[part]?.subject !== subject) return;
  delete c[part];
  await save(orgId, list);
}

/**
 * Predĺženie platnosti overenia správcom platformy (výnimka na žiadosť zákazníka – štandardne nevyužité overenie po 30 dňoch prepadá).
 * Nová platnosť sa počíta od neskoršieho z dátumov: pôvodný koniec platnosti alebo dnes, takže predĺžiť ide aj už prepadnuté overenie.
 * Predĺžiť nejde overenie, ktoré je celé spustené (nie je čo dokončiť).
 */
export async function extendCredit(orgId: string, id: string, days: number, by: string, note?: string, now = new Date()): Promise<Credit> {
  const d = Math.round(Number(days));
  if (!Number.isFinite(d) || d < 1 || d > 90) throw new Error("Predĺženie o 1 až 90 dní.");
  const list = await listCredits(orgId);
  const c = list.find((x) => x.id === id);
  if (!c) throw new Error("Overenie sa nenašlo.");
  if (!partsOf(c.kind).some((p) => !c[p])) throw new Error("Overenie je už celé spustené – nie je čo predĺžiť.");
  const from = Math.max(+new Date(c.expiresAt), +now);
  c.expiresAt = new Date(from + d * 864e5).toISOString();
  c.extended = [...(c.extended || []), { at: now.toISOString(), by, days: d, note: note?.replace(/\s+/g, " ").trim().slice(0, 200) || undefined }].slice(-20);
  await save(orgId, list);
  return c;
}

export interface CreditSummary {
  credits: (Credit & { active: boolean; open: CreditPart[] })[];
  /** voľné (nespustené) overenia podľa druhu kontroly */
  left: Record<CreditPart, number>;
  /** nákupy za posledných 30 dní – na ponuku balíka */
  recent: number;
}

export async function creditSummary(orgId: string, now = new Date()): Promise<CreditSummary> {
  const list = await listCredits(orgId);
  const credits = list
    .map((c) => ({ ...c, active: active(c, +now), open: partsOf(c.kind).filter((p) => !c[p]) }))
    .sort((a, b) => b.boughtAt.localeCompare(a.boughtAt));
  const left = { check: 0, aml: 0 };
  for (const c of credits) if (c.active) for (const p of c.open) left[p]++;
  const recent = list.filter((c) => +now - +new Date(c.boughtAt) < CREDIT_DAYS * 864e5).length;
  return { credits, left, recent };
}

/**
 * Koľko konceptov daného druhu smie mať jednorazový účet: jeden na každé platné overenie (aj už spustené – koncept sa ukladá
 * spravidla po kontrolách a zmizne uložením protokolu alebo záznamu; po uplynutí 30 dní nový koncept uložiť nejde).
 */
export async function draftAllowance(orgId: string, kind: "scan" | "aml", now = new Date()): Promise<number> {
  const part: CreditPart = kind === "scan" ? "check" : "aml";
  return (await listCredits(orgId)).filter((c) => active(c, +now) && partsOf(c.kind).includes(part)).length;
}

/** Odporúčanie balíka podľa nákupov za 30 dní (3 a viac jednorazových overení). */
export function upsell(s: CreditSummary): { show: boolean; text: string; href: string } {
  if (s.recent < 3) return { show: false, text: "", href: "" };
  const n = s.recent < 5 ? `${s.recent} jednorazové overenia` : `${s.recent} jednorazových overení`;
  const aml = s.credits.filter((c) => +new Date() - +new Date(c.boughtAt) < CREDIT_DAYS * 864e5 && c.kind !== "partner").length;
  return aml * 2 >= s.recent
    ? { show: true, text: `Za posledných 30 dní ste kúpili ${n}. Balík AML 5 za 29 € mesačne by vyšiel lacnejšie.`, href: "/objednavka#poradca" }
    : { show: true, text: `Za posledných 30 dní ste kúpili ${n}. Balík Štart s 10 overeniami za 39 € mesačne by vyšiel lacnejšie.`, href: "/objednavka#poradca" };
}
