import { createHash } from "node:crypto";
import { kv } from "../auth/kv";

/**
 * Prílohy AML záznamu (doklady do spisu) vo Vercel Blob – súkromné úložisko (`access: "private"`), prihlásenie cez Vercel OIDC
 * (`BLOB_STORE_ID` + token funkcie; alebo `BLOB_READ_WRITE_TOKEN`). Súbor nikdy nemá verejnú adresu: vydá ho len
 * `GET /api/aml/files` prihlásenému používateľovi firmy, ktorej patrí (každé otvorenie sa zapíše do auditu).
 * Každý súbor má odtlačok SHA-256; register `aml:file:<cesta>` (firma, odtlačok, veľkosť) overí pri uložení záznamu, že príloha naozaj
 * bola nahraná touto firmou – odtlačky príloh sú súčasťou odtlačku záznamu. Limit 25 MB: telo požiadavky funkcie Vercel je max. 4,5 MB,
 * preto prehliadač väčší súbor posiela po častiach (`uploadChunk`, 3,5 MB) – časti sa dočasne uložia v úložisku
 * (`aml/<firma>/tmp/<id>/<n>`), po poslednej sa server spojí, overí veľkosť a uloží ako jeden súbor; dočasné časti zmaže.
 */
export interface FileMeta {
  name: string;
  type: string;
  size: number;
  sha256: string;
  pathname: string;
  uploadedAt: string;
  by: string;
}

export interface FileStore {
  put(pathname: string, body: Buffer, contentType: string): Promise<void>;
  get(pathname: string): Promise<{ stream: ReadableStream; contentType: string } | null>;
  del(pathname: string): Promise<void>;
}

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** veľkosť jednej časti pri nahrávaní po častiach (pod limitom tela požiadavky 4,5 MB) */
export const CHUNK_BYTES = 3.5 * 1024 * 1024;
export const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/vnd.etsi.asic-e+zip": "asice",
  "application/vnd.etsi.asic-s+zip": "asics",
  "application/pkcs7-mime": "p7m",
};

let override: FileStore | null = null;
/** Pre testy: vlastné úložisko (inak Vercel Blob). */
export function setFileStore(s: FileStore | null) {
  override = s;
}

/**
 * Úložisko: prednostne Blob store vo Frankfurte (pripojený s predponou FRANKFURT → `FRANKFURT_STORE_ID`), inak `BLOB_STORE_ID`
 * (pôvodný store `e-m-blob` vo Washingtone) alebo statický token. Prihlásenie cez Vercel OIDC.
 */
const blobStoreId = () => process.env.FRANKFURT_STORE_ID || process.env.AML_BLOB_STORE_ID || undefined;
export const filesEnabled = () => Boolean(override || blobStoreId() || process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

async function store(): Promise<FileStore> {
  if (override) return override;
  const blob = await import("@vercel/blob");
  const sid = blobStoreId();
  const where = sid ? { storeId: sid } : {};
  return {
    async put(pathname, body, contentType) {
      await blob.put(pathname, body, { access: "private", contentType, addRandomSuffix: false, allowOverwrite: true, ...where });
    },
    async get(pathname) {
      const r = await blob.get(pathname, { access: "private", ...where });
      if (!r || !r.stream) return null;
      return { stream: r.stream as unknown as ReadableStream, contentType: r.blob.contentType || "application/octet-stream" };
    },
    async del(pathname) {
      await blob.del(pathname, where);
    },
  };
}

const regKey = (pathname: string) => `aml:file:${pathname}`;
const safeName = (n: string) =>
  n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(-80) || "subor";

/** Nahrá prílohu k AML preverovaniu / záznamu `scopeId` (číslo preverenia = číslo záznamu) a dokladu `docKey`. */
export async function uploadFile(p: { orgId: string; scopeId: string; docKey: string; name: string; type: string; bytes: Buffer; by: string }): Promise<FileMeta> {
  if (!filesEnabled()) throw Object.assign(new Error("Úložisko príloh nie je nastavené."), { status: 503 });
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(p.scopeId) || !/^[a-z_]{2,40}$/.test(p.docKey)) throw Object.assign(new Error("Neplatný doklad."), { status: 400 });
  if (!ALLOWED_TYPES[p.type]) throw Object.assign(new Error("Povolené sú PDF, obrázky (JPG, PNG, WEBP, HEIC) a súbory s elektronickým podpisom (ASiC, P7M)."), { status: 415 });
  if (!p.bytes.length) throw Object.assign(new Error("Súbor je prázdny."), { status: 400 });
  if (p.bytes.length > MAX_FILE_BYTES) throw Object.assign(new Error("Súbor je väčší ako 25 MB – zmenšite ho (napr. sken v nižšom rozlíšení) alebo ho rozdeľte."), { status: 413 });
  const sha256 = createHash("sha256").update(p.bytes).digest("hex");
  const pathname = `aml/${p.orgId}/${p.scopeId}/${p.docKey}/${sha256.slice(0, 16)}-${safeName(p.name)}`;
  await (await store()).put(pathname, p.bytes, p.type);
  const meta: FileMeta = { name: p.name.slice(0, 160), type: p.type, size: p.bytes.length, sha256, pathname, uploadedAt: new Date().toISOString(), by: p.by.slice(0, 120) };
  await kv().set(regKey(pathname), { orgId: p.orgId, sha256, size: meta.size, type: p.type });
  return meta;
}

/** Overí, že príloha patrí firme a sedí odtlačok (pri uložení záznamu). */
export async function verifyFile(orgId: string, f: Partial<FileMeta>): Promise<boolean> {
  if (!f.pathname || !f.sha256 || !f.pathname.startsWith(`aml/${orgId}/`)) return false;
  const r = await kv().get<{ orgId: string; sha256: string }>(regKey(f.pathname)).catch(() => null);
  return Boolean(r && r.orgId === orgId && r.sha256 === f.sha256);
}

/** Súbor na zobrazenie – len firme, ktorej patrí. */
export async function readFile(orgId: string, pathname: string): Promise<{ stream: ReadableStream; contentType: string } | null> {
  if (!pathname.startsWith(`aml/${orgId}/`)) return null;
  const r = await kv().get<{ orgId: string }>(regKey(pathname)).catch(() => null);
  if (!r || r.orgId !== orgId) return null;
  return (await store()).get(pathname);
}

/** Zmazanie prílohy (uplynutie lehoty uchovávania): súbor v úložisku aj jeho evidencia. Chyba úložiska sa nehlási ďalej. */
export async function deleteStoredFile(pathname: string): Promise<boolean> {
  try {
    if (filesEnabled()) await (await store()).del(pathname);
    await kv().del(regKey(pathname));
    return true;
  } catch {
    return false;
  }
}

/** Dodatočné prílohy po uložení záznamu (záznam sa nemení) – zoznam `aml:extra:<firma>:<záznam>` s vlastnými odtlačkami. */
const extraKey = (orgId: string, id: string) => `aml:extra:${orgId}:${id}`;
export async function addExtra(orgId: string, recordId: string, docKey: string, meta: FileMeta): Promise<void> {
  await kv().lpush(extraKey(orgId, recordId), { docKey, ...meta }, 500);
}
export async function listExtra(orgId: string, recordId: string): Promise<(FileMeta & { docKey: string })[]> {
  return kv().lrange<FileMeta & { docKey: string }>(extraKey(orgId, recordId), 0, 499).catch(() => []);
}

/** Nahrávanie po častiach (súbory nad 3,5 MB): stav `aml:upl:<firma>:<id>` (1 h), časti v úložisku. */
interface UploadState {
  scopeId: string;
  docKey: string;
  name: string;
  type: string;
  size: number;
  total: number;
  got: number[];
}
const uplKey = (orgId: string, id: string) => `aml:upl:${orgId}:${id}`;
const partPath = (orgId: string, id: string, i: number) => `aml/${orgId}/tmp/${id}/${i}`;

async function streamToBuffer(st: ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const reader = st.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/**
 * Jedna časť súboru. Vráti `{ done: false }`, kým neprídu všetky; po poslednej spojí časti a vráti metadáta uloženého súboru.
 * Prvá časť (index 0) zakladá nahrávanie a nesie údaje o súbore.
 */
export async function uploadChunk(p: { orgId: string; uploadId: string; index: number; total: number; scopeId: string; docKey: string; name: string; type: string; size: number; bytes: Buffer; by: string }): Promise<{ done: false; got: number } | ({ done: true } & FileMeta)> {
  if (!filesEnabled()) throw Object.assign(new Error("Úložisko príloh nie je nastavené."), { status: 503 });
  const bad = (m: string, status = 400) => Object.assign(new Error(m), { status });
  if (!/^[a-f0-9]{16,32}$/.test(p.uploadId)) throw bad("Neplatné nahrávanie.");
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(p.scopeId) || !/^[a-z_]{2,40}$/.test(p.docKey)) throw bad("Neplatný doklad.");
  if (!ALLOWED_TYPES[p.type]) throw bad("Povolené sú PDF, obrázky (JPG, PNG, WEBP, HEIC) a súbory s elektronickým podpisom (ASiC, P7M).", 415);
  if (!(p.size > 0) || p.size > MAX_FILE_BYTES) throw bad("Súbor je väčší ako 25 MB – zmenšite ho (napr. sken v nižšom rozlíšení) alebo ho rozdeľte.", 413);
  const expected = Math.ceil(p.size / CHUNK_BYTES);
  if (p.total !== expected || !Number.isInteger(p.index) || p.index < 0 || p.index >= p.total) throw bad("Neplatná časť súboru.");
  if (!p.bytes.length || p.bytes.length > CHUNK_BYTES + 1024) throw bad("Neplatná veľkosť časti.", 413);
  const k = uplKey(p.orgId, p.uploadId);
  let st = await kv().get<UploadState>(k);
  if (!st) {
    st = { scopeId: p.scopeId, docKey: p.docKey, name: p.name.slice(0, 160), type: p.type, size: p.size, total: p.total, got: [] };
  } else if (st.scopeId !== p.scopeId || st.docKey !== p.docKey || st.size !== p.size || st.total !== p.total || st.type !== p.type) {
    throw bad("Časť nepatrí k tomuto nahrávaniu.");
  }
  const s = await store();
  await s.put(partPath(p.orgId, p.uploadId, p.index), p.bytes, "application/octet-stream");
  if (!st.got.includes(p.index)) st.got.push(p.index);
  await kv().set(k, st, 3600);
  if (st.got.length < st.total) return { done: false, got: st.got.length };
  // všetky časti: spojiť, overiť veľkosť, uložiť ako jeden súbor, dočasné časti zmazať
  const parts: Buffer[] = [];
  for (let i = 0; i < st.total; i++) {
    const g = await s.get(partPath(p.orgId, p.uploadId, i));
    if (!g) throw bad(`Chýba časť ${i + 1} z ${st.total} – nahrajte súbor znova.`, 409);
    parts.push(await streamToBuffer(g.stream));
  }
  const bytes = Buffer.concat(parts);
  if (bytes.length !== st.size) throw bad("Veľkosť spojeného súboru nesedí – nahrajte ho znova.", 409);
  const meta = await uploadFile({ orgId: p.orgId, scopeId: st.scopeId, docKey: st.docKey, name: st.name, type: st.type, bytes, by: p.by });
  await Promise.all(Array.from({ length: st.total }, (_, i) => s.del(partPath(p.orgId, p.uploadId, i)).catch(() => undefined)));
  await kv().del(k).catch(() => undefined);
  return { done: true, ...meta };
}
