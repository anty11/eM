import { NextResponse } from "next/server";
import { handler, orgScope, requireUser } from "@/lib/auth/guard";
import { deleteDraft, getDraft } from "@/lib/drafts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Obsah konceptu. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const me = await requireUser();
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  const d = await getDraft(orgId, (await ctx.params).id);
  if (!d) return NextResponse.json({ error: "Koncept sa nenašiel – možno ho už niekto zmazal alebo uložil ako protokol." }, { status: 404 });
  return NextResponse.json(d, { headers: { "Cache-Control": "no-store" } });
});

/** Zmazanie konceptu (aj po uložení protokolu / AML záznamu). */
export const DELETE = handler(async (req: Request, ctx: Ctx) => {
  const me = await requireUser({ can: "check" });
  const orgId = orgScope(me, new URL(req.url).searchParams.get("org"));
  await deleteDraft(orgId, (await ctx.params).id);
  return NextResponse.json({ ok: true });
});
