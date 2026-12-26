"use client";

import { useEffect, useRef, useState } from "react";
import { withOrg } from "./org";

export interface UploadedFile {
  name: string;
  type: string;
  size: number;
  sha256: string;
  pathname: string;
  uploadedAt: string;
  by: string;
}

let statusP: Promise<boolean> | null = null;
/** Je úložisko príloh nastavené? (jedno volanie na stránku) */
export function useFilesEnabled(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    statusP ||= fetch("/api/aml/files?status=1").then((r) => r.json()).then((j) => Boolean(j.enabled)).catch(() => false);
    statusP.then(setOn);
  }, []);
  return on;
}

const MAX = 25 * 1024 * 1024;
const CHUNK = 3.5 * 1024 * 1024;
const TYPE_BY_EXT: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", asice: "application/vnd.etsi.asic-e+zip", sce: "application/vnd.etsi.asic-e+zip", asics: "application/vnd.etsi.asic-s+zip", p7m: "application/pkcs7-mime" };

export const fileUrl = (pathname: string) => withOrg(`/api/aml/files?path=${encodeURIComponent(pathname)}`);

/** Tlačidlo „Nahrať“ pre doklad do spisu – súbor ide do súkromného úložiska; po nahratí vráti údaje o súbore (vrátane SHA-256). */
export default function DocUpload({ scope, docKey, enabled, onUploaded, label = "Nahrať" }: { scope: string; docKey: string; enabled: boolean | null; onUploaded: (f: UploadedFile & { docsMissing?: number }) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | false>(false);
  const [err, setErr] = useState("");
  async function send(file: File) {
    setErr("");
    if (file.size > MAX) return setErr("Súbor je väčší ako 25 MB – zmenšite ho alebo rozdeľte.");
    setBusy("Nahrávam…");
    try {
      const type = file.type || TYPE_BY_EXT[(file.name.split(".").pop() || "").toLowerCase()] || "application/octet-stream";
      const post = async (fd: FormData) => {
        const r = await fetch(withOrg("/api/aml/files"), { method: "POST", body: fd });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
        return j;
      };
      let j: any;
      if (file.size <= CHUNK) {
        const fd = new FormData();
        fd.set("scope", scope);
        fd.set("doc", docKey);
        fd.set("file", new File([file], file.name, { type }));
        j = await post(fd);
      } else {
        // väčší súbor po častiach (limit tela požiadavky servera 4,5 MB)
        const total = Math.ceil(file.size / CHUNK);
        const uploadId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
        for (let i = 0; i < total; i++) {
          setBusy(`Nahrávam ${Math.round((i / total) * 100)} %`);
          const fd = new FormData();
          for (const [k, v] of Object.entries({ scope, doc: docKey, uploadId, index: String(i), total: String(total), name: file.name, type, size: String(file.size) })) fd.set(k, v);
          fd.set("file", file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK)), `${file.name}.part${i}`);
          j = await post(fd);
        }
        if (!j?.done) throw new Error("Nahrávanie sa nedokončilo – skúste znova.");
      }
      onUploaded(j);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }
  return (
    <span className="doc-upload">
      <input ref={ref} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.asice,.asics,.p7m,application/pdf,image/*" onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
      <button type="button" className="mbtn" disabled={!enabled || Boolean(busy)} title={enabled === false ? "Úložisko príloh nie je nastavené" : "PDF, obrázok alebo súbor s elektronickým podpisom, najviac 25 MB"} onClick={() => ref.current?.click()}>
        {busy || label}
      </button>
      {err && <span className="f-critical" style={{ fontSize: 12 }}>{err}</span>}
    </span>
  );
}

/** Zoznam nahratých súborov s odkazom na otvorenie. */
export function FileList({ files }: { files?: UploadedFile[] }) {
  if (!files?.length) return null;
  return (
    <span className="file-list">
      {files.map((f) => (
        <a key={f.pathname} href={fileUrl(f.pathname)} target="_blank" rel="noreferrer" title={`SHA-256 ${f.sha256}`}>
          {f.name} ({Math.max(1, Math.round(f.size / 1024))} kB)
        </a>
      ))}
    </span>
  );
}
