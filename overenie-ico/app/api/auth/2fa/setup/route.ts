import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { handler, requireUser, startSession } from "@/lib/auth/guard";
import { confirmTwoFactor, disableTwoFactor, getUser, startTwoFactor } from "@/lib/auth/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Začiatok: nové tajomstvo + QR kód pre aplikáciu. */
export const POST = handler(async () => {
  const me = await requireUser();
  const { secret, url } = await startTwoFactor(me.email);
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  return NextResponse.json({ secret, qr });
});

/** Potvrdenie kódom → zapnuté; vráti záložné kódy. Relácia sa obnoví (ostatné sa odhlásia). */
export const PUT = handler(async (req) => {
  const me = await requireUser();
  const { code } = await req.json();
  const recovery = await confirmTwoFactor(me.email, String(code || ""));
  return startSession(NextResponse.json({ recovery }), (await getUser(me.email))!);
});

/** Vypnutie: { password, code } */
export const DELETE = handler(async (req) => {
  const me = await requireUser();
  const { password, code } = await req.json();
  await disableTwoFactor(me.email, me.email, { password: String(password || ""), code: String(code || "") });
  return startSession(NextResponse.json({ ok: true }), (await getUser(me.email))!);
});
