/**
 * Odosielanie e-mailov (pozvánky, nové kódy, zabudnuté heslo) cez Resend (https://resend.com, REST API).
 * Bez `RESEND_API_KEY` a `MAIL_FROM` sa nič neposiela – kód sa zobrazí administrátorovi ako doteraz.
 * `MAIL_FROM` napr. „Obozretne <noreply@obozretne.sk>“ – doména musí byť v Resende overená (DNS záznamy SPF/DKIM).
 */
export interface MailResult {
  sent: boolean;
  id?: string;
  error?: string;
}

export const mailEnabled = () => !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM;

const BASE = () => (process.env.RESEND_BASE_URL || "https://api.resend.com").replace(/\/$/, "");

export async function sendMail(m: { to: string; subject: string; text: string; html?: string }): Promise<MailResult> {
  if (!mailEnabled()) return { sent: false, error: "e-mail nie je nastavený" };
  try {
    const r = await fetch(`${BASE()}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [m.to], subject: m.subject, text: m.text, html: m.html || textToHtml(m.text), ...(process.env.MAIL_REPLY_TO ? { reply_to: process.env.MAIL_REPLY_TO } : {}) }),
      signal: AbortSignal.timeout(10000),
    });
    const j = (await r.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!r.ok) return { sent: false, error: j.message || `HTTP ${r.status}` };
    return { sent: true, id: j.id };
  } catch (e) {
    return { sent: false, error: (e as Error).message };
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function textToHtml(t: string): string {
  const body = esc(t)
    .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" style="color:#4419a8">$1</a>')
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1d1a2b;max-width:560px">
<p style="font-size:22px;font-weight:800;letter-spacing:-0.5px;margin:0 0 20px"><span style="color:#b8893a">o</span>bozretne<span style="color:#4419a8">.</span></p>${body}
<p style="margin:24px 0 0;font-size:12px;color:#55555c">Táto správa bola odoslaná automaticky. Ak ste o ňu nežiadali, môžete ju ignorovať.</p></div>`;
}

/** Verejná adresa aplikácie pre odkazy v e-mailoch: APP_URL, inak pôvod požiadavky. */
export function appUrl(req?: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (req) {
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    const proto = req.headers.get("x-forwarded-proto") || "https";
    if (host) return `${proto}://${host}`;
  }
  return "https://obozretne.sk";
}

const loginLink = (base: string, email: string, mode: "code" | "reset") => `${base}/login?mode=${mode}&email=${encodeURIComponent(email)}`;

export function inviteMail(base: string, email: string, code: string, org?: string, renewed = false): { subject: string; text: string } {
  return {
    subject: renewed ? "Nový prístupový kód – Obozretne" : "Pozvánka do klientskej sekcie Obozretne",
    text:
      (renewed
        ? `Dobrý deň,\n\nbol vám vygenerovaný nový jednorazový kód do klientskej sekcie Obozretne${org ? ` (${org})` : ""}. Pôvodné heslo prestalo platiť.`
        : `Dobrý deň,\n\nboli ste pridaný do klientskej sekcie Obozretne${org ? ` za spoločnosť ${org}` : ""}.`) +
      `\n\nVáš jednorazový kód: ${code}\nPlatí 7 dní.\n\nHeslo si nastavíte tu:\n${loginLink(base, email, "code")}\n\nKód nikomu neposielajte.`,
  };
}

export function forgotMail(base: string, email: string, code: string): { subject: string; text: string } {
  return {
    subject: "Obnova hesla – Obozretne",
    text: `Dobrý deň,\n\ndostali sme žiadosť o obnovu hesla k účtu ${email}.\n\nKód na nastavenie nového hesla: ${code}\nPlatí 1 hodinu. Vaše súčasné heslo platí, kým si nenastavíte nové.\n\nNové heslo si nastavíte tu:\n${loginLink(base, email, "reset")}\n\nAk ste o obnovu nežiadali, správu ignorujte – heslo sa nezmení.`,
  };
}
