import { audit } from "./audit";
import { foPurpose, foPurposeLabel } from "./aml/purpose";
import { mailEnabled, sendMail } from "./mail";
import { kv } from "./auth/kv";
import { normalizeIco } from "./ico";

/**
 * Objednávky / dopyty z verejného webu. Ukladajú sa do databázy a zobrazujú administrátorom
 * (Administrácia → Objednávky). E-mailové upozornenie sa pošle, ak je nastavený ORDER_WEBHOOK_URL
 * (napr. Make/Zapier/Slack webhook) – aplikácia sama e-maily neodosiela.
 */
export interface Order {
  id: string;
  at: string;
  company: string;
  ico: string;
  contactName: string;
  email: string;
  phone: string;
  users: number;
  /** Od 27. 12. 2026: start / pro / premium (balíky), aml (AML 5, AML 20, AML podklady), skolenie, namieru, jednorazove.
   *  standard / rozsirene = staršie objednávky (Základný / Rozšírený balík). */
  plan: "start" | "plus" | "pro" | "premium" | "aml" | "skolenie" | "smernica" | "namieru" | "jednorazove" | "standard" | "rozsirene";
  /** voľba v rámci plánu: Štart 10/25/50, AML aml-5/aml-20/aml-docs, školenie obozretne/aml/oboje */
  option?: string;
  /** AML k balíku Štart alebo Pro */
  amlAddon?: boolean;
  /** ročná platba vopred (2 mesiace zadarmo) */
  yearly?: boolean;
  /** doplnky k Balíku Štart / AML balíku: Strážca (19 € mesačne), spätné preverenie (9,90 € mesačne) */
  watchAddon?: boolean;
  retroAddon?: boolean;
  /** smernica o preverovaní partnerov k Balíku Štart, Plus a AML (49 € jednorazovo; od Pro v cene) */
  policyAddon?: boolean;
  /** školenie k balíku (nevylučuje sa s balíkom): obozretne / aml / oboje */
  training?: string;
  /** pri jednorazovom overení: druh (aml / partner / complete) a koho preveriť */
  oneOff?: string;
  target?: string;
  /** jednorazové AML overenie fyzickej osoby: dôvod (`lib/aml/purpose.ts`) – len pre podnikateľov s IČO */
  purpose?: string;
  /** odhad počtu overení mesačne (balíky) */
  volume?: string;
  /** záujem o Strážcu (opakovaná kontrola partnerov) */
  strazca?: boolean;
  message: string;
  consent: true;
  ip?: string;
  status: "new" | "contacted" | "done";
  /** jednorazové overenie: prístup aktivovaný po zaplatení (účet firmy a overenie) – `lib/oneoff.ts` */
  fulfilledAt?: string;
  orgId?: string;
  creditId?: string;
}

const KEY = "orders";
const MAX = 5000;
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export class OrderError extends Error {}

export async function createOrder(input: Record<string, unknown>, ip: string): Promise<Order> {
  if (str(input.website, 50)) throw new OrderError("Odoslanie zlyhalo."); // pasca na roboty
  const n = await kv().incr(`rl:order:${ip}`, 3600);
  if (n > 10) throw new OrderError("Príliš veľa odoslaní z tejto adresy. Skúste to o hodinu alebo nám napíšte e-mail.");

  const company = str(input.company, 160);
  const contactName = str(input.contactName, 120);
  const email = str(input.email, 120).toLowerCase();
  const phone = str(input.phone, 40);
  const ico = normalizeIco(str(input.ico, 12)) || "";
  if (company.length < 2) throw new OrderError("Zadajte názov spoločnosti.");
  if (str(input.ico, 12) && !ico) throw new OrderError("IČO má 6 až 8 číslic.");
  if (contactName.length < 3) throw new OrderError("Zadajte meno kontaktnej osoby.");
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new OrderError("Zadajte platný e-mail.");
  if (phone && !/^[+\d][\d\s/()-]{5,}$/.test(phone)) throw new OrderError("Neplatné telefónne číslo.");
  if (input.consent !== true && input.consent !== "true" && input.consent !== "on") throw new OrderError("Potvrďte súhlas so spracovaním údajov.");
  const users = Math.min(500, Math.max(1, parseInt(String(input.users || "1"), 10) || 1));
  const plan: Order["plan"] = (["start", "plus", "pro", "premium", "aml", "skolenie", "smernica", "namieru", "jednorazove", "standard", "rozsirene"] as const).find((p) => p === input.plan) || "start";
  // jednorazové overenie objednáva podnikateľ (IČO) – prístup do klientskej sekcie patrí firme. Údaje o fyzickej osobe, dôvod overenia
  // a potvrdenie obchodného vzťahu sa zadávajú až v klientskej sekcii (AML overenie ich vyžaduje – ochrana pred lustráciou).
  if (plan === "jednorazove" && !ico) throw new OrderError("Jednorazové overenie objednáva podnikateľ – zadajte IČO objednávateľa.");
  const purpose = plan === "jednorazove" && input.subject === "osoba" ? foPurpose(input.purpose) : undefined;

  const o: Order = {
    id: `OBJ-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    at: new Date().toISOString(),
    company,
    ico,
    contactName,
    email,
    phone,
    users,
    plan,
    ...(plan === "jednorazove" ? { oneOff: (["aml", "partner", "complete"] as const).find((k) => k === input.oneOff) || "partner", target: str(input.target, 200) } : {}),
    ...(purpose ? { purpose } : {}),
    ...(str(input.volume, 40) ? { volume: str(input.volume, 40) } : {}),
    ...(str(input.option, 40) ? { option: str(input.option, 40) } : {}),
    ...((input.amlAddon === true || input.amlAddon === "on") && (plan === "start" || plan === "plus" || plan === "pro") ? { amlAddon: true } : {}),
    ...((input.yearly === true || input.yearly === "on") && ["start", "plus", "pro", "premium", "aml"].includes(plan) ? { yearly: true } : {}),
    ...(input.strazca === true || input.strazca === "on" ? { strazca: true } : {}),
    ...((input.watchAddon === true || input.watchAddon === "on") && (plan === "start" || plan === "aml") ? { watchAddon: true } : {}),
    ...((input.retroAddon === true || input.retroAddon === "on") && (plan === "start" || plan === "aml") ? { retroAddon: true } : {}),
    ...((input.policyAddon === true || input.policyAddon === "on") && (plan === "start" || plan === "plus" || plan === "aml") ? { policyAddon: true } : {}),
    ...(["start", "plus", "pro", "premium", "aml"].includes(plan) && ["obozretne", "aml", "oboje"].includes(String(input.training)) ? { training: String(input.training) } : {}),
    message: str(input.message, 2000),
    consent: true,
    ip,
    status: "new",
  };
  await kv().lpush(KEY, o, MAX);
  await audit({ type: "order", by: email, target: o.id, ico: ico || undefined, company, detail: `${plan}, ${users} používateľov` });
  notify(o).catch(() => undefined);
  return o;
}

const TRAINING_NAME: Record<string, string> = { obozretne: "Preverovanie partnerov", aml: "AML", oboje: "Obe školenia" };
const PLAN_NAME: Record<string, string> = { start: "Balík Štart", plus: "Balík Plus", pro: "Balík Pro", premium: "Balík Premium", aml: "AML balík", skolenie: "Školenie", smernica: "Smernica o preverovaní partnerov", namieru: "Balík na mieru", jednorazove: "Jednorazové overenie", standard: "Štandard", rozsirene: "Rozšírené" };

/** E-maily k objednávke: potvrdenie zákazníkovi a upozornenie na ORDER_NOTIFY_EMAIL (inak ADMIN_EMAILS). Bez Resendu sa neposiela nič. */
async function mailOrder(o: Order, text: string) {
  if (!mailEnabled()) return;
  const what = `${PLAN_NAME[o.plan] || o.plan}${o.option ? ` ${o.option}` : ""}${o.amlAddon ? " + AML" : ""}${o.watchAddon ? " + Strážca" : ""}${o.retroAddon ? " + spätné preverenie" : ""}${o.policyAddon ? " + smernica" : ""}${o.training ? ` + školenie (${TRAINING_NAME[o.training] || o.training})` : ""}`;
  await sendMail({
    to: o.email,
    subject: `Prijali sme vašu objednávku ${o.id} – Obozretne`,
    text: `Dobrý deň${o.contactName ? `, ${o.contactName}` : ""},\n\nďakujeme, prijali sme vašu nezáväznú objednávku ${o.id}: ${what}${o.target ? ` (${o.target})` : ""}.\n\n${o.plan === "jednorazove" ? "Pošleme vám faktúru. Po úhrade dostanete e-mailom jednorazový kód do klientskej sekcie – tam overenie vyplníte (aj postupne, ako koncept) a výsledok uvidíte hneď. Overenie platí 30 dní od sprístupnenia." : "Ozveme sa vám najneskôr nasledujúci pracovný deň – potvrdíme rozsah a cenu a pošleme zmluvu alebo faktúru."} Ak sa medzitým niečo zmení, stačí odpovedať na tento e-mail.\n\nS pozdravom\ntím Obozretne\nhttps://obozretne.sk`,
  }).catch(() => undefined);
  const to = (process.env.ORDER_NOTIFY_EMAIL || process.env.ADMIN_EMAILS || "").split(/[,;\s]+/).filter(Boolean);
  for (const t of to.slice(0, 5)) await sendMail({ to: t, subject: `Nová objednávka ${o.id}: ${o.company} – ${what}`, text }).catch(() => undefined);
}

async function notify(o: Order) {
  const url = process.env.ORDER_WEBHOOK_URL;
  const text = `Nová objednávka ${o.id}: ${o.company} (IČO ${o.ico || "–"}), ${o.contactName}, ${o.email}, ${o.phone || "–"}, ${o.users} používateľov, verzia ${o.plan}${o.option ? ` ${o.option}` : ""}${o.amlAddon ? " + AML" : ""}${o.watchAddon ? " + Strážca (19 €/mes.)" : ""}${o.retroAddon ? " + spätné preverenie (9,90 €/mes.)" : ""}${o.policyAddon ? " + smernica (49 € jednorazovo)" : ""}${o.training ? ` + školenie ${TRAINING_NAME[o.training] || o.training}` : ""}${o.yearly ? ", ročne" : ""}${o.oneOff ? ` (${o.oneOff}: ${o.target || "–"}${o.purpose ? `; fyzická osoba, dôvod: ${foPurposeLabel(o.purpose)}` : ""})` : ""}${o.volume ? `, ${o.volume} overení/mes.` : ""}${o.strazca ? ", záujem o Strážcu" : ""}. ${o.message}`;
  await mailOrder(o, text);
  if (!url) return;
  await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, order: o }) });
}

export async function listOrders(limit = 500): Promise<Order[]> {
  return kv().lrange<Order>(KEY, 0, limit - 1);
}

export async function getOrder(id: string): Promise<Order | null> {
  return (await kv().lrange<Order>(KEY, 0, MAX - 1)).find((o) => o.id === id) || null;
}

export async function setOrderStatus(id: string, status: Order["status"], by: string, extra: Partial<Pick<Order, "fulfilledAt" | "orgId" | "creditId">> = {}) {
  const all = await kv().lrange<Order>(KEY, 0, MAX - 1);
  const i = all.findIndex((o) => o.id === id);
  if (i < 0) throw new OrderError("Objednávka sa nenašla.");
  all[i] = { ...all[i], status, ...extra };
  // zoznam sa prepíše celý (objednávok je málo)
  await kv().del(KEY);
  for (const o of [...all].reverse()) await kv().lpush(KEY, o, MAX);
  await audit({ type: "order_status", by, target: id, detail: status });
  return all[i];
}
