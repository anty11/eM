import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { handler } from "@/lib/auth/guard";
import { intakeRateLimited, publicIntake, submitIntake, INTAKE_ENABLED, INTAKE_OFF_MSG } from "@/lib/aml/intake";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "neznáma";

/** Verejný dotazník klienta (bez prihlásenia, len s tokenom z odkazu): GET – stav. */
export const GET = handler(async (req, ctx: { params: Promise<{ token: string }> }) => {
  if (!INTAKE_ENABLED) return NextResponse.json({ error: INTAKE_OFF_MSG }, { status: 404 });
  const { token } = await ctx.params;
  if (await intakeRateLimited(ipOf(req))) return NextResponse.json({ error: "Príliš veľa pokusov – skúste to o hodinu." }, { status: 429 });
  const d = await publicIntake(String(token));
  if (!d) return NextResponse.json({ error: "Odkaz je neplatný." }, { status: 404 });
  return NextResponse.json(d, { headers: { "Cache-Control": "no-store" } });
});

/** POST – odoslanie dotazníka (jednorazovo). */
export const POST = handler(async (req, ctx: { params: Promise<{ token: string }> }) => {
  if (!INTAKE_ENABLED) return NextResponse.json({ error: INTAKE_OFF_MSG }, { status: 404 });
  const { token } = await ctx.params;
  const ip = ipOf(req);
  if (await intakeRateLimited(ip)) return NextResponse.json({ error: "Príliš veľa pokusov – skúste to o hodinu." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const it = await submitIntake(String(token), b, { ip, ua: req.headers.get("user-agent") || "" });
  await audit({ type: "aml_record", by: `klient: ${it.submitted!.answer.signerName}`, orgId: it.orgId, detail: `dotazník klienta vyplnený${it.label ? ` (${it.label})` : ""} – odtlačok ${it.submitted!.hash.slice(0, 12)}` });
  return NextResponse.json({ ok: true, at: it.submitted!.at, hash: it.submitted!.hash });
});
