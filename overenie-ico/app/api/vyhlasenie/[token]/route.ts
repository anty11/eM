import { NextResponse } from "next/server";
import { handler } from "@/lib/auth/guard";
import { declRateLimited, publicDeclaration, submitDeclaration } from "@/lib/aml/declaration";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "neznáma";

/** Verejné online vyhlásenie klienta (bez prihlásenia, len s tokenom z odkazu): GET – predvyplnené údaje a stav. */
export const GET = handler(async (req, ctx: { params: Promise<{ token: string }> }) => {
  const { token } = await ctx.params;
  if (await declRateLimited(ipOf(req))) return NextResponse.json({ error: "Príliš veľa pokusov – skúste to o hodinu." }, { status: 429 });
  const d = await publicDeclaration(String(token));
  if (!d) return NextResponse.json({ error: "Odkaz je neplatný." }, { status: 404 });
  return NextResponse.json(d, { headers: { "Cache-Control": "no-store" } });
});

/** POST – potvrdenie vyhlásenia (jednorazovo). */
export const POST = handler(async (req, ctx: { params: Promise<{ token: string }> }) => {
  const { token } = await ctx.params;
  const ip = ipOf(req);
  if (await declRateLimited(ip)) return NextResponse.json({ error: "Príliš veľa pokusov – skúste to o hodinu." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const d = await submitDeclaration(String(token), b, { ip, ua: req.headers.get("user-agent") || "" });
  await audit({ type: "aml_record", by: `klient: ${d.signed!.answer.signerName}`, orgId: d.orgId, detail: `AML záznam ${d.recordId}: klient potvrdil online vyhlásenie (odtlačok ${d.signed!.hash.slice(0, 12)})` });
  return NextResponse.json({ ok: true, at: d.signed!.at, hash: d.signed!.hash });
});
