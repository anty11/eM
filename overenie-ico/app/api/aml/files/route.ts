import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { addExtra, filesEnabled, readFile, uploadFile } from "@/lib/aml/files";
import { refreshDocsMissing, scopeKind } from "@/lib/aml/record";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Prílohy AML (doklady do spisu). GET ?status=1 – je úložisko nastavené; GET ?path=… – súbor (len firme, ktorej patrí, zapíše sa do
 * auditu). POST (multipart: scope = číslo preverenia / záznamu, doc = kľúč dokladu, file) – nahratie; k uloženému záznamu ako
 * dodatočná príloha (záznam sa nemení).
 */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const q = new URL(req.url).searchParams;
  if (q.get("status") === "1") return NextResponse.json({ enabled: filesEnabled() }, { headers: { "Cache-Control": "no-store" } });
  const orgId = orgScope(me, q.get("org"));
  const path = String(q.get("path") || "");
  const f = await readFile(orgId, path);
  if (!f) return NextResponse.json({ error: "Súbor sa nenašiel." }, { status: 404 });
  await audit({ type: "aml_record", by: me.email, orgId, detail: `AML príloha otvorená: ${path.split("/").slice(2).join("/")}` });
  const name = path.split("/").pop() || "subor";
  return new Response(f.stream, { headers: { "Content-Type": f.contentType, "Content-Disposition": `inline; filename="${name.replace(/"/g, "")}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
});

export const POST = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const scope = String(form?.get("scope") || "");
  const doc = String(form?.get("doc") || "");
  if (!file || typeof file === "string") return NextResponse.json({ error: "Vyberte súbor." }, { status: 400 });
  const kind = await scopeKind(orgId, scope);
  if (!kind) return NextResponse.json({ error: "Preverenie vypršalo alebo patrí inej firme – spustite ho znova." }, { status: 404 });
  const meta = await uploadFile({ orgId, scopeId: scope, docKey: doc, name: (file as File).name || "subor", type: (file as File).type || "application/octet-stream", bytes: Buffer.from(await (file as File).arrayBuffer()), by: me.name || me.email });
  let left: number | undefined;
  if (kind === "record") {
    await addExtra(orgId, scope, doc, meta);
    left = await refreshDocsMissing(orgId, scope);
  }
  await audit({ type: "aml_record", by: me.email, orgId, detail: `AML príloha nahratá: ${scope} / ${doc} (${meta.name}, ${Math.round(meta.size / 1024)} kB, SHA-256 ${meta.sha256.slice(0, 12)}…)${kind === "record" ? " – dodatočne k uloženému záznamu" : ""}` });
  return NextResponse.json({ ...meta, extra: kind === "record", docsMissing: left });
});
