import { randomBytes } from "node:crypto";
import { kv } from "../auth/kv";
import { canonical, CODE_RE, getSealedDoc, newCode, normalizeCode, sha256 } from "../seal";
import { APP_VERSION, runOne } from "../scan";
import { checkRpvs } from "../sources/rpvs";
import { ARES_OFFICE, aresCompany, aresProfile, isCzech } from "../sources/ares";
import { amlSubjects, checkPep, checkSanctions, type AmlSubject } from "../sources/aml";
import { amlMedia, type MediaResult } from "./media";
import { missingDocs, requiredDocs, type RequiredDoc } from "./docs";
import { listExtra, verifyFile, type FileMeta } from "./files";
import { ACTING_LABEL, evaluateRisk, FUNDS_LABEL, highRiskCountry, ID_METHOD_LABEL, type ActingRole, type AmlAnswers, type RiskResult, type ScreeningSummary } from "./risk";
import type { CheckResult, CompanyProfile, Ctx } from "../types";
import { parseBirthNumber } from "./rc";

/**
 * Samostatné AML overenie klienta (právnická alebo fyzická osoba) a záznam o vykonaní starostlivosti (§ 10, § 19 zákona
 * č. 297/2008 Z. z.). Dva kroky: 1) preverenie – identifikácia (PO z RPO + KUV z RPVS), sankčné zoznamy a PEP (vlastné
 * zoznamy); výsledok sa na 24 h uloží (`aml:screen:{id}`), 2) uloženie záznamu – dotazník, posúdenie možných zhôd,
 * hodnotenie rizika (prepočíta server, `lib/aml/risk.ts`), odtlačok SHA-256; záznam sa uchováva (zákon: 5 rokov) v
 * `aml:rec:{org}:{id}`, zoznam firmy `aml:recs:{org}`.
 */
export interface AmlClientInput {
  type: "PO" | "FO";
  ico?: string;
  name?: string;
  /** FO: dátum narodenia YYYY-MM-DD */
  dob?: string;
  nationality?: string;
  address?: string;
  /** FO: druh a číslo dokladu totožnosti (do záznamu) */
  idDocument?: string;
  /** FO: dôvod overenia (vzťah ku klientovi, `lib/aml/purpose.ts`) – povinný, ochrana pred zneužitím na súkromné účely */
  purpose?: string;
  /** PO: "CZ" = česká právnická osoba (obchodný register ČR cez ARES); inak sa hľadá v RPO SR a pri nenájdení v ARES */
  country?: "SK" | "CZ";
  /** osoba, ktorá za klienta koná (ak ju poznáme pred preverením) – preverí sa v sankciách a PEP spolu s ostatnými */
  acting?: { name?: string; role?: ActingRole; dob?: string };
}

export interface Ownership {
  direct: { name: string; share?: number; entity?: boolean; country?: string; ico?: string }[];
  /** spoločníci spoločníkov – právnických osôb (o úroveň nižšie) */
  indirect: { via: string; name: string; share?: number; effective?: number; entity?: boolean; country?: string; source?: string }[];
  /** návrh konečných užívateľov výhod: podiel ≥ 25 % (priamo alebo nepriamo), inak vrcholový manažment (štatutári) */
  kuvProposal: { name: string; share?: number; basis: string }[];
  /** čo treba dohľadať (zahraniční alebo nedohľadaní spoločníci – právnické osoby, chýbajúce podiely) */
  unresolved: string[];
}

/** Vlastnícka štruktúra a návrh KUV z registra (priami spoločníci a o úroveň nižšie pri spoločníkoch – právnických osobách). */
export async function ownershipOf(profile: CompanyProfile): Promise<Ownership> {
  const direct = (profile.owners || []).map((o) => ({ name: o.name, share: o.share, entity: o.entity, country: o.country, ico: o.ico }));
  const indirect: Ownership["indirect"] = [];
  const unresolved: string[] = [];
  const foreign = (c?: string) => Boolean(c && !/sloven|^sk$|703/i.test(c));
  for (const o of direct.filter((x) => x.entity).slice(0, 3)) {
    // česká materská spoločnosť: spoločníci z obchodného registra ČR cez ARES
    if (o.ico && isCzech(o.country)) {
      const a = await aresCompany(o.ico).catch(() => null);
      const owners = a?.company?.owners || [];
      if (!a?.company) unresolved.push(`${o.name} (Česko) – ARES ${a?.status === 404 ? "subjekt v obchodnom registri ČR nenašiel" : "neodpovedal"}, vlastníkov zistite z dokladov`);
      else if (!owners.length) unresolved.push(`${o.name} (Česko) – obchodný register ČR neuvádza spoločníkov (napr. akciová spoločnosť), vlastníkov zistite z dokladov`);
      for (const x of owners) indirect.push({ via: o.name, name: x.name, share: x.share, effective: o.share !== undefined && x.share !== undefined ? Math.round(((o.share * x.share) / 100) * 10) / 10 : undefined, entity: x.entity, country: x.country, source: "ARES" });
      continue;
    }
    if (!o.ico || foreign(o.country)) {
      unresolved.push(`${o.name}${foreign(o.country) ? ` (${o.country})` : ""} – zahraničná alebo nedohľadaná právnická osoba, vlastníkov zistite z dokladov`);
      continue;
    }
    const sub = await runOne(o.ico, "rpo", {}).catch(() => null);
    const owners = sub?.profile.owners || [];
    if (!owners.length) unresolved.push(`${o.name} – register neuvádza spoločníkov (napr. akciová spoločnosť), vlastníkov zistite z dokladov`);
    for (const x of owners) indirect.push({ via: o.name, name: x.name, share: x.share, effective: o.share !== undefined && x.share !== undefined ? Math.round(((o.share * x.share) / 100) * 10) / 10 : undefined, entity: x.entity, country: x.country });
  }
  const persons = new Map<string, number | undefined>();
  for (const o of direct.filter((x) => !x.entity)) persons.set(o.name, o.share);
  for (const o of indirect.filter((x) => !x.entity)) persons.set(o.name, o.effective !== undefined || persons.get(o.name) !== undefined ? (persons.get(o.name) || 0) + (o.effective || 0) : undefined);
  const kuvProposal: Ownership["kuvProposal"] = [...persons.entries()].filter(([, sh]) => sh !== undefined && sh >= 25).map(([name, share]) => ({ name, share, basis: "podiel 25 % a viac" }));
  if (!kuvProposal.length) {
    const unknownShares = [...persons.values()].some((v) => v === undefined);
    if (unknownShares) for (const [name] of persons) kuvProposal.push({ name, basis: "spoločník – podiel register neuvádza, overte" });
    else for (const st of (profile.statutory || []).filter((x) => !x.entity)) kuvProposal.push({ name: st.name, basis: "vrcholový manažment – nikto nemá 25 % (§ 6a ods. 1 písm. c)" });
  }
  if (direct.length && direct.every((d) => d.share === undefined)) unresolved.push("register neuvádza výšku vkladov – podiely overte z výpisu z obchodného registra alebo zo zakladateľských dokumentov");
  return { direct, indirect, kuvProposal, unresolved };
}

export interface AmlScreening {
  id: string;
  orgId: string;
  at: string;
  input: AmlClientInput;
  profile?: CompanyProfile;
  kuv: string[];
  subjects: AmlSubject[];
  sanctions: CheckResult;
  pep: CheckResult;
  /** negatívne správy v médiách (adverse media) */
  media?: MediaResult;
  ownership?: Ownership;
}

export interface AmlRecord {
  id: string;
  orgId: string;
  orgName?: string;
  createdAt: string;
  createdBy: string;
  author: string;
  screening: AmlScreening;
  answers: AmlAnswers;
  /** posúdenie možných zhôd: kľúč „sanctions:0“ / „pep:1“ / „media:2“ → menovec (netýka sa) / potvrdené */
  resolutions: Record<string, "cleared" | "confirmed">;
  summary: ScreeningSummary;
  risk: RiskResult;
  appVersion: string;
  /**
   * Spoločný protokol (Preverenie partnera + AML): pripojený zapečatený protokol o preverení partnera tej istej firmy a toho istého
   * IČO. Je súčasťou obsahu, z ktorého sa počíta odtlačok – záznam AML tak viaže presne túto pečať partnera.
   */
  partner?: PartnerLink;
  /** doklady do spisu podľa odpovedí (`lib/aml/docs.ts`) a chýbajúce povinné – súčasť odtlačku */
  docs?: { required: RequiredDoc[]; missing: string[] };
  /** aktualizácia (priebežné monitorovanie): predchádzajúca verzia záznamu toho istého klienta a poradie verzie */
  previousId?: string;
  version?: number;
  hash: string;
}

/** Ukončenie obchodného vzťahu (mimo odtlačku – záznam sa nemení): od tohto dňa beží 5-ročná lehota uchovávania (§ 19). */
export interface RecordEnd {
  date: string;
  reason: string;
  by: string;
  at: string;
}
/** Súhlas štatutárneho orgánu potvrdený v aplikácii (zvýšená starostlivosť, § 12) – viaže sa na odtlačok záznamu. */
export interface RecordApproval {
  name: string;
  email: string;
  at: string;
  recordHash: string;
}

export interface PartnerLink {
  scanId: string;
  seq: number;
  code: string;
  hash: string;
  sealedAt: string;
  scannedAt: string;
  verdict: string;
  score: number;
  company?: string;
}

/** Overí a pripraví odkaz na zapečatený protokol partnera: patrí firme, obsah je uložený a nezmenený, IČO sedí s klientom. */
export async function linkPartner(orgId: string, sc: AmlScreening, ref?: { scanId?: string; seq?: number | string } | null): Promise<PartnerLink | undefined> {
  if (!ref?.scanId) return undefined;
  const doc = await getSealedDoc(orgId, String(ref.scanId), Number(ref.seq));
  if (!doc) throw Object.assign(new Error("Zapečatený protokol partnera sa nenašiel – uložte najprv PDF protokol preverenia partnera."), { status: 400 });
  if (!doc.intact) throw Object.assign(new Error("Obsah protokolu partnera sa nezhoduje s pečaťou – nedá sa pripojiť."), { status: 400 });
  if (!sc.profile?.ico || doc.seal.ico !== sc.profile.ico) throw Object.assign(new Error("Protokol partnera je k inému IČO ako AML klient."), { status: 400 });
  const s = doc.seal;
  return { scanId: s.scanId, seq: s.seq, code: s.code, hash: s.hash, sealedAt: s.sealedAt, scannedAt: s.scannedAt, verdict: s.verdict, score: s.score, company: s.company };
}

const rid = () => `AML-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
const screenKey = (id: string) => `aml:screen:${id}`;
const recKey = (org: string, id: string) => `aml:rec:${org}:${id}`;
const listKey = (org: string) => `aml:recs:${org}`;
const endKey = (org: string, id: string) => `aml:end:${org}:${id}`;
const approvalKey = (org: string, id: string) => `aml:approval:${org}:${id}`;

export async function screenClient(orgId: string, input: AmlClientInput): Promise<AmlScreening> {
  const at = new Date().toISOString();
  let profile: CompanyProfile | undefined;
  let kuv: string[] = [];
  let ownership: Ownership | undefined;
  let subjects: AmlSubject[];
  if (input.type === "PO") {
    const ico = String(input.ico || "").replace(/\D/g, "").padStart(8, "0");
    if (!/^\d{8}$/.test(ico)) throw Object.assign(new Error("Zadajte IČO právnickej osoby."), { status: 400 });
    const id = await runOne(ico, "rpo", {});
    profile = id?.profile;
    // nie je v slovenskom RPO → česká právnická osoba z ARES (obchodný register ČR)
    if (input.country === "CZ" || (profile?.notFound && !profile?.name)) {
      const a = await aresCompany(ico).catch(() => null);
      if (a?.company?.name) profile = { ...aresProfile(a.company), notFound: false };
      else if (input.country === "CZ") throw Object.assign(new Error(a?.status === 404 ? "Subjekt sa v obchodnom registri ČR (ARES) nenašiel." : `ARES neodpovedal – skúste znova. (${a?.error || ""})`), { status: a?.status === 404 ? 404 : 502 });
    }
    if (id?.check.status === "error" && !profile?.name) throw Object.assign(new Error(`Register právnických osôb neodpovedal – skúste znova. (${id.check.summary.slice(0, 120)})`), { status: 502 });
    if (!profile?.name || profile.notFound) throw Object.assign(new Error("Subjekt sa nenašiel v Registri právnických osôb SR ani v obchodnom registri ČR (ARES)."), { status: 404 });
    const czech = profile.registrationOffice === ARES_OFFICE;
    const [rv, own] = await Promise.all([czech ? Promise.resolve(undefined) : checkRpvs({ ico, profile } as Ctx).catch(() => undefined), ownershipOf(profile).catch(() => undefined)]);
    kuv = ((rv?.data as any)?.kuv || []) as string[];
    ownership = own;
    subjects = amlSubjects(profile, kuv);
    // nepriami spoločníci (fyzické osoby o úroveň nižšie) sa preveria tiež
    for (const x of own?.indirect || []) if (!x.entity && subjects.length < 14 && !subjects.some((y) => y.name === x.name)) subjects.push({ name: x.name, kind: "P", roles: [`nepriamy spoločník cez ${x.via}`] });
  } else {
    const name = String(input.name || "").replace(/\s+/g, " ").trim();
    if (name.split(" ").length < 2) throw Object.assign(new Error("Zadajte meno a priezvisko fyzickej osoby."), { status: 400 });
    subjects = [{ name, kind: "P", roles: ["klient"], dob: input.dob && /^\d{4}-\d{2}-\d{2}$/.test(input.dob) ? input.dob : undefined }];
  }
  // osoba konajúca za klienta (splnomocnenec, zástupca) – preverí sa tiež, ak už nie je medzi osobami z registra
  const an = String(input.acting?.name || "").replace(/\s+/g, " ").trim();
  if (an.split(" ").length >= 2 && input.acting?.role !== "client" && !subjects.some((x) => x.name.toLowerCase() === an.toLowerCase()))
    subjects.push({ name: an, kind: "P", roles: [`osoba konajúca za klienta – ${ACTING_LABEL[input.acting?.role || "proxy"] || "zástupca"}`], dob: input.acting?.dob && /^\d{4}-\d{2}-\d{2}$/.test(input.acting.dob) ? input.acting.dob : undefined });
  const ctx: Ctx = { ico: profile?.ico || "00000000", profile: profile || { ico: "00000000", name: input.name }, rpoDone: Promise.resolve(), rpvsDone: Promise.resolve(undefined), amlSubjects: subjects };
  const [sanctions, pep, media] = await Promise.all([
    checkSanctions(ctx),
    checkPep(ctx),
    // subjekt a najviac 4 osoby (štatutári, KUV) – predchádzajúce mená vynechané
    amlMedia(subjects.filter((x) => !x.roles.every((r) => /predchádzajúce/.test(r))), { max: 5 }).catch(() => undefined),
  ]);
  const s: AmlScreening = { id: rid(), orgId, at, input, profile, kuv, subjects, sanctions, pep, media, ownership };
  await kv().set(screenKey(s.id), s, 24 * 3600);
  return s;
}

type Match = { strength?: string; type?: string };
const matchesOf = (c: CheckResult) => ((c.data as any)?.matches || []) as Match[];

/** Súhrn zhôd po posúdení zamestnancom (pre hodnotenie rizika). */
export function summarize(sc: AmlScreening, resolutions: AmlRecord["resolutions"]): ScreeningSummary {
  const sm = matchesOf(sc.sanctions).map((m, i) => ({ ...m, key: `sanctions:${i}` })).filter((m) => m.type === "SANCTION" || m.type === "CRIMINAL");
  const pm = matchesOf(sc.pep).map((m, i) => ({ ...m, key: `pep:${i}` }));
  const possible = sm.filter((m) => m.strength !== "strong");
  const owners = sc.profile?.owners || [];
  const est = sc.profile?.established ? +new Date(sc.profile.established) : NaN;
  return {
    sanctionStrong: sm.filter((m) => m.strength === "strong").length,
    sanctionPossible: possible.length,
    sanctionCleared: possible.filter((m) => resolutions[m.key] === "cleared").length,
    sanctionConfirmed: possible.filter((m) => resolutions[m.key] === "confirmed").length,
    pepMatches: pm.length,
    pepConfirmed: pm.filter((m) => resolutions[m.key] === "confirmed").length,
    incomplete: sc.sanctions.status === "error" || sc.sanctions.status === "info" || /Nenačítané|neprebehla/.test(sc.sanctions.summary),
    complexOwnership: owners.some((o) => o.entity || (o.country && !/slovensk|^sk$|703/i.test(String(o.country)))) || Boolean(sc.ownership?.unresolved.some((u) => /zahraničn|nedohľadan/.test(u))),
    youngCompany: Number.isFinite(est) && Date.now() - est < 365 * 864e5,
    mediaHits: sc.media?.articles.length || 0,
    mediaCleared: (sc.media?.articles || []).filter((_, i) => resolutions[`media:${i}`] === "cleared").length,
    mediaConfirmed: (sc.media?.articles || []).filter((_, i) => resolutions[`media:${i}`] === "confirmed").length,
    highRiskOwners: highRiskOwnersOf(sc),
    clientType: sc.input.type,
  };
}

/** Krajiny zo zoznamu EÚ vysokorizikových, z ktorých sú spoločníci (priami aj nepriami) podľa registra. */
export function highRiskOwnersOf(sc: Pick<AmlScreening, "profile" | "ownership">): string[] {
  const countries = [...(sc.ownership?.direct || sc.profile?.owners || []).map((o: any) => o.country), ...(sc.ownership?.indirect || []).map((o) => o.country)];
  return [...new Set(countries.map((c) => highRiskCountry(c)).filter(Boolean) as string[])];
}

/** Obsah, z ktorého sa počíta odtlačok (bez samotného odtlačku). */
export const recordDigest = (r: Omit<AmlRecord, "hash">) => sha256(canonical(r));

export async function saveRecord(p: { orgId: string; orgName?: string; by: string; author: string; screenId: string; answers: AmlAnswers; resolutions?: AmlRecord["resolutions"]; partner?: { scanId?: string; seq?: number | string } | null; previousId?: string | null }): Promise<AmlRecord> {
  const sc = await kv().get<AmlScreening>(screenKey(p.screenId));
  if (!sc || sc.orgId !== p.orgId) throw Object.assign(new Error("Preverenie vypršalo (24 h) alebo patrí inej firme – spustite ho znova."), { status: 404 });
  const resolutions = Object.fromEntries(Object.entries(p.resolutions || {}).filter(([k, v]) => /^(sanctions|pep|media):\d+$/.test(k) && (v === "cleared" || v === "confirmed")));
  const answers: AmlAnswers = {
    purpose: String(p.answers?.purpose || "").slice(0, 1000),
    businessType: (["standard", "real_estate", "crypto", "cash_intensive", "trust_or_shell", "other_high"].includes(p.answers?.businessType) ? p.answers.businessType : "standard") as AmlAnswers["businessType"],
    value: Number.isFinite(Number(p.answers?.value)) && p.answers?.value !== undefined && String(p.answers.value) !== "" ? Number(p.answers.value) : undefined,
    cash: Boolean(p.answers?.cash),
    country: (["sk", "eu", "third", "high"].includes(p.answers?.country) ? p.answers.country : "sk") as AmlAnswers["country"],
    faceToFace: p.answers?.faceToFace !== false,
    pepDeclared: (["no", "pep", "family", "associate"].includes(p.answers?.pepDeclared) ? p.answers.pepDeclared : "no") as AmlAnswers["pepDeclared"],
    sourceOfFunds: String(p.answers?.sourceOfFunds || "").slice(0, 1000) || undefined,
    kuvVerified: Boolean(p.answers?.kuvVerified),
    kuvNote: String(p.answers?.kuvNote || "").slice(0, 1000) || undefined,
    ...sanitizeExtra(p.answers || ({} as any)),
  };
  const partner = await linkPartner(p.orgId, sc, p.partner);
  // aktualizácia: predchádzajúca verzia musí patriť tej istej firme a tomu istému klientovi
  let previousId: string | undefined;
  let version = 1;
  if (p.previousId) {
    const prev = await kv().get<AmlRecord>(recKey(p.orgId, String(p.previousId).slice(0, 40)));
    if (!prev) throw Object.assign(new Error("Predchádzajúci záznam sa nenašiel."), { status: 400 });
    const same = sc.input.type === prev.screening.input.type && (sc.profile?.ico ? sc.profile.ico === prev.screening.profile?.ico : (sc.input.name || "").toLowerCase() === (prev.screening.input.name || "").toLowerCase());
    if (!same) throw Object.assign(new Error("Aktualizácia musí byť k tomu istému klientovi ako predchádzajúci záznam."), { status: 400 });
    previousId = prev.id;
    version = (prev.version || 1) + 1;
  }
  const createdAt = new Date().toISOString();
  const summary = summarize(sc, resolutions);
  const required = requiredDocs({ clientType: sc.input.type, answers, summary, resolutions });
  answers.docs = await sanitizeDocs(p.orgId, p.answers?.docs, required);
  const docs = { required, missing: missingDocs(required, answers.docs).map((d) => d.label) };
  const risk = evaluateRisk(answers, summary, createdAt);
  const base: Omit<AmlRecord, "hash"> = { id: sc.id, orgId: p.orgId, orgName: p.orgName, createdAt, createdBy: p.by, author: p.author.slice(0, 120), screening: sc, answers, resolutions, summary, risk, appVersion: APP_VERSION, ...(partner ? { partner } : {}), docs, ...(previousId ? { previousId, version } : {}) };
  const rec: AmlRecord = { ...base, hash: recordDigest(base) };
  await kv().set(recKey(p.orgId, rec.id), rec);
  await ensurePublic(rec);
  await kv().lpush(listKey(p.orgId), { id: rec.id, at: createdAt, name: sc.profile?.name || sc.input.name || "", ico: sc.profile?.ico, type: sc.input.type, level: risk.level, nextReview: risk.nextReview, by: p.author || p.by, docsMissing: docs.missing.length, ...(previousId ? { previousId, version } : {}), ...(partner ? { partner: { scanId: partner.scanId, seq: partner.seq, score: partner.score, verdict: partner.verdict } } : {}) }, 5000);
  return rec;
}

const str = (v: unknown, n = 300) => (v === undefined || v === null ? undefined : String(v).slice(0, n).trim() || undefined);
/** Nové polia dotazníka (osoba konajúca za klienta, spôsob overenia, konanie vo vlastnom mene, pôvod prostriedkov, súhlas). */
function sanitizeExtra(a: Partial<AmlAnswers>): Partial<AmlAnswers> {
  const out: Partial<AmlAnswers> = {};
  if (a.relation === "business" || a.relation === "occasional") out.relation = a.relation;
  if (a.acting && (a.acting.role as string) in ACTING_LABEL)
    out.acting = {
      role: a.acting.role, name: str(a.acting.name, 160), dob: a.acting.dob && /^\d{4}-\d{2}-\d{2}$/.test(a.acting.dob) ? a.acting.dob : undefined, idDocument: str(a.acting.idDocument, 80), authority: str(a.acting.authority, 300),
      idValidUntil: a.acting.idValidUntil && /^\d{4}-\d{2}-\d{2}$/.test(a.acting.idValidUntil) ? a.acting.idValidUntil : undefined,
      birthNumber: a.acting.birthNumber ? parseBirthNumber(String(a.acting.birthNumber)).normalized : undefined,
      noBirthNumber: a.acting.noBirthNumber && !a.acting.birthNumber ? true : undefined,
    };
  if (a.entrepreneur?.on) out.entrepreneur = { on: true, ico: str(a.entrepreneur.ico, 12), address: str(a.entrepreneur.address, 200), realAddress: str(a.entrepreneur.realAddress, 200), register: str(a.entrepreneur.register, 160) };
  out.realAddress = str(a.realAddress, 200);
  if (a.idMethod && a.idMethod in ID_METHOD_LABEL) out.idMethod = a.idMethod;
  if (a.ownBehalf === "yes" || a.ownBehalf === "no") out.ownBehalf = a.ownBehalf;
  if (out.ownBehalf === "no") out.onBehalfOf = str(a.onBehalfOf, 300);
  if (a.fundsType && a.fundsType in FUNDS_LABEL) out.fundsType = a.fundsType;
  out.fundsEvidence = str(a.fundsEvidence, 500);
  if (a.fundsVerified) out.fundsVerified = true;
  if (a.approval && (a.approval.name || a.approval.date)) out.approval = { name: str(a.approval.name, 160), date: a.approval.date && /^\d{4}-\d{2}-\d{2}$/.test(a.approval.date) ? a.approval.date : undefined };
  // spôsob overenia určuje aj „fyzickú prítomnosť“ (KEP a eID sa za ňu považujú)
  if (out.idMethod) (out as AmlAnswers).faceToFace = ["physical", "kep", "eid"].includes(out.idMethod);
  return out;
}

export async function getRecord(orgId: string, id: string): Promise<(AmlRecord & { intact: boolean; ended?: RecordEnd | null; approvalSigned?: RecordApproval | null; extras?: (FileMeta & { docKey: string })[]; verifyCode?: string }) | null> {
  const r = await kv().get<AmlRecord>(recKey(orgId, id));
  if (!r) return null;
  const { hash, ...rest } = r;
  const [ended, approvalSigned, extras, pub] = await Promise.all([kv().get<RecordEnd>(endKey(orgId, id)).catch(() => null), kv().get<RecordApproval>(approvalKey(orgId, id)).catch(() => null), listExtra(orgId, id), ensurePublic(r).catch(() => null)]);
  return { ...r, intact: recordDigest(rest) === hash, ended, approvalSigned, extras, verifyCode: pub?.code };
}

/**
 * Verejné overenie záznamu AML (QR kód / adresa v tlačenom zázname): číslo záznamu + overovací kód (10 znakov) → kedy a ktorou
 * firmou bol záznam vyhotovený, verzia, odtlačok a či obsah sedí. Bez výsledkov preverenia, úrovne rizika a osobných údajov –
 * zverejnenie hodnotenia by mohlo klienta upozorniť (§ 18 zákona č. 297/2008 Z. z.). Index `aml:pub:{id}` mimo odtlačku záznamu;
 * starším záznamom sa vytvorí pri prvom otvorení.
 */
export interface AmlPublic {
  id: string;
  orgId: string;
  orgName?: string;
  code: string;
  hash: string;
  createdAt: string;
  version?: number;
  previousId?: string;
  clientType: "PO" | "FO";
  /** len právnická osoba: obchodné meno a IČO (fyzická osoba sa neuvádza) */
  client?: string;
  partner?: { scanId: string; seq: number | string };
}
export const AML_ID_RE = /^AML-\d{8}-[0-9A-F]{8}$/;
const pubKey = (id: string) => `aml:pub:${id}`;

export async function ensurePublic(r: AmlRecord): Promise<AmlPublic> {
  const old = await kv().get<AmlPublic>(pubKey(r.id)).catch(() => null);
  if (old && old.orgId === r.orgId && old.hash === r.hash) return old;
  const sc = r.screening;
  const pub: AmlPublic = {
    id: r.id,
    orgId: r.orgId,
    orgName: r.orgName,
    code: old?.code || newCode(),
    hash: r.hash,
    createdAt: r.createdAt,
    ...(r.version ? { version: r.version } : {}),
    ...(r.previousId ? { previousId: r.previousId } : {}),
    clientType: sc.input.type,
    ...(sc.input.type === "PO" && sc.profile?.name ? { client: `${sc.profile.name}${sc.profile.ico ? `, IČO ${sc.profile.ico}` : ""}` } : {}),
    ...(r.partner?.scanId ? { partner: { scanId: r.partner.scanId, seq: r.partner.seq } } : {}),
  };
  await kv().set(pubKey(r.id), pub);
  return pub;
}

/** Overenie z verejnej stránky: null = číslo alebo kód nesedí (nič sa neprezradí). */
export async function verifyAmlPublic(id: string, rawCode: string): Promise<(AmlPublic & { intact: boolean; ended?: string; approvedAt?: string }) | null> {
  const code = normalizeCode(rawCode);
  if (!AML_ID_RE.test(id) || !CODE_RE.test(code)) return null;
  const pub = await kv().get<AmlPublic>(pubKey(id)).catch(() => null);
  if (!pub || pub.code !== code) return null;
  const [r, end, appr] = await Promise.all([kv().get<AmlRecord>(recKey(pub.orgId, id)), kv().get<RecordEnd>(endKey(pub.orgId, id)).catch(() => null), kv().get<RecordApproval>(approvalKey(pub.orgId, id)).catch(() => null)]);
  if (!r) return null;
  const { hash, ...rest } = r;
  return { ...pub, intact: recordDigest(rest) === hash && hash === pub.hash, ended: end?.date, approvedAt: appr && appr.recordHash === hash ? appr.at : undefined };
}

/** Stav dokladov: len známe kľúče, platné stavy, krátka poznámka; nahraté súbory len overené (patria firme, sedí odtlačok). */
async function sanitizeDocs(orgId: string, input: unknown, required: RequiredDoc[]): Promise<AmlAnswers["docs"]> {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, any>;
  const out: NonNullable<AmlAnswers["docs"]> = {};
  for (const d of required) {
    const v = src[d.key];
    if (!v || !["on_file", "uploaded", "missing", "not_needed"].includes(v.status)) continue;
    const files: FileMeta[] = [];
    for (const f of (Array.isArray(v.files) ? v.files : []).slice(0, 10))
      if (await verifyFile(orgId, f)) files.push({ name: String(f.name).slice(0, 160), type: String(f.type), size: Number(f.size), sha256: f.sha256, pathname: f.pathname, uploadedAt: String(f.uploadedAt), by: String(f.by || "").slice(0, 120) });
    const status = v.status === "uploaded" && !files.length ? "missing" : files.length && v.status !== "not_needed" ? "uploaded" : v.status;
    out[d.key] = { status, note: v.note ? String(v.note).slice(0, 300) : undefined, ...(files.length ? { files } : {}) };
  }
  return out;
}

/** Čo je číslo `id` pre firmu: uložený záznam, rozpracované preverenie (24 h), alebo nič. */
export async function scopeKind(orgId: string, id: string): Promise<"record" | "screen" | null> {
  if (await kv().get(recKey(orgId, id))) return "record";
  const sc = await kv().get<AmlScreening>(screenKey(id));
  return sc && sc.orgId === orgId ? "screen" : null;
}

/** Po dodatočnej prílohe: koľko povinných dokladov ešte chýba (pre zoznam záznamov). */
export async function refreshDocsMissing(orgId: string, id: string): Promise<number> {
  const r = await kv().get<AmlRecord>(recKey(orgId, id));
  if (!r?.docs) return 0;
  const extra = new Set((await listExtra(orgId, id)).map((x) => x.docKey));
  const left = r.docs.required.filter((d) => r.docs!.missing.includes(d.label) && !extra.has(d.key)).length;
  await kv().hset(`aml:docsfix:${orgId}`, { [id]: String(left) });
  return left;
}

/** Ukončenie obchodného vzťahu (záznam sa nemení; od dátumu beží lehota uchovávania 5 rokov). */
export async function endRecord(orgId: string, id: string, p: { date: string; reason: string; by: string }): Promise<RecordEnd> {
  if (!(await kv().get<AmlRecord>(recKey(orgId, id)))) throw Object.assign(new Error("Záznam sa nenašiel."), { status: 404 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) throw Object.assign(new Error("Zadajte dátum skončenia vzťahu."), { status: 400 });
  const e: RecordEnd = { date: p.date, reason: String(p.reason || "").slice(0, 300), by: p.by.slice(0, 120), at: new Date().toISOString() };
  await kv().set(endKey(orgId, id), e);
  await kv().hset(`aml:ended:${orgId}`, { [id]: e.date });
  return e;
}

/** Súhlas štatutárneho orgánu potvrdený prihláseným používateľom (meno, e-mail, čas, odtlačok záznamu). */
export async function approveRecord(orgId: string, id: string, p: { name: string; email: string }): Promise<RecordApproval> {
  const r = await kv().get<AmlRecord>(recKey(orgId, id));
  if (!r) throw Object.assign(new Error("Záznam sa nenašiel."), { status: 404 });
  if (r.createdBy === p.email) throw Object.assign(new Error("Súhlas musí potvrdiť iná osoba ako tá, ktorá záznam vypracovala (štatutárny orgán)."), { status: 400 });
  const a: RecordApproval = { name: p.name.slice(0, 120), email: p.email, at: new Date().toISOString(), recordHash: r.hash };
  await kv().set(approvalKey(orgId, id), a);
  return a;
}

export async function listRecords(orgId: string, limit = 200) {
  const [rows, ended, docsfix] = await Promise.all([
    kv().lrange<{ id: string; at: string; name: string; ico?: string; type: string; level: string; nextReview?: string; by: string; docsMissing?: number; previousId?: string; version?: number; partner?: { scanId: string; seq: number; score: number; verdict: string } }>(listKey(orgId), 0, limit - 1),
    kv().hgetall(`aml:ended:${orgId}`).catch(() => ({}) as Record<string, string>),
    kv().hgetall(`aml:docsfix:${orgId}`).catch(() => ({}) as Record<string, string>),
  ]).then(([a, b, c]) => [a, b, c] as const);
  const fix = docsfix as Record<string, string>;
  // nahradené verzie (existuje novšia aktualizácia) a ukončené vzťahy – pre prehľad „Na aktualizáciu“
  const superseded = new Set(rows.map((r) => r.previousId).filter(Boolean) as string[]);
  return rows.map((r) => ({ ...r, docsMissing: fix[r.id] !== undefined ? Number(fix[r.id]) : r.docsMissing, ended: (ended as Record<string, string>)[r.id] || undefined, superseded: superseded.has(r.id) || undefined }));
}
