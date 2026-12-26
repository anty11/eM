import { audit } from "../audit";
import { appUrl, inviteMail, mailEnabled, sendMail } from "../mail";

/**
 * Doručenie jednorazových kódov e-mailom (pozvánka / nový kód). Vráti, komu sa e-mail podaril –
 * pri neúspechu (alebo bez nastaveného e-mailu) ostáva kód zobrazený správcovi ako doteraz.
 */
export async function deliverCodes(req: Request, list: { email: string; code?: string }[], orgName?: string, renewed = false): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  if (!mailEnabled()) return out;
  const base = appUrl(req);
  for (const x of list) {
    if (!x.code) continue;
    const r = await sendMail({ to: x.email, ...inviteMail(base, x.email, x.code, orgName, renewed) });
    out[x.email] = r.sent;
    if (!r.sent) await audit({ type: "mail_failed", by: "system", target: x.email, detail: `${renewed ? "nový kód" : "pozvánka"}: ${r.error}` });
  }
  return out;
}
