import { randomBytes } from "node:crypto";
import { kv } from "../auth/kv";
import { canonical, sha256 } from "../seal";
import type { DeclKuv, PepDecl } from "./declaration";
import type { ActingRole, AmlAnswers, FundsType } from "./risk";

/**
 * Dotazník klienta vopred (AML): poverený zamestnanec pošle klientovi odkaz (platný 14 dní) ešte pred preverením. Klient bez
 * prihlásenia vyplní identifikáciu (PO: IČO, FO: meno, dátum narodenia, doklad), kto za neho koná, konečných užívateľov výhod,
 * účel a povahu vzťahu, hotovosť, pôvod prostriedkov, politickú exponovanosť a konanie vo vlastnom mene a potvrdí pravdivosť
 * menom a funkciou (čas, IP, prehliadač, odtlačok SHA-256). Zamestnanec potom jedným klikom spustí AML preverenie s predvyplnenými
 * údajmi; po uložení záznamu sa dotazník k nemu pripojí ako vyhlásenie klienta. Kľúče `aml:intake:{token}`, zoznam `aml:intakes:{org}`,
 * pripojenie k záznamu `aml:intake-of:{org}:{recordId}`.
 */
export { INTAKE_ENABLED, INTAKE_OFF_MSG } from "./intake-flag";
export const INTAKE_DAYS = 14;
export const INTAKE_TOKEN_RE = /^[A-Za-z0-9_-]{24}$/;
const key = (t: string) => `aml:intake:${t}`;
const listKey = (org: string) => `aml:intakes:${org}`;
const ofKey = (org: string, rec: string) => `aml:intake-of:${org}:${rec}`;

export type ActingDecl = ActingRole;
const FUNDS: FundsType[] = ["employment", "business", "property_sale", "inheritance", "loan", "savings", "other"];

export interface IntakeAnswer {
  clientType: "PO" | "FO";
  ico?: string;
  company?: string;
  address?: string;
  name?: string;
  dob?: string;
  nationality?: string;
  idDocument?: string;
  idValidUntil?: string;
  actingName: string;
  actingRole: ActingDecl;
  actingDob?: string;
  kuv: DeclKuv[];
  purpose: string;
  relation: "business" | "occasional";
  value?: number;
  cash: "yes" | "no";
  fundsType?: FundsType;
  sourceOfFunds: string;
  pepDeclared: PepDecl;
  pepDetail?: string;
  ownBehalf: "yes" | "no";
  onBehalfOf?: string;
  email?: string;
  phone?: string;
  signerName: string;
  signerRole?: string;
  place?: string;
  note?: string;
}

export interface Intake {
  token: string;
  orgId: string;
  orgName?: string;
  /** interná poznámka – pre koho je dotazník (klient ju nevidí) */
  label?: string;
  email?: string;
  createdAt: string;
  createdBy: string;
  expiresAt: string;
  submitted?: { at: string; ip: string; ua: string; answer: IntakeAnswer; hash: string };
  recordId?: string;
}

const s = (v: unknown, n = 300) => (v === undefined || v === null ? undefined : String(v).replace(/\s+/g, " ").trim().slice(0, n) || undefined);
const err = (m: string, status = 400) => Object.assign(new Error(m), { status });
const PEP: PepDecl[] = ["no", "pep", "family", "associate"];
const ACT: ActingDecl[] = ["statutory", "proxy", "legal_rep", "client"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function createIntake(p: { orgId: string; orgName?: string; by: string; label?: string; email?: string }): Promise<Intake> {
  const token = randomBytes(18).toString("base64url");
  const now = new Date();
  const email = s(p.email, 160);
  if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(email)) throw err("Neplatný e-mail klienta.");
  const it: Intake = {
    token,
    orgId: p.orgId,
    orgName: p.orgName,
    label: s(p.label, 120),
    email,
    createdAt: now.toISOString(),
    createdBy: p.by.slice(0, 120),
    expiresAt: new Date(+now + INTAKE_DAYS * 864e5).toISOString(),
  };
  await kv().set(key(token), it);
  await kv().lpush(listKey(p.orgId), token, 200);
  return it;
}

export const intakeStatus = (it: Intake, now = Date.now()) => (it.recordId ? "used" : it.submitted ? "submitted" : +new Date(it.expiresAt) < now ? "expired" : "open");

/** Verejný pohľad – bez internej poznámky a e-mailu. */
export async function publicIntake(token: string) {
  if (!INTAKE_TOKEN_RE.test(token)) return null;
  const it = await kv().get<Intake>(key(token)).catch(() => null);
  if (!it) return null;
  return { orgName: it.orgName, expiresAt: it.expiresAt, status: intakeStatus(it), submittedAt: it.submitted?.at };
}

export function sanitizeIntake(b: any): IntakeAnswer {
  const clientType = b?.clientType === "FO" ? "FO" : b?.clientType === "PO" ? "PO" : ("" as "PO");
  const kuv: DeclKuv[] = (Array.isArray(b?.kuv) ? b.kuv : [])
    .slice(0, 12)
    .map((k: any) => ({ name: s(k?.name, 160) || "", dob: s(k?.dob, 10), residence: s(k?.residence, 200), nationality: s(k?.nationality, 60), share: s(k?.share, 60) }))
    .filter((k: DeclKuv) => k.name);
  const value = b?.value === "" || b?.value === undefined || b?.value === null ? undefined : Number(String(b.value).replace(/\s/g, "").replace(",", "."));
  const a: IntakeAnswer = {
    clientType,
    ico: s(b?.ico, 12)?.replace(/\D/g, "") || undefined,
    company: s(b?.company, 200),
    address: s(b?.address, 250),
    name: s(b?.name, 160),
    dob: s(b?.dob, 10),
    nationality: s(b?.nationality, 60),
    idDocument: s(b?.idDocument, 80),
    idValidUntil: s(b?.idValidUntil, 10),
    actingName: s(b?.actingName, 160) || "",
    actingRole: (ACT.includes(b?.actingRole) ? b.actingRole : clientType === "FO" ? "client" : "statutory") as ActingDecl,
    actingDob: s(b?.actingDob, 10),
    kuv,
    purpose: s(b?.purpose, 600) || "",
    relation: b?.relation === "occasional" ? "occasional" : "business",
    value: Number.isFinite(value) && (value as number) >= 0 ? Math.round(value as number) : undefined,
    cash: b?.cash === "yes" ? "yes" : b?.cash === "no" ? "no" : ("" as "no"),
    fundsType: FUNDS.includes(b?.fundsType) ? b.fundsType : undefined,
    sourceOfFunds: s(b?.sourceOfFunds, 600) || "",
    pepDeclared: (PEP.includes(b?.pepDeclared) ? b.pepDeclared : "") as PepDecl,
    pepDetail: s(b?.pepDetail, 300),
    ownBehalf: b?.ownBehalf === "no" ? "no" : b?.ownBehalf === "yes" ? "yes" : ("" as "yes"),
    onBehalfOf: s(b?.onBehalfOf, 300),
    email: s(b?.email, 160),
    phone: s(b?.phone, 40),
    signerName: s(b?.signerName, 160) || "",
    signerRole: s(b?.signerRole, 120),
    place: s(b?.place, 80),
    note: s(b?.note, 600),
  };
  if (!a.clientType) throw err("Vyberte, či ide o firmu alebo fyzickú osobu.");
  if (a.clientType === "PO" && !(a.ico && a.ico.length >= 6 && a.ico.length <= 8)) throw err("Uveďte IČO spoločnosti (6 až 8 číslic).");
  if (a.clientType === "FO") {
    if (!a.name) throw err("Uveďte meno a priezvisko.");
    if (!a.dob || !DATE.test(a.dob)) throw err("Uveďte dátum narodenia.");
    if (!a.idDocument) throw err("Uveďte druh a číslo dokladu totožnosti.");
  }
  for (const d of [a.idValidUntil, a.actingDob, ...a.kuv.map((k) => k.dob)]) if (d && !DATE.test(d)) throw err("Dátum zadajte v tvare RRRR-MM-DD.");
  if (!a.actingName) throw err("Uveďte, kto za klienta koná.");
  if (a.clientType === "PO" && !a.kuv.length) throw err("Uveďte aspoň jedného konečného užívateľa výhod.");
  if (!a.purpose) throw err("Opíšte účel a povahu obchodného vzťahu.");
  if (!a.cash) throw err("Vyberte, či budete platiť v hotovosti 10 000 € a viac.");
  if (!a.sourceOfFunds) throw err("Uveďte pôvod finančných prostriedkov alebo majetku.");
  if (!a.pepDeclared) throw err("Vyberte odpoveď k politicky exponovanej osobe.");
  if (a.pepDeclared !== "no" && !a.pepDetail) throw err("Uveďte meno a funkciu politicky exponovanej osoby.");
  if (!a.ownBehalf) throw err("Vyberte, či klient koná vo vlastnom mene.");
  if (a.ownBehalf === "no" && !a.onBehalfOf) throw err("Uveďte, v mene koho klient koná.");
  if (b?.confirm !== true) throw err("Potvrďte, že údaje sú pravdivé a úplné.");
  if (!a.signerName) throw err("Uveďte meno a priezvisko osoby, ktorá dotazník potvrdzuje.");
  return a;
}

export async function submitIntake(token: string, body: unknown, meta: { ip: string; ua: string }): Promise<Intake> {
  if (!INTAKE_TOKEN_RE.test(token)) throw err("Odkaz je neplatný.", 404);
  const it = await kv().get<Intake>(key(token));
  if (!it) throw err("Odkaz je neplatný.", 404);
  const st = intakeStatus(it);
  if (st === "submitted" || st === "used") throw err("Dotazník už bol odoslaný.", 409);
  if (st === "expired") throw err("Platnosť odkazu uplynula – požiadajte o nový.", 410);
  const answer = sanitizeIntake(body);
  const at = new Date().toISOString();
  const submitted = { at, ip: meta.ip.slice(0, 60), ua: meta.ua.slice(0, 200), answer, hash: sha256(canonical({ token, orgId: it.orgId, answer, at })) };
  const out: Intake = { ...it, submitted };
  await kv().set(key(token), out);
  return out;
}

export async function getIntake(orgId: string, token: string): Promise<(Intake & { status: string }) | null> {
  if (!INTAKE_TOKEN_RE.test(token)) return null;
  const it = await kv().get<Intake>(key(token)).catch(() => null);
  if (!it || it.orgId !== orgId) return null;
  return { ...it, status: intakeStatus(it) };
}

export async function listIntakes(orgId: string, limit = 100) {
  const tokens = ((await kv().lrange<string>(listKey(orgId), 0, limit - 1).catch(() => [])) || []) as string[];
  const out: (Intake & { status: string })[] = [];
  for (const t of tokens) {
    const it = await kv().get<Intake>(key(t)).catch(() => null);
    if (it && it.orgId === orgId) out.push({ ...it, status: intakeStatus(it) });
  }
  return out;
}

/** Po uložení AML záznamu: dotazník sa pripojí k záznamu (len vyplnený a len raz). */
export async function linkIntake(orgId: string, token: string, recordId: string): Promise<boolean> {
  const it = await getIntake(orgId, token);
  if (!it || !it.submitted || it.recordId) return false;
  const { status: _s, ...rest } = it;
  void _s;
  await kv().set(key(token), { ...rest, recordId });
  await kv().set(ofKey(orgId, recordId), token);
  return true;
}

export async function intakeOfRecord(orgId: string, recordId: string): Promise<Intake | null> {
  const t = await kv().get<string>(ofKey(orgId, recordId)).catch(() => null);
  if (!t) return null;
  return getIntake(orgId, t);
}

/** Predvyplnenie AML preverenia z dotazníka: vstup na preverenie a odpovede (zamestnanec ich skontroluje a doplní). */
export function intakeToScreen(a: IntakeAnswer) {
  const input =
    a.clientType === "PO"
      ? { type: "PO" as const, ico: a.ico || "" }
      : { type: "FO" as const, name: a.name || "", dob: a.dob || "", nationality: a.nationality || "", address: a.address || "", idDocument: a.idDocument || "" };
  const kuvText = a.kuv.map((k) => [k.name, k.dob && `nar. ${k.dob}`, k.share && `podiel ${k.share}`, k.residence, k.nationality].filter(Boolean).join(", ")).join("; ");
  const answers: Partial<AmlAnswers> = {
    purpose: a.purpose,
    relation: a.relation,
    value: a.value,
    cash: a.cash === "yes",
    pepDeclared: a.pepDeclared,
    sourceOfFunds: [a.sourceOfFunds, a.pepDetail && `PEP: ${a.pepDetail}`].filter(Boolean).join(" · "),
    ...(a.fundsType ? { fundsType: a.fundsType } : {}),
    ownBehalf: a.ownBehalf,
    ...(a.onBehalfOf ? { onBehalfOf: a.onBehalfOf } : {}),
    ...(kuvText ? { kuvNote: `Podľa dotazníka klienta: ${kuvText}` } : {}),
    acting: {
      role: a.actingRole,
      name: a.actingName,
      ...(a.actingDob ? { dob: a.actingDob } : {}),
      ...(a.clientType === "FO" && a.actingRole === "client" ? { idDocument: a.idDocument, ...(a.idValidUntil ? { idValidUntil: a.idValidUntil } : {}) } : {}),
    },
  };
  return { input, answers };
}

/** Obmedzenie verejného odosielania: 30 za hodinu z jednej adresy. */
export async function intakeRateLimited(ip: string): Promise<boolean> {
  return (await kv().incr(`rl:intake:${ip}`, 3600)) > 30;
}
