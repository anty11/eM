import { gunzipSync, gzipSync } from "fflate";
import { randomBytes } from "node:crypto";
import { kv } from "./auth/kv";

/**
 * Koncepty – rozpracované preverenie partnera alebo AML preverenie uložené na serveri (pre celú firmu), aby sa dalo pokračovať
 * neskôr, na inom počítači alebo kolegom. Obsah je stav formulára z prehliadača (výsledok preverenia, manuálne overenia, poznámky,
 * odpovede); koncept nie je protokol ani záznam – nemá pečať a do archívu sa nezapisuje.
 *
 * Kľúče: `org:{id}:drafts` (hash id → hlavička), `org:{id}:draft:{id}` (obsah gzip+base64, TTL). Koncept bez úpravy 30 dní sa zmaže
 * (TTL obsahu; hlavička sa dočistí pri čítaní zoznamu). Po uložení protokolu / AML záznamu ho klient zmaže.
 */
export type DraftKind = "scan" | "aml";
export interface DraftHead {
  id: string;
  kind: DraftKind;
  ico?: string;
  name: string;
  by: string;
  byName?: string;
  createdAt: string;
  updatedAt: string;
  bytes: number;
}

export const DRAFT_TTL_DAYS = 30;
const MAX_BYTES = 900_000; // Upstash: požiadavka do 1 MB
const headsKey = (org: string) => `org:${org}:drafts`;
const dataKey = (org: string, id: string) => `org:${org}:draft:${id}`;

export class DraftError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const pack = (v: unknown) => Buffer.from(gzipSync(new TextEncoder().encode(JSON.stringify(v)))).toString("base64");
const unpack = (s: string) => JSON.parse(new TextDecoder().decode(gunzipSync(new Uint8Array(Buffer.from(s, "base64")))));

export async function listDrafts(org: string, kind?: DraftKind): Promise<DraftHead[]> {
  const all = await kv().hgetall(headsKey(org)).catch(() => ({}) as Record<string, string>);
  const cut = Date.now() - DRAFT_TTL_DAYS * 864e5;
  const out: DraftHead[] = [];
  for (const [id, raw] of Object.entries(all || {})) {
    let h: DraftHead | null = null;
    try {
      h = (typeof raw === "string" ? JSON.parse(raw) : raw) as DraftHead;
    } catch {
      h = null;
    }
    if (!h || +new Date(h.updatedAt) < cut) {
      await kv().hdel(headsKey(org), id).catch(() => undefined);
      continue;
    }
    if (!kind || h.kind === kind) out.push(h);
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveDraft(org: string, input: { id?: string; kind: DraftKind; ico?: string; name?: string; data: unknown }, by: { email: string; name?: string }): Promise<DraftHead> {
  if (input.kind !== "scan" && input.kind !== "aml") throw new DraftError("Neznámy druh konceptu.");
  if (!input.data || typeof input.data !== "object") throw new DraftError("Koncept je prázdny.");
  const packed = pack(input.data);
  if (packed.length > MAX_BYTES) throw new DraftError("Koncept je príliš veľký na uloženie (nad 900 kB). Uložte protokol alebo skráťte poznámky.", 413);
  const now = new Date().toISOString();
  let prev: DraftHead | null = null;
  if (input.id) {
    if (!/^[a-z0-9]{8,32}$/.test(input.id)) throw new DraftError("Neplatné id konceptu.");
    const raw = await kv().hget(headsKey(org), input.id);
    if (raw) prev = (typeof raw === "string" ? JSON.parse(raw) : raw) as DraftHead;
  }
  const ico = input.ico ? String(input.ico).replace(/\D/g, "").slice(0, 8) || undefined : undefined;
  const head: DraftHead = {
    id: prev?.id || input.id || randomBytes(8).toString("hex"),
    kind: input.kind,
    ico,
    name: String(input.name || (ico ? `IČO ${ico}` : "Bez názvu")).slice(0, 160),
    by: by.email,
    byName: by.name,
    createdAt: prev?.createdAt || now,
    updatedAt: now,
    bytes: packed.length,
  };
  await kv().set(dataKey(org, head.id), packed, DRAFT_TTL_DAYS * 86400);
  await kv().hset(headsKey(org), { [head.id]: JSON.stringify(head) });
  return head;
}

export async function getDraft(org: string, id: string): Promise<{ head: DraftHead; data: unknown } | null> {
  if (!/^[a-z0-9]{8,32}$/.test(id)) return null;
  const raw = await kv().hget(headsKey(org), id);
  if (!raw) return null;
  const head = (typeof raw === "string" ? JSON.parse(raw) : raw) as DraftHead;
  const packed = await kv().get<string>(dataKey(org, id));
  if (!packed) {
    await kv().hdel(headsKey(org), id).catch(() => undefined);
    return null;
  }
  return { head, data: unpack(packed) };
}

export async function deleteDraft(org: string, id: string): Promise<boolean> {
  if (!/^[a-z0-9]{8,32}$/.test(id)) return false;
  const raw = await kv().hget(headsKey(org), id);
  await Promise.all([kv().hdel(headsKey(org), id), kv().del(dataKey(org, id))]);
  return Boolean(raw);
}
