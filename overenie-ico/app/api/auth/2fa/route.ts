import { NextResponse } from "next/server";
import { clientIp, handler, startSession } from "@/lib/auth/guard";
import { verifyTicket } from "@/lib/auth/session";
import { AuthError, loginSecondFactor } from "@/lib/auth/users";

export const runtime = "nodejs";

/** Druhý krok prihlásenia: { ticket, code } – kód z aplikácie alebo záložný kód. */
export const POST = handler(async (req) => {
  const { ticket, code } = await req.json();
  const t = await verifyTicket(String(ticket || ""));
  if (!t) throw new AuthError("Prihlásenie vypršalo. Zadajte znova e-mail a heslo.", 401);
  const u = await loginSecondFactor(t.email, t.ver, String(code || ""), clientIp(req));
  return startSession(NextResponse.json({ ok: true, role: u.role }), u);
});
