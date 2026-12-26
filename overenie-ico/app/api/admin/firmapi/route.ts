import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/auth/guard";
import { firmapiQuota } from "@/lib/sources/firmapi";
import { paidUsage } from "@/lib/sources/firmapiFallback";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** FirmAPI: záložné volania tento mesiac (strop) a zostávajúca kvóta kreditov z účtu FirmAPI. Len správca. */
export const GET = handler(async () => {
  await requireUser({ admin: true });
  const [usage, quota] = await Promise.all([paidUsage(), firmapiQuota()]);
  return NextResponse.json({ usage, quota }, { headers: { "Cache-Control": "no-store" } });
});
