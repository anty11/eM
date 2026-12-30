import { kv } from "./auth/kv";
import { audit } from "./audit";
import { listOrgs, orgKey } from "./orgs";
import type { CheckResult, CompanyProfile } from "./types";

/**
 * Strážca – opakovaná kontrola sledovaných partnerov firmy. Zoznamy dlžníkov a sankčné zoznamy kontrolujeme denne, obchodný
 * register (štatutári, spoločníci, sídlo, zánik, právne skutočnosti), DPH a konkurzy raz za 30 dní. Pri zmene vznikne udalosť
 * („Zmeny u partnerov“ v aplikácii). Zdroj, ktorý práve neodpovedá, sa nepočíta ako zmena – ponechá sa posledná známa hodnota.
 * Kľúče: `org:{id}:watch` (hash IČO → partner), `org:{id}:watch:events` (posledných 500 zmien).
 */
export const WATCH_MAX = 200;
export const DAILY = ["fs-debtors", "socpoist", "sanctions"] as const;
export const MONTHLY = ["rpo", "fs-vat", "insolvency"] as const;
const MONTH_MS = 30 * 864e5;
const DAY_MS = 20 * 3600e3; // denný beh s rezervou

export interface WatchSnap {
  name?: string;
  address?: string;
  terminated?: string;
  statutory?: string[];
  owners?: string[];
  facts?: string[];
  /** stav zdroja: ok | warning | critical | … a krátky popis */
  status: Record<string, { s: string; t: string }>;
}
export interface Watched {
  ico: string;
  name: string;
  addedBy: string;
  addedAt: string;
  lastDaily?: string;
  lastMonthly?: string;
  lastChange?: string;
  snap?: WatchSnap;
  profile?: Partial<CompanyProfile>;
}
export interface WatchChange {
  field: string;
  label: string;
  before: string;
  after: string;
  severity: "info" | "warning" | "critical";
}
export interface WatchEvent {
  at: string;
  ico: string;
  name: string;
  changes: WatchChange[];
}

const key = (org: string) => orgKey(org, "watch");
const evKey = (org: string) => orgKey(org, "watch:events");
const SRC_LABEL: Record<string, string> = {
  "fs-debtors": "Zoznam daňových dlžníkov",
  socpoist: "Dlžníci Sociálnej poisťovne",
  sanctions: "Sankčné zoznamy",
  "fs-vat": "Registrácia pre DPH",
  insolvency: "Konkurz a reštrukturalizácia",
  rpo: "Register právnických osôb",
};
const BAD = new Set(["warning", "critical"]);

export type Runner = (ico: string, id: string, profile: Partial<CompanyProfile>) => Promise<{ check: CheckResult; profile: CompanyProfile } | null>;
let runnerOverride: Runner | null = null;
/** Pre testy: vlastný spúšťač zdrojov (inak `runOne` z lib/scan). */
export function setWatchRunner(r: Runner | null) {
  runnerOverride = r;
}
async function runner(): Promise<Runner> {
  if (runnerOverride) return runnerOverride;
  return (await import("./scan")).runOne;
}

async function all(orgId: string): Promise<Watched[]> {
  const h = await kv().hgetall(key(orgId)).catch(() => ({}) as Record<string, string>);
  return Object.values(h || {})
    .map((v) => {
      try {
        return typeof v === "string" ? (JSON.parse(v) as Watched) : (v as unknown as Watched);
      } catch {
        return null;
      }
    })
    .filter(Boolean) as Watched[];
}
const save = (orgId: string, w: Watched) => kv().hset(key(orgId), { [w.ico]: JSON.stringify(w) });

export async function listWatched(orgId: string) {
  return (await all(orgId)).sort((a, b) => (b.lastChange || "").localeCompare(a.lastChange || "") || a.name.localeCompare(b.name, "sk"));
}
export async function isWatched(orgId: string, ico: string) {
  return Boolean(await kv().hget(key(orgId), ico.padStart(8, "0")));
}

export async function addWatch(orgId: string, icoIn: string, by: string, name?: string): Promise<Watched> {
  const raw = String(icoIn || "").replace(/\D/g, "");
  const ico = raw.padStart(8, "0");
  if (raw.length < 6 || raw.length > 8) throw Object.assign(new Error("Zadajte platné IČO."), { status: 400 });
  const cur = await kv().hget(key(orgId), ico);
  if (cur) return typeof cur === "string" ? JSON.parse(cur) : (cur as unknown as Watched);
  if ((await all(orgId)).length >= WATCH_MAX) throw Object.assign(new Error(`Strážca sleduje najviac ${WATCH_MAX} partnerov – niektorých odoberte.`), { status: 409 });
  const w: Watched = { ico, name: (name || "").slice(0, 200) || `IČO ${ico}`, addedBy: by.slice(0, 120), addedAt: new Date().toISOString() };
  await save(orgId, w);
  return w;
}

export async function removeWatch(orgId: string, ico: string) {
  await kv().hdel(key(orgId), String(ico).replace(/\D/g, "").padStart(8, "0"));
}

export async function listEvents(orgId: string, limit = 100) {
  return kv().lrange<WatchEvent>(evKey(orgId), 0, limit - 1).catch(() => [] as WatchEvent[]);
}

const names = (xs?: { name: string }[]) => [...new Set((xs || []).map((x) => x.name.replace(/\s+/g, " ").trim()).filter(Boolean))].sort();

/** Snímka z výsledkov zdrojov; zdroj s chybou sa vynechá (ostane predchádzajúca hodnota). */
export function snapFrom(prev: WatchSnap | undefined, results: { id: string; check: CheckResult; profile?: Partial<CompanyProfile> }[]): WatchSnap {
  const s: WatchSnap = { ...(prev || { status: {} }), status: { ...(prev?.status || {}) } };
  for (const r of results) {
    if (r.check.status === "error" || r.check.status === "manual" || r.check.status === "info" && /nedostupn|neodpoved|chyb/i.test(r.check.summary)) continue;
    s.status[r.id] = { s: r.check.status, t: r.check.summary.slice(0, 200) };
    if (r.id === "rpo" && r.profile?.name) {
      const p = r.profile;
      s.name = p.name;
      s.address = p.address;
      s.terminated = p.terminated;
      s.statutory = names(p.statutory);
      s.owners = names(p.owners);
      s.facts = (r.check.findings || []).filter((f) => f.severity === "critical" || f.severity === "warning").map((f) => f.text.slice(0, 160)).sort();
    }
  }
  return s;
}

/** Rozdiel dvoch snímok – čo sa u partnera zmenilo. */
export function diffSnap(a: WatchSnap | undefined, b: WatchSnap): WatchChange[] {
  if (!a) return [];
  const out: WatchChange[] = [];
  const list = (x?: string[]) => (x && x.length ? x.join("; ") : "–");
  const val = (field: string, label: string, x: string | undefined, y: string | undefined, severity: WatchChange["severity"] = "info") => {
    if (y !== undefined && (x || "") !== (y || "")) out.push({ field, label, before: x || "–", after: y || "–", severity });
  };
  val("name", "Obchodné meno", a.name, b.name);
  val("address", "Sídlo", a.address, b.address);
  if (b.terminated && !a.terminated) out.push({ field: "terminated", label: "Zánik spoločnosti", before: "–", after: b.terminated, severity: "critical" });
  for (const [f, label] of [["statutory", "Štatutári"], ["owners", "Spoločníci"]] as const) {
    if (b[f] && a[f] && list(a[f]) !== list(b[f])) out.push({ field: f, label, before: list(a[f]), after: list(b[f]), severity: "warning" });
  }
  const newFacts = (b.facts || []).filter((x) => !(a.facts || []).includes(x));
  if (a.facts && newFacts.length) out.push({ field: "facts", label: "Nové právne skutočnosti", before: "–", after: newFacts.join("; "), severity: "critical" });
  for (const [id, nb] of Object.entries(b.status)) {
    const na = a.status[id];
    if (!na || na.s === nb.s) continue;
    const worse = BAD.has(nb.s) && !BAD.has(na.s);
    out.push({ field: id, label: SRC_LABEL[id] || id, before: na.t, after: nb.t, severity: worse ? (nb.s === "critical" ? "critical" : "warning") : "info" });
  }
  return out;
}

/** Skontroluje jedného partnera (denné zdroje, prípadne aj mesačné). Vráti zmeny. */
export async function checkWatched(orgId: string, w: Watched, now = Date.now(), force = false): Promise<WatchChange[]> {
  const run = await runner();
  const monthly = force || !w.lastMonthly || now - +new Date(w.lastMonthly) >= MONTH_MS;
  const ids: string[] = [...(monthly ? MONTHLY : []), ...DAILY];
  const results: { id: string; check: CheckResult; profile?: Partial<CompanyProfile> }[] = [];
  let profile: Partial<CompanyProfile> = w.profile || {};
  for (const id of ids) {
    const r = await run(w.ico, id, profile).catch(() => null);
    if (!r) continue;
    if (id === "rpo" && r.profile?.name) profile = { ico: r.profile.ico, name: r.profile.name, address: r.profile.address, statutory: r.profile.statutory, owners: r.profile.owners, dic: (r.profile as any).dic, icDph: (r.profile as any).icDph } as Partial<CompanyProfile>;
    results.push({ id, check: r.check, profile: id === "rpo" ? r.profile : undefined });
  }
  const snap = snapFrom(w.snap, results);
  const changes = diffSnap(w.snap, snap);
  const at = new Date(now).toISOString();
  const next: Watched = { ...w, snap, profile, name: snap.name || w.name, lastDaily: at, ...(monthly ? { lastMonthly: at } : {}), ...(changes.length ? { lastChange: at } : {}) };
  await save(orgId, next);
  if (changes.length) {
    await kv().lpush(evKey(orgId), { at, ico: w.ico, name: next.name, changes } as WatchEvent, 500);
    await audit({ type: "watch", by: "system", orgId, ico: w.ico, company: next.name, detail: `Strážca: ${changes.map((c) => c.label).join(", ")}` });
  }
  return changes;
}

const repKey = (org: string) => orgKey(org, "watch:report");
/** Mesačný prehľad Strážcu chodí raz za 30 dní – aj keď sa u sledovaných partnerov nič nezmenilo. */
export const REPORT_EVERY_MS = 30 * 864e5;
export interface WatchMonthly {
  from: string;
  to: string;
  /** sledovaní partneri a zdroje, v ktorých majú teraz rizikový záznam */
  partners: { ico: string; name: string; addedBy: string; issues: string[] }[];
  /** zmeny za obdobie (najnovšie prvé) */
  events: WatchEvent[];
}

/** Podklad mesačného prehľadu, ak je čas ho poslať (prvý 30 dní po pridaní prvého partnera, potom každých 30 dní). */
export async function monthlyReport(orgId: string, now = Date.now()): Promise<WatchMonthly | null> {
  const list = await all(orgId);
  if (!list.length) return null;
  const last = await kv().get<string>(repKey(orgId)).catch(() => null);
  const fromTs = +new Date(last || list.map((w) => w.addedAt).sort()[0]);
  if (!Number.isFinite(fromTs) || now - fromTs < REPORT_EVERY_MS) return null;
  const from = new Date(fromTs).toISOString();
  const to = new Date(now).toISOString();
  const events = (await listEvents(orgId, 500)).filter((e) => e.at >= from && e.at <= to);
  const partners = list
    .map((w) => ({ ico: w.ico, name: w.name, addedBy: w.addedBy, issues: Object.entries(w.snap?.status || {}).filter(([, v]) => BAD.has(v.s)).map(([id]) => SRC_LABEL[id] || id) }))
    .sort((a, b) => b.issues.length - a.issues.length || a.name.localeCompare(b.name, "sk"));
  return { from, to, partners, events };
}
export async function markReported(orgId: string, now = Date.now()) {
  await kv().set(repKey(orgId), new Date(now).toISOString());
}

/** Denný beh pre všetky firmy: partneri, ktorí dnes ešte neboli skontrolovaní (najviac `limit` za beh, ~4 min). */
export async function runWatch(now = Date.now(), opts: { limit?: number; deadlineMs?: number } = {}) {
  const limit = opts.limit ?? 150;
  const deadline = Date.now() + (opts.deadlineMs ?? 240_000);
  const out = { checked: 0, changed: 0, left: 0, mailed: 0, reports: 0 };
  for (const org of await listOrgs()) {
    if (org.disabled) continue;
    const digest: import("./notify").WatchDigestItem[] = [];
    for (const w of await all(org.id)) {
      if (w.lastDaily && now - +new Date(w.lastDaily) < DAY_MS) continue;
      if (out.checked >= limit || Date.now() > deadline) {
        out.left++;
        continue;
      }
      const ch = await checkWatched(org.id, w, now).catch(() => []);
      out.checked++;
      if (ch.length) {
        out.changed++;
        digest.push({ ico: w.ico, name: w.name, addedBy: w.addedBy, labels: ch.map((c) => c.label) });
      }
    }
    if (digest.length) out.mailed += await (await import("./notify")).mailWatchDigest(org.id, digest).catch(() => 0);
    // mesačný prehľad aj bez zmien („sledovanie beží, nič sa nezmenilo“); obdobie sa posunie len po odoslaní
    const rep = org.notify?.watchMonthly === false ? null : await monthlyReport(org.id, now).catch(() => null);
    if (rep && (await (await import("./notify")).mailWatchMonthly(org.id, rep).catch(() => 0)) > 0) {
      out.reports++;
      await markReported(org.id, now);
    }
  }
  return out;
}
