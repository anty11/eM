import { handler, requireUser } from "@/lib/auth/guard";
import { launch } from "@/lib/browser/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * PDF zapečateného protokolu vytvorené na serveri (Chromium) – rovnaké na Mac, Windows aj mobile. Prehliadač tlačí stránku
 * `/protokol/{scanId}/{seq}` s reláciou prihláseného používateľa (jeho cookies), takže práva sa kontrolujú ako pri zobrazení.
 * Safari pri „Uložiť ako PDF“ niektoré bloky orezávalo – preto PDF nevzniká v prehliadači používateľa.
 */
export const GET = handler(async (req) => {
  await requireUser();
  const u = new URL(req.url);
  const scanId = (u.searchParams.get("scanId") || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 80);
  const seq = (u.searchParams.get("seq") || "").replace(/\D/g, "").slice(0, 6);
  const org = (u.searchParams.get("org") || "").replace(/[^a-z0-9]/g, "").slice(0, 16);
  if (!scanId || !seq) return Response.json({ error: "Chýba číslo preverenia alebo pečate." }, { status: 400 });
  const origin = process.env.PDF_ORIGIN?.replace(/\/$/, "") || u.origin;
  const host = new URL(origin).hostname;
  const cookies = (req.headers.get("cookie") || "")
    .split(";")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const i = c.indexOf("=");
      return { name: c.slice(0, i), value: c.slice(i + 1), domain: host, path: "/", secure: origin.startsWith("https"), httpOnly: true, sameSite: "Lax" as const };
    })
    .filter((c) => c.name);
  const b = await launch();
  try {
    const ctx = await b.newContext({ locale: "sk-SK", viewport: { width: 1200, height: 1600 } });
    if (cookies.length) await ctx.addCookies(cookies);
    // správca platformy pracuje v mene zvolenej firmy (v prehliadači uložená v localStorage „oi_org“)
    if (org) await ctx.addInitScript((o) => { try { localStorage.setItem("oi_org", o); } catch {} }, org);
    const page = await ctx.newPage();
    await page.goto(`${origin}/protokol/${encodeURIComponent(scanId)}/${seq}${org ? `?org=${org}` : ""}`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForSelector(".print-head", { state: "attached", timeout: 20000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300); // QR kód pečate
    await page.emulateMedia({ media: "print" });
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    return new Response(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="protokol-${scanId}.pdf"`, "Cache-Control": "no-store" },
    });
  } finally {
    await b.close().catch(() => undefined);
  }
});
