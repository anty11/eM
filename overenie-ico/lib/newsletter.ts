import { createHmac } from "node:crypto";
import { kv } from "./auth/kv";
import { audit } from "./audit";
import { appUrl, mailEnabled, sendMail } from "./mail";

/**
 * Odber noviniek (zmeny v AML a DPH, nové funkcie) – e-mail so súhlasom, zdroj (päta, test povinnej osoby, poradňa).
 * `news:subs` (hash e-mail → JSON), odhlásenie odkazom s podpisom HMAC (`/odhlasenie-noviniek?e=…&t=…`), 5 prihlásení / IP / hod.
 * Rozosielanie robí marketingový nástroj (Ecomail, Brevo) – export CSV v Administrácii.
 */
const KEY = "news:subs";
export interface Subscriber { email: string; at: string; source: string; consent: string }
export const NEWS_CONSENT = "Súhlasím so zasielaním noviniek Obozretne (zmeny v AML a DPH, nové funkcie) na tento e-mail. Súhlas môžem kedykoľvek odvolať odkazom v e-maile.";

export class NewsError extends Error {}

const secret = () => process.env.SESSION_SECRET || "dev-only-secret-dev-only-secret-dev-only";
export const unsubToken = (email: string) => createHmac("sha256", `news:${secret()}`).update(email.toLowerCase()).digest("hex").slice(0, 24);
export const unsubUrl = (email: string, base = appUrl()) => `${base}/odhlasenie-noviniek?e=${encodeURIComponent(email)}&t=${unsubToken(email)}`;

export async function subscribe(input: { email?: unknown; source?: unknown; consent?: unknown; website?: unknown }, ip: string): Promise<{ already: boolean }> {
  if (input.website) return { already: false }; // pasca na roboty (skryté pole)
  const email = String(input.email || "").trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new NewsError("Zadajte platný e-mail.");
  if (input.consent !== true && input.consent !== "on" && input.consent !== "true") throw new NewsError("Potvrďte súhlas so zasielaním noviniek.");
  if ((await kv().incr(`rl:news:${ip}`, 3600)) > 5) throw new NewsError("Príliš veľa pokusov – skúste to o hodinu.");
  const prev = await kv().hget(KEY, email).catch(() => null);
  if (prev) return { already: true };
  const s: Subscriber = { email, at: new Date().toISOString(), source: String(input.source || "web").slice(0, 40), consent: NEWS_CONSENT };
  await kv().hset(KEY, { [email]: JSON.stringify(s) });
  await audit({ type: "newsletter", by: email, detail: `Prihlásenie na odber noviniek (${s.source})` }).catch(() => undefined);
  if (mailEnabled()) {
    await sendMail({
      to: email,
      subject: "Odber noviniek Obozretne",
      text: `Dobrý deň,\n\nďakujeme, prihlásili ste sa na odber noviniek Obozretne. Raz za čas vám pošleme zmeny v AML a DPH, ktoré sa týkajú preverovania partnerov a klientov, a novinky v aplikácii.\n\nAk ste sa neprihlasovali vy alebo už novinky nechcete, odhláste sa tu:\n${unsubUrl(email)}\n\nS pozdravom\ntím Obozretne\nhttps://obozretne.sk`,
    }).catch(() => undefined);
  }
  return { already: false };
}

export async function unsubscribe(email: string, token: string): Promise<boolean> {
  const e = email.trim().toLowerCase();
  if (!e || token !== unsubToken(e)) return false;
  await kv().hdel(KEY, e);
  await audit({ type: "newsletter", by: e, detail: "Odhlásenie z odberu noviniek" }).catch(() => undefined);
  return true;
}

export async function listSubscribers(): Promise<Subscriber[]> {
  const all = await kv().hgetall(KEY).catch(() => ({}) as Record<string, string>);
  return Object.values(all || {}).map((v) => { try { return JSON.parse(v) as Subscriber; } catch { return null; } }).filter(Boolean).sort((a, b) => (a!.at < b!.at ? 1 : -1)) as Subscriber[];
}
