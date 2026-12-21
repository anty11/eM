import { randomBytes } from "node:crypto";
import { kv } from "../auth/kv";
import { canonical, sha256 } from "../seal";
import { APP_VERSION, runOne } from "../scan";
import { checkRpvs } from "../sources/rpvs";
import { amlSubjects, checkPep, checkSanctions, type AmlSubject } from "../sources/aml";
import { evaluateRisk, type AmlAnswers, type RiskResult, type ScreeningSummary } from "./risk";
import type { CheckResult, CompanyProfile, Ctx } from "../types";

/**
 * Samostatné AML preverenie klienta (právnická alebo fyzická osoba) a záznam o vykonaní starostlivosti (§ 10, § 19 zákona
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
  /** posúdenie možných zhôd: kľúč „sanctions:0“ / „pep:1“ → menovec / potvrdené */
  resolutions: Record<string, "cleared" | "confirmed">;
  summary: ScreeningSummary;
  risk: RiskResult;
  appVersion: string;
  hash: string;
}

const rid = () => `AML-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
const screenKey = (id: string) => `aml:screen:${id}`;
const recKey = (org: string, id: string) => `aml:rec:${org}:${id}`;
const listKey = (org: string) => `aml:recs:${org}`;

export async function screenClient(orgId: string, input: AmlClientInput): Promise<AmlScreening> {
  const at = new Date().toISOString();
  let profile: CompanyProfile | undefined;
  let kuv: string[] = [];
  let subjects: AmlSubject[];
  if (input.type === "PO") {
    const ico = String(input.ico || "").replace(/\D/g, "").padStart(8, "0");
    if (!/^\d{8}$/.test(ico)) throw Object.assign(new Error("Zadajte IČO právnickej osoby."), { status: 400 });
    const id = await runOne(ico, "rpo", {});
    profile = id?.profile;
    if (id?.check.status === "error" && !profile?.name) throw Object.assign(new Error(`Register právnických osôb neodpovedal – skúste znova. (${id.check.summary.slice(0, 120)})`), { status: 502 });
    if (!profile?.name || profile.notFound) throw Object.assign(new Error("Subjekt sa v Registri právnických osôb nenašiel."), { status: 404 });
    const rv = await checkRpvs({ ico, profile } as Ctx).catch(() => undefined);
    kuv = ((rv?.data as any)?.kuv || []) as string[];
    subjects = amlSubjects(profile, kuv);
  } else {
    const name = String(input.name || "").replace(/\s+/g, " ").trim();
    if (name.split(" ").length < 2) throw Object.assign(new Error("Zadajte meno a priezvisko fyzickej osoby."), { status: 400 });
    subjects = [{ name, kind: "P", roles: ["klient"], dob: input.dob && /^\d{4}-\d{2}-\d{2}$/.test(input.dob) ? input.dob : undefined }];
  }
  const ctx: Ctx = { ico: profile?.ico || "00000000", profile: profile || { ico: "00000000", name: input.name }, rpoDone: Promise.resolve(), rpvsDone: Promise.resolve(undefined), amlSubjects: subjects };
  const [sanctions, pep] = await Promise.all([checkSanctions(ctx), checkPep(ctx)]);
  const s: AmlScreening = { id: rid(), orgId, at, input, profile, kuv, subjects, sanctions, pep };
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
    complexOwnership: owners.some((o) => o.entity || (o.country && !/slovensk|^sk$|703/i.test(String(o.country)))),
    youngCompany: Number.isFinite(est) && Date.now() - est < 365 * 864e5,
  };
}

/** Obsah, z ktorého sa počíta odtlačok (bez samotného odtlačku). */
export const recordDigest = (r: Omit<AmlRecord, "hash">) => sha256(canonical(r));

export async function saveRecord(p: { orgId: string; orgName?: string; by: string; author: string; screenId: string; answers: AmlAnswers; resolutions?: AmlRecord["resolutions"] }): Promise<AmlRecord> {
  const sc = await kv().get<AmlScreening>(screenKey(p.screenId));
  if (!sc || sc.orgId !== p.orgId) throw Object.assign(new Error("Preverenie vypršalo (24 h) alebo patrí inej firme – spustite ho znova."), { status: 404 });
  const resolutions = Object.fromEntries(Object.entries(p.resolutions || {}).filter(([k, v]) => /^(sanctions|pep):\d+$/.test(k) && (v === "cleared" || v === "confirmed")));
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
  };
  const createdAt = new Date().toISOString();
  const summary = summarize(sc, resolutions);
  const risk = evaluateRisk(answers, summary, createdAt);
  const base: Omit<AmlRecord, "hash"> = { id: sc.id, orgId: p.orgId, orgName: p.orgName, createdAt, createdBy: p.by, author: p.author.slice(0, 120), screening: sc, answers, resolutions, summary, risk, appVersion: APP_VERSION };
  const rec: AmlRecord = { ...base, hash: recordDigest(base) };
  await kv().set(recKey(p.orgId, rec.id), rec);
  await kv().lpush(listKey(p.orgId), { id: rec.id, at: createdAt, name: sc.profile?.name || sc.input.name || "", ico: sc.profile?.ico, type: sc.input.type, level: risk.level, nextReview: risk.nextReview, by: p.author || p.by }, 5000);
  return rec;
}

export async function getRecord(orgId: string, id: string): Promise<(AmlRecord & { intact: boolean }) | null> {
  const r = await kv().get<AmlRecord>(recKey(orgId, id));
  if (!r) return null;
  const { hash, ...rest } = r;
  return { ...r, intact: recordDigest(rest) === hash };
}

export async function listRecords(orgId: string, limit = 200) {
  return kv().lrange<{ id: string; at: string; name: string; ico?: string; type: string; level: string; nextReview?: string; by: string }>(listKey(orgId), 0, limit - 1);
}
