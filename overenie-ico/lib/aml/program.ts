import { randomBytes } from "node:crypto";
import { kv } from "../auth/kv";
import { addAck, hasAck, listAcks } from "../template-confirm";
import { PVC_CONFIRM_TEXT } from "./pvc-confirm";
import { SECTOR_KEYS, type SectorKey } from "./sectors";

/**
 * Program vlastnej činnosti (§ 20 zákona č. 297/2008 Z. z.), odborná príprava zamestnancov a interné hlásenia neobvyklých obchodných
 * operácií (NOO) – evidencia firmy v aplikácii. Text programu vychádza zo šablóny (dokument „Program vlastnej činnosti a odborná
 * príprava – šablóna“), aplikácia do nej doplní údaje firmy; posúdenie a použitie je na firme.
 *  - nastavenia programu: `aml:program:{org}` (určená osoba a zástupca, schválenie, verzia, činnosť, celkové riziko, ďalšia revízia),
 *  - školenia: `aml:trainings:{org}` (zoznam, najnovšie prvé), stav „ročné školenie chýba / je po termíne“,
 *  - interné hlásenia NOO: `aml:noo:{org}:{id}`, zoznam `aml:noos:{org}`; vidí ich len oznamovateľ a určená osoba / zástupca
 *    (dôvernosť, zákaz upozornenia § 18) – ani správca platformy, ak nie je určenou osobou.
 */
export interface ProgramPerson {
  name: string;
  email?: string;
  role?: string;
}
export interface ProgramSettings {
  orgName?: string;
  address?: string;
  ico?: string;
  activity?: string;
  scope?: string;
  designated?: ProgramPerson;
  deputy?: ProgramPerson;
  statutory?: string;
  approvedBy?: string;
  approvedAt?: string;
  effectiveFrom?: string;
  version?: string;
  riskLevel?: "low" | "medium" | "high";
  riskNote?: string;
  reviewDate?: string;
  trainer?: string;
  storage?: string;
  /** odvetvia (lib/aml/sectors.ts) – podľa nich program doplní typické NOO a rizikové faktory */
  sectors?: string[];
  /** vlastné príklady NOO a rizikové faktory firmy (každý na riadok) */
  customNoo?: string;
  customRisks?: string;
  /** posledná kontrola plnenia programu (§ 20 ods. 2 písm. k) */
  lastControl?: string;
  /** registrácia v systéme FSJ (goAML) podľa § 21 ods. 2 */
  goamlRegistered?: string;
  updatedAt?: string;
  updatedBy?: string;
}
export interface Training {
  id: string;
  date: string;
  /** `exam` = len preskúšanie bez školenia – nenahrádza ročnú odbornú prípravu */
  kind: "entry" | "annual" | "extra" | "exam";
  /** kto prípravu alebo preskúšanie zabezpečil (staršie záznamy bez údaja) */
  provider?: "internal" | "obozretne" | "external";
  /** spôsob preskúšania zamestnancov a kto preskúšal */
  exam?: "written" | "oral" | "practical";
  examiner?: string;
  lecturer: string;
  topics: string;
  /** miesto konania (sídlo, online …) – súčasť písomného záznamu o odbornej príprave */
  place?: string;
  durationMin?: number;
  participants: { name: string; role?: string; result?: string }[];
  createdAt: string;
  createdBy: string;
}
export const TRAINING_KIND: Record<Training["kind"], string> = { entry: "vstupná (pred zaradením na prácu)", annual: "ročná", extra: "mimoriadna (zmena zákona / programu)", exam: "len preskúšanie (bez školenia)" };
export const TRAINING_PROVIDER: Record<NonNullable<Training["provider"]>, string> = { internal: "interne – naša firma", obozretne: "Obozretne", external: "iný školiteľ" };
export const TRAINING_EXAM: Record<NonNullable<Training["exam"]>, string> = { written: "písomný test", oral: "ústne preskúšanie", practical: "praktická úloha" };
export const NOO_FORMS = [
  "obchod zjavne vybočuje z bežného rámca alebo povahy obchodu klienta",
  "obchod nemá zjavný ekonomický alebo zákonný účel",
  "klient odmieta poskytnúť údaje alebo poskytuje nepravdivé údaje",
  "klient alebo KUV je osobou pod medzinárodnými sankciami alebo s ňou prepojený",
  "obchod s osobou z vysokorizikovej tretej krajiny bez zjavného dôvodu",
  "hotovosť vo vysokej sume, delenie platieb, platba od tretej osoby",
  "zmena vlastníka, štatutára alebo sídla tesne pred obchodom bez zjavného dôvodu",
  "neprimerane výhodné alebo nezvyčajné podmienky, tlak na rýchlosť",
  "negatívne informácie v médiách (trestná činnosť, podvody, korupcia)",
  "iné (popis)",
] as const;
export interface NooReport {
  id: string;
  createdAt: string;
  reporter: { email: string; name: string };
  client: string;
  clientId?: string;
  deal: string;
  forms: number[];
  suspicion: string;
  executed: "yes" | "no" | "ongoing";
  attachments?: string;
  recordId?: string;
  decision?: { by: string; at: string; verdict: "report" | "no_report"; reason: string; delayed?: string; fsjSentAt?: string; fsjRef?: string; nextSteps?: string };
}

const s = (v: unknown, n = 300) => (v === undefined || v === null ? undefined : String(v).replace(/\s+/g, " ").trim().slice(0, n) || undefined);
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const email = (v: unknown) => {
  const e = s(v, 160)?.toLowerCase();
  return e && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) ? e : undefined;
};
const person = (v: any): ProgramPerson | undefined => (s(v?.name, 120) ? { name: s(v.name, 120)!, email: email(v.email), role: s(v.role, 120) } : undefined);
/** viacriadkový text: zachová riadky, oreže prázdne, najviac 30 riadkov po 300 znakov */
const lines = (v: unknown) => {
  const t = String(v ?? "").split(/\r?\n/).map((x) => x.replace(/\s+/g, " ").trim().slice(0, 300)).filter(Boolean).slice(0, 30).join("\n");
  return t || undefined;
};
const err = (m: string, status = 400) => Object.assign(new Error(m), { status });

const progKey = (org: string) => `aml:program:${org}`;
const trKey = (org: string) => `aml:trainings:${org}`;
const nooKey = (org: string, id: string) => `aml:noo:${org}:${id}`;
const noosKey = (org: string) => `aml:noos:${org}`;

export async function getProgram(orgId: string): Promise<ProgramSettings> {
  return (await kv().get<ProgramSettings>(progKey(orgId)).catch(() => null)) || {};
}

export async function saveProgram(orgId: string, b: any, by: string): Promise<ProgramSettings> {
  const p: ProgramSettings = {
    orgName: s(b?.orgName, 160),
    address: s(b?.address, 200),
    ico: s(b?.ico, 12),
    activity: s(b?.activity, 600),
    scope: s(b?.scope, 400),
    designated: person(b?.designated),
    deputy: person(b?.deputy),
    statutory: s(b?.statutory, 400),
    approvedBy: s(b?.approvedBy, 160),
    approvedAt: date(b?.approvedAt),
    effectiveFrom: date(b?.effectiveFrom),
    version: s(b?.version, 20),
    riskLevel: ["low", "medium", "high"].includes(b?.riskLevel) ? b.riskLevel : undefined,
    riskNote: s(b?.riskNote, 1000),
    reviewDate: date(b?.reviewDate),
    trainer: s(b?.trainer, 160),
    storage: s(b?.storage, 300),
    sectors: Array.isArray(b?.sectors) ? (b.sectors as unknown[]).map(String).filter((x) => SECTOR_KEYS.includes(x as SectorKey)).slice(0, 9) : undefined,
    customNoo: lines(b?.customNoo),
    customRisks: lines(b?.customRisks),
    lastControl: date(b?.lastControl),
    goamlRegistered: date(b?.goamlRegistered),
    updatedAt: new Date().toISOString(),
    updatedBy: by.slice(0, 120),
  };
  if (p.designated && !p.designated.email) throw err("Určenej osobe zadajte e-mail, ktorým sa prihlasuje do aplikácie (uvidí interné hlásenia).");
  await kv().set(progKey(orgId), p);
  return p;
}

/**
 * Potvrdenie pred vytlačením programu: používateľ berie na vedomie, že ide o vzor a používa ho na vlastné riziko. Raz na používateľa a znenie
 * šablóny (`PVC_TEMPLATE` – pri zmene textu šablóny ho zvýšte, potvrdenie sa vyžiada znova). Uložené: kto, kedy, znenie a verzia programu firmy.
 */
export const PVC_TEMPLATE = "2027-01";
const ackKey = (org: string) => `aml:pvcack:${org}`;
export const listConfirmations = (orgId: string) => listAcks(ackKey(orgId));
export const hasConfirmed = (orgId: string, mail: string) => hasAck(ackKey(orgId), mail, PVC_TEMPLATE);
export async function confirmPrint(orgId: string, b: any, me: { email: string; name?: string }) {
  if (b?.agree !== true) throw err("Pred vytlačením potvrďte, že program používate na vlastné riziko.");
  const p = await getProgram(orgId);
  return addAck(ackKey(orgId), me, { template: PVC_TEMPLATE, text: PVC_CONFIRM_TEXT, version: p.version, updatedAt: p.updatedAt });
}

export async function listTrainings(orgId: string): Promise<Training[]> {
  return ((await kv().lrange<Training>(trKey(orgId), 0, 499).catch(() => [])) || []).sort((a, b) => b.date.localeCompare(a.date));
}

export async function addTraining(orgId: string, b: any, by: string): Promise<Training> {
  const t: Training = {
    id: `SK-${randomBytes(4).toString("hex").toUpperCase()}`,
    date: date(b?.date) || "",
    kind: ["entry", "annual", "extra", "exam"].includes(b?.kind) ? b.kind : "annual",
    provider: b?.provider in TRAINING_PROVIDER ? b.provider : undefined,
    exam: b?.exam in TRAINING_EXAM ? b.exam : undefined,
    examiner: b?.exam in TRAINING_EXAM ? s(b?.examiner, 160) : undefined,
    lecturer: s(b?.lecturer, 160) || "",
    topics: s(b?.topics, 1000) || "",
    place: s(b?.place, 160),
    durationMin: Number.isFinite(Number(b?.durationMin)) && Number(b.durationMin) > 0 ? Math.min(600, Math.round(Number(b.durationMin))) : undefined,
    participants: (Array.isArray(b?.participants) ? b.participants : [])
      .slice(0, 200)
      .map((x: any) => ({ name: s(x?.name, 120) || "", role: s(x?.role, 120), result: s(x?.result, 60) }))
      .filter((x: { name: string }) => x.name),
    createdAt: new Date().toISOString(),
    createdBy: by.slice(0, 120),
  };
  if (!t.date) throw err("Zadajte dátum školenia.");
  if (t.kind === "exam" && !t.exam) throw err("Vyberte spôsob preskúšania.");
  // pri samotnom preskúšaní stačí ten, kto preskúšal
  if (t.kind === "exam" && !t.lecturer) t.lecturer = t.examiner || "";
  if (!t.lecturer) throw err(t.kind === "exam" ? "Zadajte, kto zamestnancov preskúšal." : "Zadajte lektora.");
  if (!t.participants.length) throw err("Zadajte aspoň jedného účastníka.");
  await kv().lpush(trKey(orgId), t, 500);
  return t;
}

/** Ročné školenie: posledné školenie (ročné, vstupné alebo mimoriadne) staršie ako 12 mesiacov alebo žiadne = treba naplánovať. */
export function trainingStatus(list: Training[], now = new Date()): { last?: string; due: boolean; dueDate?: string } {
  const last = list.filter((t) => t.kind !== "exam").map((t) => t.date).sort().pop();
  if (!last) return { due: true };
  const d = new Date(last);
  d.setFullYear(d.getFullYear() + 1);
  const dueDate = d.toISOString().slice(0, 10);
  return { last, due: dueDate <= now.toISOString().slice(0, 10), dueDate };
}

const isDesignated = (p: ProgramSettings, mail: string) => Boolean(mail && (p.designated?.email === mail.toLowerCase() || p.deputy?.email === mail.toLowerCase()));

export async function createNoo(orgId: string, b: any, me: { email: string; name?: string }): Promise<NooReport> {
  const r: NooReport = {
    id: `NOO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${randomBytes(3).toString("hex").toUpperCase()}`,
    createdAt: new Date().toISOString(),
    reporter: { email: me.email.toLowerCase(), name: (me.name || me.email).slice(0, 120) },
    client: s(b?.client, 200) || "",
    clientId: s(b?.clientId, 60),
    deal: s(b?.deal, 1000) || "",
    forms: (Array.isArray(b?.forms) ? b.forms : []).map(Number).filter((n: number) => Number.isInteger(n) && n >= 0 && n < NOO_FORMS.length).slice(0, NOO_FORMS.length),
    suspicion: s(b?.suspicion, 3000) || "",
    executed: ["yes", "no", "ongoing"].includes(b?.executed) ? b.executed : "ongoing",
    attachments: s(b?.attachments, 600),
    recordId: s(b?.recordId, 40),
  };
  if (!r.client) throw err("Zadajte klienta.");
  if (!r.deal) throw err("Opíšte obchod.");
  if (!r.suspicion && !r.forms.length) throw err("Uveďte, čo vzbudilo podozrenie.");
  await kv().set(nooKey(orgId, r.id), r);
  await kv().lpush(noosKey(orgId), r.id, 2000);
  return r;
}

/** Hlásenia, ktoré smie vidieť prihlásený: určená osoba / zástupca všetky, ostatní len vlastné. */
export async function listNoo(orgId: string, mail: string): Promise<{ items: NooReport[]; designated: boolean; total: number }> {
  const p = await getProgram(orgId);
  const ids = ((await kv().lrange<string>(noosKey(orgId), 0, 1999).catch(() => [])) || []) as string[];
  const des = isDesignated(p, mail);
  const items: NooReport[] = [];
  for (const id of ids) {
    const r = await kv().get<NooReport>(nooKey(orgId, id)).catch(() => null);
    if (r && (des || r.reporter.email === mail.toLowerCase())) items.push(r);
  }
  return { items, designated: des, total: ids.length };
}

export async function getNoo(orgId: string, id: string, mail: string): Promise<{ report: NooReport; designated: boolean; program: ProgramSettings } | null> {
  const r = await kv().get<NooReport>(nooKey(orgId, String(id).slice(0, 40))).catch(() => null);
  if (!r) return null;
  const p = await getProgram(orgId);
  const des = isDesignated(p, mail);
  if (!des && r.reporter.email !== mail.toLowerCase()) return null;
  return { report: r, designated: des, program: p };
}

export async function decideNoo(orgId: string, id: string, b: any, me: { email: string; name?: string }): Promise<NooReport> {
  const p = await getProgram(orgId);
  if (!isDesignated(p, me.email)) throw err("Rozhodnúť o hlásení môže len určená osoba alebo jej zástupca (nastavenie programu).", 403);
  const r = await kv().get<NooReport>(nooKey(orgId, String(id).slice(0, 40)));
  if (!r) throw err("Hlásenie sa nenašlo.", 404);
  const verdict = b?.verdict === "report" ? "report" : b?.verdict === "no_report" ? "no_report" : null;
  if (!verdict) throw err("Vyberte rozhodnutie.");
  const reason = s(b?.reason, 2000);
  if (!reason) throw err("Uveďte odôvodnenie rozhodnutia.");
  r.decision = { by: (me.name || me.email).slice(0, 120), at: new Date().toISOString(), verdict, reason, delayed: s(b?.delayed, 200), fsjSentAt: date(b?.fsjSentAt), fsjRef: s(b?.fsjRef, 80), nextSteps: s(b?.nextSteps, 600) };
  await kv().set(nooKey(orgId, r.id), r);
  return r;
}
