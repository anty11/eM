import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { clientIp, handler } from "@/lib/auth/guard";
import { forgotPassword } from "@/lib/auth/users";
import { appUrl, forgotMail, mailEnabled, sendMail } from "@/lib/mail";

export const runtime = "nodejs";

/**
 * Zabudnuté heslo: { email }. Odpoveď je rovnaká bez ohľadu na to, či účet existuje.
 * Bez nastaveného e-mailu (RESEND_API_KEY, MAIL_FROM) odkáže na správcu.
 */
export const POST = handler(async (req) => {
  if (!mailEnabled()) return NextResponse.json({ ok: false, mail: false, message: "Obnovu hesla zatiaľ robí správca – požiadajte správcu vašej firmy alebo prevádzkovateľa o nový jednorazový kód." });
  const { email } = await req.json();
  const r = await forgotPassword(String(email || ""), clientIp(req));
  if (r) {
    const m = forgotMail(appUrl(req), r.user.email, r.code);
    const sent = await sendMail({ to: r.user.email, ...m });
    if (!sent.sent) await audit({ type: "mail_failed", by: "system", target: r.user.email, orgId: r.user.orgId, detail: `obnova hesla: ${sent.error}` });
  }
  return NextResponse.json({ ok: true, mail: true, message: "Ak k adrese existuje aktívny účet, poslali sme naň kód na nastavenie nového hesla (platí 1 hodinu)." });
});
