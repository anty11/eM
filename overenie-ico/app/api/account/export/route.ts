import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { exportOrg } from "@/lib/exportorg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Export všetkých údajov firmy ako ZIP (len správca firmy alebo správca platformy, `lib/exportorg.ts`). */
export const GET = handler(async (req) => {
  const me = await requireUser({ can: "team" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const r = await exportOrg(orgId, me.email);
  await audit({ type: "export", by: me.email, orgId, detail: `Export údajov firmy: ${Object.entries(r.counts).map(([k, v]) => `${k} ${v}`).join(", ")}` });
  return new NextResponse(Buffer.from(r.zip), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${r.name}"`, "Cache-Control": "no-store" },
  });
});
