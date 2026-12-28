import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { DraftError, listDrafts, saveDraft, type DraftKind } from "@/lib/drafts";
import { draftAllowance } from "@/lib/credits";
import { getOrg } from "@/lib/orgs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Koncepty firmy (?kind=scan|aml) – len hlavičky. */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const u = new URL(req.url);
  const orgId = orgScope(me, u.searchParams.get("org"));
  const k = u.searchParams.get("kind");
  return NextResponse.json(await listDrafts(orgId, k === "scan" || k === "aml" ? (k as DraftKind) : undefined), { headers: { "Cache-Control": "no-store" } });
});

/** { id?, kind, ico?, name?, data } – uloží nový koncept alebo prepíše existujúci. */
export const POST = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  // jednorazový účet: jeden koncept na každé platné zaplatené overenie daného druhu
  const org = me.org && me.org.id === orgId ? me.org : await getOrg(orgId);
  if (org?.oneOff && me.role !== "admin" && (b.kind === "scan" || b.kind === "aml")) {
    const mine = await listDrafts(orgId, b.kind);
    if (!mine.some((d) => d.id === b.id) && mine.length >= (await draftAllowance(orgId, b.kind))) {
      return NextResponse.json({ error: "Pri jednorazovom overení môžete mať jeden koncept na každé zaplatené overenie počas jeho platnosti (30 dní). Dokončite rozpracovaný koncept alebo si objednajte ďalšie overenie." }, { status: 402 });
    }
  }
  try {
    return NextResponse.json(await saveDraft(orgId, b, { email: me.email, name: me.name }));
  } catch (e) {
    if (e instanceof DraftError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
});
