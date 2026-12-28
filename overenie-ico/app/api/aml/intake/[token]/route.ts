import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { getIntake, intakeToScreen, INTAKE_ENABLED, INTAKE_OFF_MSG } from "@/lib/aml/intake";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Detail dotazníka s odpoveďami a predvyplnením AML preverenia. */
export const GET = handler(async (req, ctx: { params: Promise<{ token: string }> }) => {
  if (!INTAKE_ENABLED) return NextResponse.json({ error: INTAKE_OFF_MSG }, { status: 404 });
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const { token } = await ctx.params;
  const it = await getIntake(orgId, String(token));
  if (!it) return NextResponse.json({ error: "Dotazník sa nenašiel." }, { status: 404 });
  return NextResponse.json({ ...it, prefill: it.submitted ? intakeToScreen(it.submitted.answer) : null }, { headers: { "Cache-Control": "no-store" } });
});
