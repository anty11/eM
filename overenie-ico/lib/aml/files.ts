import { createHash } from "node:crypto";
import { kv } from "../auth/kv";

/**
 * Prílohy AML záznamu (doklady do spisu) vo Vercel Blob – súkromné úložisko (`access: "private"`), prihlásenie cez Vercel OIDC
 * (`BLOB_STORE_ID` + token funkcie; alebo `BLOB_READ_WRITE_TOKEN`). Súbor nikdy nemá verejnú adresu: vydá ho len
 * `GET /api/aml/files` prihlásenému používateľovi firmy, ktorej patrí (každé otvorenie sa zapíše do auditu).
 * Každý súbor má odtlačok SHA-256; register `aml:file:<cesta>` (firma, odtlačok, veľkosť) overí pri uložení záznamu, že príloha naozaj
 * bola nahraná touto firmou – odtlačky príloh sú súčasťou odtlačku záznamu. Limit 4 MB (telo požiadavky funkcie Vercel je max. 4,5 MB).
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

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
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

export const filesEnabled = () => Boolean(override || process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

async function store(): Promise<FileStore> {
  if (override) return override;
  const blob = await import("@vercel/blob");
  return {
    async put(pathname, body, contentType) {
      await blob.put(pathname, body, { access: "private", contentType, addRandomSuffix: false, allowOverwrite: true });
    },
    async get(pathname) {
      const r = await blob.get(pathname, { access: "private" });
      if (!r || !r.stream) return null;
      return { stream: r.stream as unknown as ReadableStream, contentType: r.blob.contentType || "application/octet-stream" };
    },
    async del(pathname) {
      await blob.del(pathname);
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
  if (p.bytes.length > MAX_FILE_BYTES) throw Object.assign(new Error("Súbor je väčší ako 4 MB – zmenšite ho (napr. sken v nižšom rozlíšení)."), { status: 413 });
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

/** Dodatočné prílohy po uložení záznamu (záznam sa nemení) – zoznam `aml:extra:<firma>:<záznam>` s vlastnými odtlačkami. */
const extraKey = (orgId: string, id: string) => `aml:extra:${orgId}:${id}`;
export async function addExtra(orgId: string, recordId: string, docKey: string, meta: FileMeta): Promise<void> {
  await kv().lpush(extraKey(orgId, recordId), { docKey, ...meta }, 500);
}
export async function listExtra(orgId: string, recordId: string): Promise<(FileMeta & { docKey: string })[]> {
  return kv().lrange<FileMeta & { docKey: string }>(extraKey(orgId, recordId), 0, 499).catch(() => []);
}
