import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { addWatch, checkWatched, listEvents, listWatched, removeWatch } from "@/lib/watch";
import { getOrg, updateOrg } from "@/lib/orgs";
import { WATCH_UPSELL, hasWatch, watchLimitOf } from "@/lib/plans";

const ONE_OFF_MSG = "Strážca (denná kontrola stálych partnerov) je súčasťou balíkov na zmluvu – pri jednorazovom overení nie je k dispozícii.";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Strážca: sledovaní partneri a posledné zmeny. */
export const GET = handler(async (req) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const [watched, events, org] = await Promise.all([listWatched(orgId), listEvents(orgId, 100), getOrg(orgId)]);
  return NextResponse.json({ watched: watched.map(({ profile: _p, ...w }) => (void _p, w)), events, monthly: org?.notify?.watchMonthly !== false }, { headers: { "Cache-Control": "no-store" } });
});

/** { ico, name? } – sledovať; prvá kontrola prebehne hneď (východisková snímka). */
export const POST = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  if (me.role !== "admin") {
    const org = me.org && me.org.id === orgId ? me.org : await getOrg(orgId);
    if (org?.oneOff) return NextResponse.json({ error: ONE_OFF_MSG }, { status: 402 });
    if (!hasWatch(org)) return NextResponse.json({ error: WATCH_UPSELL }, { status: 402 });
    const lim = watchLimitOf(org);
    if (lim !== null && (await listWatched(orgId)).length >= lim) return NextResponse.json({ error: `Strážca ako doplnok sleduje najviac ${lim} partnerov. Pre viac partnerov prejdite na Balík Pro alebo niektorých odoberte.` }, { status: 409 });
  }
  const w = await addWatch(orgId, String(b.ico || ""), me.email, b.name ? String(b.name) : undefined);
  if (!w.snap) await checkWatched(orgId, w, Date.now(), true).catch(() => []);
  return NextResponse.json({ ok: true });
});

/** { ico } – skontrolovať teraz (všetky zdroje). */
export const PATCH = handler(async (req) => {
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  if (me.role !== "admin") {
    const org = me.org && me.org.id === orgId ? me.org : await getOrg(orgId);
    if (org?.oneOff) return NextResponse.json({ error: ONE_OFF_MSG }, { status: 402 });
    if (!hasWatch(org)) return NextResponse.json({ error: WATCH_UPSELL }, { status: 402 });
  }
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

/** { monthly: boolean } – mesačný prehľad Strážcu e-mailom zapnúť alebo vypnúť (správca firmy). */
export const PUT = handler(async (req) => {
  const me = await requireUser({ can: "team" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const b = await req.json().catch(() => ({}));
  await updateOrg(orgId, { notify: { watchMonthly: Boolean(b.monthly) } });
  return NextResponse.json({ ok: true, monthly: Boolean(b.monthly) });
});
