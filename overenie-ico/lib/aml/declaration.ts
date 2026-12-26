import { randomBytes } from "node:crypto";
import { kv } from "../auth/kv";
import { canonical, sha256 } from "../seal";
import type { AmlRecord } from "./record";

/**
 * Online vyhlásenie klienta (AML): poverený zamestnanec vytvorí k uloženému záznamu jednorazový odkaz (platný 14 dní), klient
 * otvorí stránku `/vyhlasenie/{token}` bez prihlásenia, skontroluje a doplní predvyplnené údaje (koneční užívatelia výhod,
 * politická exponovanosť, konanie vo vlastnom mene, pôvod prostriedkov, účel) a potvrdí pravdivosť menom a funkciou.
 * Uloží sa odpoveď s časom, IP adresou, prehliadačom a odtlačkom SHA-256; odkaz potom už nejde použiť. Ide o jednoduchý
 * elektronický prejav vôle (nie kvalifikovaný podpis) – pri zvýšenom riziku odporúčame aj podpis vlastnoručne alebo KEP.
 * Záznam AML sa nemení (odtlačok); vyhlásenie je samostatný doklad k záznamu (`aml:decl:{token}`, zoznam `aml:decls:{org}:{id}`).
 */
export const DECL_DAYS = 14;
const key = (t: string) => `aml:decl:${t}`;
const listKey = (org: string, id: string) => `aml:decls:${org}:${id}`;
export const TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;

export type PepDecl = "no" | "pep" | "family" | "associate";
export interface DeclKuv {
  name: string;
  dob?: string;
  residence?: string;
  nationality?: string;
  share?: string;
}
export interface DeclPrefill {
  clientType: "PO" | "FO";
  client: string;
  ico?: string;
  address?: string;
  kuv: DeclKuv[];
  pepDeclared: PepDecl;
  ownBehalf: "yes" | "no";
  onBehalfOf?: string;
  sourceOfFunds?: string;
  purpose?: string;
}
export interface DeclAnswer {
  kuv: DeclKuv[];
  pepDeclared: PepDecl;
  pepDetail?: string;
  ownBehalf: "yes" | "no";
  onBehalfOf?: string;
  sourceOfFunds: string;
  purpose?: string;
  signerName: string;
  signerRole?: string;
  place?: string;
  note?: string;
}
export interface Declaration {
  token: string;
  orgId: string;
  orgName?: string;
  recordId: string;
  recordHash: string;
  createdAt: string;
  createdBy: string;
  expiresAt: string;
  prefill: DeclPrefill;
  signed?: { at: string; ip: string; ua: string; answer: DeclAnswer; hash: string };
}

const s = (v: unknown, n = 300) => (v === undefined || v === null ? undefined : String(v).replace(/\s+/g, " ").trim().slice(0, n) || undefined);
const PEP: PepDecl[] = ["no", "pep", "family", "associate"];

export function prefillFrom(r: AmlRecord): DeclPrefill {
  const sc = r.screening;
  const a = r.answers || ({} as AmlRecord["answers"]);
  const po = sc.input.type === "PO";
  const shares = new Map((sc.ownership?.kuvProposal || []).map((k) => [k.name, k.share]));
  const names = [...new Set([...(sc.kuv || []), ...(sc.ownership?.kuvProposal || []).map((k) => k.name)])];
  return {
    clientType: sc.input.type,
    client: (po ? sc.profile?.name : sc.input.name) || "",
    ...(po && sc.profile?.ico ? { ico: sc.profile.ico } : {}),
    ...(po && sc.profile?.address ? { address: sc.profile.address } : {}),
    kuv: po ? names.slice(0, 10).map((n) => ({ name: n, ...(shares.get(n) !== undefined ? { share: `${shares.get(n)} %` } : {}) })) : [],
    pepDeclared: (PEP.includes(a.pepDeclared as PepDecl) ? a.pepDeclared : "no") as PepDecl,
    ownBehalf: a.ownBehalf === "no" ? "no" : "yes",
    ...(a.onBehalfOf ? { onBehalfOf: a.onBehalfOf } : {}),
    ...(a.sourceOfFunds ? { sourceOfFunds: a.sourceOfFunds } : {}),
    ...(a.purpose ? { purpose: a.purpose } : {}),
  };
}

export async function createDeclaration(r: AmlRecord, by: string): Promise<Declaration> {
  const token = randomBytes(18).toString("base64url");
  const now = new Date();
  const d: Declaration = {
    token,
    orgId: r.orgId,
    orgName: r.orgName,
    recordId: r.id,
    recordHash: r.hash,
    createdAt: now.toISOString(),
    createdBy: by.slice(0, 120),
    expiresAt: new Date(+now + DECL_DAYS * 864e5).toISOString(),
    prefill: prefillFrom(r),
  };
  await kv().set(key(token), d);
  await kv().lpush(listKey(r.orgId, r.id), token, 50);
  return d;
}

export const declStatus = (d: Declaration, now = Date.now()) => (d.signed ? "signed" : +new Date(d.expiresAt) < now ? "expired" : "open");

/** Pre verejnú stránku: bez interných údajov (firma klienta, IČO a predvyplnené odpovede áno). */
export async function publicDeclaration(token: string) {
  if (!TOKEN_RE.test(token)) return null;
  const d = await kv().get<Declaration>(key(token)).catch(() => null);
  if (!d) return null;
  return { orgName: d.orgName, recordId: d.recordId, expiresAt: d.expiresAt, status: declStatus(d), prefill: d.prefill, signedAt: d.signed?.at };
}

export function sanitizeAnswer(b: any, clientType: "PO" | "FO"): DeclAnswer {
  const kuv: DeclKuv[] = (Array.isArray(b?.kuv) ? b.kuv : [])
    .slice(0, 12)
    .map((k: any) => ({ name: s(k?.name, 160) || "", dob: s(k?.dob, 10), residence: s(k?.residence, 200), nationality: s(k?.nationality, 60), share: s(k?.share, 60) }))
    .filter((k: DeclKuv) => k.name);
  const pepDeclared = (PEP.includes(b?.pepDeclared) ? b.pepDeclared : "") as PepDecl;
  const ownBehalf = b?.ownBehalf === "no" ? "no" : b?.ownBehalf === "yes" ? "yes" : ("" as "yes");
  const a: DeclAnswer = {
    kuv,
    pepDeclared,
    pepDetail: s(b?.pepDetail, 300),
    ownBehalf,
    onBehalfOf: s(b?.onBehalfOf, 300),
    sourceOfFunds: s(b?.sourceOfFunds, 600) || "",
    purpose: s(b?.purpose, 600),
    signerName: s(b?.signerName, 160) || "",
    signerRole: s(b?.signerRole, 120),
    place: s(b?.place, 80),
    note: s(b?.note, 600),
  };
  const err = (m: string) => Object.assign(new Error(m), { status: 400 });
  if (b?.confirm !== true) throw err("Potvrďte, že údaje sú pravdivé a úplné.");
  if (!a.signerName) throw err("Uveďte meno a priezvisko osoby, ktorá vyhlásenie potvrdzuje.");
  if (!a.pepDeclared) throw err("Vyberte odpoveď k politicky exponovanej osobe.");
  if (a.pepDeclared !== "no" && !a.pepDetail) throw err("Uveďte meno a funkciu politicky exponovanej osoby.");
  if (!a.ownBehalf) throw err("Vyberte, či klient koná vo vlastnom mene.");
  if (a.ownBehalf === "no" && !a.onBehalfOf) throw err("Uveďte, v mene koho klient koná.");
  if (clientType === "PO" && !a.kuv.length) throw err("Uveďte aspoň jedného konečného užívateľa výhod.");
  if (!a.sourceOfFunds) throw err("Uveďte pôvod finančných prostriedkov alebo majetku.");
  return a;
}

export async function submitDeclaration(token: string, body: unknown, meta: { ip: string; ua: string }): Promise<Declaration> {
  if (!TOKEN_RE.test(token)) throw Object.assign(new Error("Odkaz je neplatný."), { status: 404 });
  const d = await kv().get<Declaration>(key(token));
  if (!d) throw Object.assign(new Error("Odkaz je neplatný."), { status: 404 });
  const st = declStatus(d);
  if (st === "signed") throw Object.assign(new Error("Vyhlásenie už bolo potvrdené."), { status: 409 });
  if (st === "expired") throw Object.assign(new Error("Platnosť odkazu uplynula – požiadajte o nový."), { status: 410 });
  const answer = sanitizeAnswer(body, d.prefill.clientType);
  const at = new Date().toISOString();
  const signed = { at, ip: meta.ip.slice(0, 60), ua: meta.ua.slice(0, 200), answer, hash: sha256(canonical({ token, recordId: d.recordId, recordHash: d.recordHash, prefill: d.prefill, answer, at })) };
  const out: Declaration = { ...d, signed };
  await kv().set(key(token), out);
  return out;
}

/** Vyhlásenia k záznamu pre aplikáciu (najnovšie prvé), so stavom a rozdielmi oproti dotazníku. */
export async function listDeclarations(orgId: string, recordId: string) {
  const tokens = ((await kv().lrange<string>(listKey(orgId, recordId), 0, 49).catch(() => [])) || []) as string[];
  const out: (Declaration & { status: string; differs: string[] })[] = [];
  for (const t of tokens) {
    const d = await kv().get<Declaration>(key(t)).catch(() => null);
    if (!d || d.orgId !== orgId) continue;
    const differs: string[] = [];
    if (d.signed) {
      const a = d.signed.answer;
      if (a.pepDeclared !== d.prefill.pepDeclared) differs.push("politická exponovanosť");
      if (a.ownBehalf !== d.prefill.ownBehalf) differs.push("konanie vo vlastnom mene");
      const norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim();
      const pre = new Set(d.prefill.kuv.map((k) => norm(k.name)));
      const now = new Set(a.kuv.map((k) => norm(k.name)));
      if (d.prefill.clientType === "PO" && (pre.size !== now.size || [...now].some((n) => !pre.has(n)))) differs.push("koneční užívatelia výhod");
    }
    out.push({ ...d, status: declStatus(d), differs });
  }
  return out;
}

/** Obmedzenie verejného odosielania: 30 za hodinu z jednej adresy. */
export async function declRateLimited(ip: string): Promise<boolean> {
  return (await kv().incr(`rl:decl:${ip}`, 3600)) > 30;
}
