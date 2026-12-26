import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { addWatch, checkWatched, listEvents, listWatched, removeWatch } from "@/lib/watch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Strážca: sledovaní partneri a posledné zmeny. */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const [watched, events] = await Promise.all([listWatched(orgId), listEvents(orgId, 100)]);
  return NextResponse.json({ watched: watched.map(({ profile: _p, ...w }) => (void _p, w)), events }, { headers: { "Cache-Control": "no-store" } });
});

/** { ico, name? } – sledovať; prvá kontrola prebehne hneď (východisková snímka). */
export const POST = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  const w = await addWatch(orgId, String(b.ico || ""), me.email, b.name ? String(b.name) : undefined);
  if (!w.snap) await checkWatched(orgId, w, Date.now(), true).catch(() => []);
  return NextResponse.json({ ok: true });
});

/** { ico } – skontrolovať teraz (všetky zdroje). */
export const PATCH = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  const list = await listWatched(orgId);
  const w = list.find((x) => x.ico === String(b.ico || "").replace(/\D/g, "").padStart(8, "0"));
  if (!w) return NextResponse.json({ error: "Partner nie je sledovaný." }, { status: 404 });
  const changes = await checkWatched(orgId, w, Date.now(), true);
  return NextResponse.json({ changes });
});

/** ?ico= – prestať sledovať. */
export const DELETE = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  const u = new URL(req.url);
  const orgId = orgScope(me, u.searchParams.get("org"));
  await removeWatch(orgId, u.searchParams.get("ico") || "");
  return NextResponse.json({ ok: true });
});
