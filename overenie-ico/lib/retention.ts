import { kv } from "./auth/kv";
import { audit, type AuditEvent } from "./audit";
import { deleteStoredFile, listExtra } from "./aml/files";
import type { AmlRecord } from "./aml/record";
import { listOrgs, orgKey } from "./orgs";

/**
 * Lehoty uchovávania a automatické mazanie (Zásady ochrany osobných údajov, § 19 zákona č. 297/2008 Z. z.):
 * - AML záznam (všetky verzie jedného klienta) – 5 rokov od skončenia obchodného vzťahu; kým vzťah trvá, nemaže sa,
 * - zapečatený protokol preverenia partnera – 5 rokov od zapečatenia,
 * - nepoužitý dotazník klienta – 1 rok od vytvorenia,
 * - protokol činností (audit) – 5 rokov.
 * 30 dní vopred sa položka ukáže v aplikácii ako „pripravená na vymazanie“; firma ju môže ponechať s dôvodom (napr. žiadosť
 * Finančnej spravodajskej jednotky podľa § 19 ods. 3, prebiehajúce konanie) – podržanie platí, kým ho niekto nezruší.
 * Spúšťa denný cron `/api/cron/retention`.
 */
export const RETENTION = { amlYearsAfterEnd: 5, protocolYears: 5, auditYears: 5, intakeUnusedDays: 365, noticeDays: 30 };

export type RetKind = "aml" | "protocol";
export interface RetItem {
  kind: RetKind;
  /** AML: id najnovšej verzie; protokol: scanId */
  id: string;
  label: string;
  /** dátum, od ktorého lehota beží (skončenie vzťahu / zapečatenie) */
  from: string;
  deleteOn: string;
  versions?: string[];
  hold?: Hold;
}
export interface Hold {
  reason: string;
  by: string;
  at: string;
}

const holdKey = (orgId: string) => orgKey(orgId, "retention:hold");
const addYears = (iso: string, y: number) => {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  d.setUTCFullYear(d.getUTCFullYear() + y);
  return d.toISOString().slice(0, 10);
};
const day = (now: number) => new Date(now).toISOString().slice(0, 10);

type RecRow = { id: string; at: string; name: string; ico?: string; previousId?: string };
type ArchRow = { scanId: string; seq: number; sealedAt: string; ico: string; company?: string; stored?: boolean };

/** Prepíše zoznam: ponechá prvky, ktoré prejdú filtrom (poradie zachová). */
async function rewriteList<T>(key: string, keep: (x: T) => boolean, maxLen: number) {
  const all = await kv().lrange<T>(key, 0, maxLen - 1);
  const kept = all.filter(keep);
  if (kept.length === all.length) return 0;
  await kv().replaceList(key, kept);
  return all.length - kept.length;
}

export async function listHolds(orgId: string): Promise<Record<string, Hold>> {
  const h = await kv().hgetall(holdKey(orgId)).catch(() => ({}) as Record<string, string>);
  const out: Record<string, Hold> = {};
  for (const [k, v] of Object.entries(h || {})) {
    try {
      out[k] = typeof v === "string" ? JSON.parse(v) : (v as unknown as Hold);
    } catch {
      /* poškodený záznam ignorujeme */
    }
  }
  return out;
}

export async function setHold(orgId: string, kind: RetKind, id: string, p: { reason: string; by: string } | null, by = "") {
  const k = `${kind}:${id}`;
  if (!p) {
    await kv().hdel(holdKey(orgId), k);
    await audit({ type: "retention", by, orgId, detail: `zrušené ponechanie ${kind === "aml" ? "AML záznamu" : "protokolu"} ${id}` });
    return;
  }
  const reason = String(p.reason || "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (reason.length < 5) throw Object.assign(new Error("Uveďte dôvod ponechania (napr. žiadosť FSJ, prebiehajúce konanie)."), { status: 400 });
  await kv().hset(holdKey(orgId), { [k]: JSON.stringify({ reason, by: p.by.slice(0, 120), at: new Date().toISOString() }) });
  await audit({ type: "retention", by: p.by, orgId, detail: `ponechanie ${kind === "aml" ? "AML záznamu" : "protokolu"} ${id} po lehote: ${reason}` });
}

/** Plán mazania firmy: čo už lehotu prekročilo (`due`) a čo ju prekročí do 30 dní (`soon`). */
export async function retentionPlan(orgId: string, now = Date.now()): Promise<{ due: RetItem[]; soon: RetItem[] }> {
  const today = day(now);
  const soonDay = day(now + RETENTION.noticeDays * 864e5);
  const holds = await listHolds(orgId);
  const items: RetItem[] = [];

  // AML: reťaz verzií (previousId) – lehota od najneskoršieho skončenia vzťahu v reťazi
  const rows = await kv().lrange<RecRow>(`aml:recs:${orgId}`, 0, 4999).catch(() => [] as RecRow[]);
  const ended = (await kv().hgetall(`aml:ended:${orgId}`).catch(() => ({}))) as Record<string, string>;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const next = new Map<string, string>();
  for (const r of rows) if (r.previousId) next.set(r.previousId, r.id);
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.id) || next.has(r.id)) continue; // začíname od najnovšej verzie
    const chain: string[] = [];
    let cur: string | undefined = r.id;
    while (cur && !chain.includes(cur)) {
      chain.push(cur);
      seen.add(cur);
      cur = byId.get(cur)?.previousId;
    }
    const ends = chain.map((id) => ended[id]).filter(Boolean).sort();
    if (!ends.length) continue;
    const from = ends[ends.length - 1];
    items.push({ kind: "aml", id: r.id, label: `${r.name || "klient"}${r.ico ? ` (IČO ${r.ico})` : ""}`, from, deleteOn: addYears(from, RETENTION.amlYearsAfterEnd), versions: chain, hold: holds[`aml:${r.id}`] });
  }

  // Protokoly: podľa zapečatenia, zoskupené podľa čísla protokolu (lehota od poslednej pečate)
  const arch = await kv().lrange<ArchRow>(orgKey(orgId, "seals"), 0, 9999).catch(() => [] as ArchRow[]);
  const last = new Map<string, ArchRow>();
  for (const a of arch) if (!last.has(a.scanId) || last.get(a.scanId)!.sealedAt < a.sealedAt) last.set(a.scanId, a);
  for (const a of last.values()) {
    items.push({ kind: "protocol", id: a.scanId, label: `${a.company || "protokol"} (IČO ${a.ico})`, from: a.sealedAt.slice(0, 10), deleteOn: addYears(a.sealedAt, RETENTION.protocolYears), hold: holds[`protocol:${a.scanId}`] });
  }
  return {
    due: items.filter((i) => i.deleteOn <= today).sort((a, b) => (a.deleteOn < b.deleteOn ? -1 : 1)),
    soon: items.filter((i) => i.deleteOn > today && i.deleteOn <= soonDay).sort((a, b) => (a.deleteOn < b.deleteOn ? -1 : 1)),
  };
}

/** Zmaže všetky verzie AML záznamu vrátane príloh, vyhlásení, dotazníka a verejného overenia. */
export async function deleteAmlChain(orgId: string, ids: string[]): Promise<{ files: number }> {
  let files = 0;
  for (const id of ids) {
    const rec = await kv().get<AmlRecord>(`aml:rec:${orgId}:${id}`).catch(() => null);
    const paths = new Set<string>();
    for (const d of Object.values(rec?.answers?.docs || {})) for (const f of d.files || []) paths.add(f.pathname);
    for (const x of await listExtra(orgId, id)) paths.add(x.pathname);
    for (const p of paths) if (await deleteStoredFile(p)) files++;
    const decls = ((await kv().lrange<string>(`aml:decls:${orgId}:${id}`, 0, 49).catch(() => [])) || []) as string[];
    for (const t of decls) await kv().del(`aml:decl:${t}`);
    const intake = await kv().get<string>(`aml:intake-of:${orgId}:${id}`).catch(() => null);
    if (intake) await kv().del(`aml:intake:${intake}`);
    for (const k of [`aml:rec:${orgId}:${id}`, `aml:end:${orgId}:${id}`, `aml:approval:${orgId}:${id}`, `aml:extra:${orgId}:${id}`, `aml:decls:${orgId}:${id}`, `aml:intake-of:${orgId}:${id}`, `aml:pub:${id}`]) await kv().del(k);
    await kv().hdel(`aml:ended:${orgId}`, id);
    await kv().hdel(`aml:docsfix:${orgId}`, id);
  }
  const set = new Set(ids);
  await rewriteList<RecRow>(`aml:recs:${orgId}`, (r) => !set.has(r.id), 5000);
  return { files };
}

/** Zmaže zapečatený protokol (všetky pečate a uložený obsah) – overovacia stránka ho potom nenájde. */
export async function deleteProtocol(orgId: string, scanId: string) {
  const seals = await kv().lrange<{ seq: number }>(`seals:${scanId}`, 0, 49).catch(() => []);
  for (const s of seals) await kv().del(`sealdoc:${scanId}:${s.seq}`);
  for (const k of [`seals:${scanId}`, `sealcode:${scanId}`, `sealorg:${scanId}`]) await kv().del(k);
  await rewriteList<ArchRow>(orgKey(orgId, "seals"), (a) => a.scanId !== scanId, 10000);
}

/** Denné mazanie po uplynutí lehôt pre všetky firmy. Podržané položky sa preskočia. */
export async function runRetention(now = Date.now()) {
  const out = { orgs: 0, aml: 0, protocols: 0, files: 0, intakes: 0, audit: 0, held: 0 };
  const auditFrom = new Date(now);
  auditFrom.setUTCFullYear(auditFrom.getUTCFullYear() - RETENTION.auditYears);
  const auditCut = auditFrom.toISOString();
  for (const org of await listOrgs()) {
    out.orgs++;
    // najprv starý audit (nové záznamy o mazaní nižšie sa už neorežú)
    out.audit += await rewriteList<AuditEvent>(orgKey(org.id, "audit"), (e) => e.at >= auditCut, 20000);
    const { due } = await retentionPlan(org.id, now);
    for (const it of due) {
      if (it.hold) {
        out.held++;
        continue;
      }
      if (it.kind === "aml") {
        const r = await deleteAmlChain(org.id, it.versions || [it.id]);
        out.aml++;
        out.files += r.files;
        await audit({ type: "retention", by: "system", orgId: org.id, detail: `vymazaný AML záznam ${it.id}${(it.versions?.length || 1) > 1 ? ` (${it.versions!.length} verzie)` : ""} – 5 rokov od skončenia vzťahu ${it.from}` });
      } else {
        await deleteProtocol(org.id, it.id);
        out.protocols++;
        await audit({ type: "retention", by: "system", orgId: org.id, detail: `vymazaný protokol ${it.id} – 5 rokov od zapečatenia ${it.from}` });
      }
    }
    // nepoužité dotazníky klientov po roku
    const tokens = ((await kv().lrange<string>(`aml:intakes:${org.id}`, 0, 199).catch(() => [])) || []) as string[];
    const gone = new Set<string>();
    for (const t of tokens) {
      const it = await kv().get<{ createdAt: string; recordId?: string }>(`aml:intake:${t}`).catch(() => null);
      if (!it) gone.add(t);
      else if (!it.recordId && +new Date(it.createdAt) + RETENTION.intakeUnusedDays * 864e5 < now) {
        await kv().del(`aml:intake:${t}`);
        gone.add(t);
        out.intakes++;
      }
    }
    if (gone.size) await rewriteList<string>(`aml:intakes:${org.id}`, (t) => !gone.has(t), 200);
  }
  out.audit += await rewriteList<AuditEvent>("audit", (e) => e.at >= auditCut, 20000);
  return out;
}
