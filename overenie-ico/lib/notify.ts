import { appUrl, mailEnabled, sendMail } from "./mail";

/**
 * Upozornenia e-mailom pre firmy klientov (cez Resend, bez neho sa neposiela nič):
 * - súhrn zmien zo Strážcu po dennom behu – správcom firmy a tomu, kto partnera pridal,
 * - využitie balíka na 80 % a prvé preverenie nad limit – správcom firmy.
 */
async function recipients(orgId: string, extra: string[] = []): Promise<string[]> {
  const { listUsers } = await import("./auth/users");
  const users = (await listUsers(orgId)).filter((u) => u.status === "active");
  const set = new Set<string>();
  for (const u of users) if (u.orgRole === "spravca") set.add(u.email);
  for (const e of extra) if (users.some((u) => u.email === e)) set.add(e);
  return [...set].slice(0, 10);
}

export interface WatchDigestItem { ico: string; name: string; addedBy: string; labels: string[] }

export async function mailWatchDigest(orgId: string, items: WatchDigestItem[]): Promise<number> {
  if (!mailEnabled() || !items.length) return 0;
  const to = await recipients(orgId, items.map((i) => i.addedBy));
  const base = appUrl();
  const lines = items.slice(0, 30).map((i) => `• ${i.name || i.ico} (IČO ${i.ico}): ${i.labels.join(", ")}\n  ${base}/app?ico=${i.ico}`);
  const more = items.length > 30 ? `\n… a ďalších ${items.length - 30} partnerov – celý zoznam v aplikácii.` : "";
  const text = `Dobrý deň,\n\nStrážca partnera zistil zmeny u ${items.length === 1 ? "jedného sledovaného partnera" : `${items.length} sledovaných partnerov`}:\n\n${lines.join("\n\n")}${more}\n\nOdporúčame partnera preveriť znova a protokol uložiť k zmluve. Prehľad zmien: ${base}/app/strazca\n\nTím Obozretne`;
  let sent = 0;
  for (const t of to) if ((await sendMail({ to: t, subject: `Strážca: zmeny u ${items.length === 1 ? items[0].name || items[0].ico : `${items.length} partnerov`}`, text }).catch(() => ({ sent: false }))).sent) sent++;
  return sent;
}

export async function mailUsage(orgId: string, kind: "check" | "aml", used: number, limit: number, overPrice?: number): Promise<number> {
  if (!mailEnabled()) return 0;
  const what = kind === "check" ? "preverení partnerov" : "AML overení";
  const over = used > limit;
  const text = over
    ? `Dobrý deň,\n\nvaša firma prekročila mesačný limit ${what} v balíku (${limit}). Preverovať môžete ďalej – každé ďalšie sa doúčtuje v nasledujúcej faktúre${overPrice ? ` za ${overPrice.toLocaleString("sk-SK", { minimumFractionDigits: 2 })} € bez DPH` : ""}.\n\nAk preverujete pravidelne viac, vyšší balík vyjde lacnejšie – stačí odpovedať na tento e-mail.\n\nVyužitie: ${appUrl()}/account\n\nTím Obozretne`
    : `Dobrý deň,\n\nvaša firma využila ${used} z ${limit} ${what} v tomto fakturačnom období (80 %) – zostáva vám ešte ${Math.max(0, limit - used)}. Po dosiahnutí limitu môžete pokračovať ďalej, každé ďalšie sa doúčtuje v nasledujúcej faktúre${overPrice ? ` za ${overPrice.toLocaleString("sk-SK", { minimumFractionDigits: 2 })} € bez DPH` : ""}.\n\nVyužitie: ${appUrl()}/account\n\nTím Obozretne`;
  let sent = 0;
  for (const t of await recipients(orgId)) if ((await sendMail({ to: t, subject: over ? `Prekročený limit balíka – ${what}` : `Využitých 80 % balíka – ${what}`, text }).catch(() => ({ sent: false }))).sent) sent++;
  return sent;
}
