import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/auth/guard";
import { healthLog, lastHealth, mailHealth, runHealth } from "@/lib/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Administrácia: posledná ranná kontrola zdrojov a história; POST = spustiť kontrolu hneď. */
export const GET = handler(async () => {
  await requireUser({ admin: true });
  const [last, log] = await Promise.all([lastHealth(), healthLog()]);
  return NextResponse.json({ last, log });
});

export const POST = handler(async () => {
  await requireUser({ admin: true });
  const r = await runHealth();
  const mailed = await mailHealth(r);
  return NextResponse.json({ last: r, mailed });
});
