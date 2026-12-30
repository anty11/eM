/**
 * Odporúčanie balíka podľa počtu preverení a AML overení mesačne, počtu používateľov a doplnkov (Strážca, spätné preverenie,
 * hromadné preverenie z Excelu). Ceny z app/components/site/pricing.ts a lib/plans.ts. Čistá funkcia – stránka Cenník a test.
 * Strážca (+19 €) a spätné preverenie (+9,90 €) sa k Balíku Štart / AML pridajú ako doplnky; ak by Štart s doplnkami stál
 * toľko ako Balík Plus alebo viac, odporučí sa Plus (oboje má v cene). Plus: 51 – 75 preverení alebo 3 používatelia. Excel
 * (hromadné preverenie) je len v Pro a vyššom.
 */
import { ADDON_RETRO_PRICE, ADDON_WATCH_PRICE } from "./plans";

export interface AdvisorInput { partners: number; aml: number; users: number; watch: boolean; retro?: boolean; bulk?: boolean }
export interface Advice { plan: "jednorazove" | "start" | "plus" | "pro" | "premium" | "aml"; title: string; monthly: number; from?: boolean; href: string; why: string[]; oneOffCost: number }

const ONE = { partner: 14.9, aml: 9.9 };
const PRO = 249;
const PLUS = 179;
const r2 = (n: number) => Math.round(n * 100) / 100;
const eur = (n: number) => `${n.toLocaleString("sk-SK", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;

export function advise(i: AdvisorInput): Advice {
  const partners = Math.max(0, Math.round(i.partners));
  const aml = Math.max(0, Math.round(i.aml));
  const users = Math.max(1, Math.round(i.users));
  const watch = Boolean(i.watch), retro = Boolean(i.retro), bulk = Boolean(i.bulk);
  const oneOffCost = r2(partners * ONE.partner + aml * ONE.aml);
  const why: string[] = [];
  const extras = (watch ? ADDON_WATCH_PRICE : 0) + (retro ? ADDON_RETRO_PRICE : 0);
  const addonWhy = () => {
    if (watch) why.push(`Strážca k balíku +${eur(ADDON_WATCH_PRICE)} mesačne – sleduje do 25 stálych partnerov.`);
    if (retro) why.push(`Spätné preverenie k balíku +${eur(ADDON_RETRO_PRICE)} mesačne.`);
  };
  const q = `${watch ? "&strazca=1" : ""}${retro ? "&spatne=1" : ""}`;
  // málo overení, jeden používateľ a žiadne doplnky – jednorazovo
  if (partners + aml <= 2 && users === 1 && !watch && !retro && !bulk) {
    return { plan: "jednorazove", title: "Jednorazové overenia", monthly: oneOffCost, href: aml && !partners ? "/objednat?druh=aml" : "/objednat?druh=partner", why: ["Pri jednom-dvoch overeniach mesačne je jednorazová platba lacnejšia ako balík.", "Bez zmluvy – overenie vykonáte sami v klientskej sekcii."], oneOffCost };
  }
  // len AML (povinná osoba bez preverovania partnerov a bez Excelu)
  if (!partners && !bulk && users <= 2 && aml <= 20) {
    const base = aml <= 5 ? 29 : 49;
    const monthly = r2(base + extras);
    why.push(aml <= 5 ? "5 AML overení mesačne a 2 používatelia." : "20 AML overení mesačne a 2 používatelia.", "AML overenie nad limit 2,90 € za každé overenie.");
    addonWhy();
    return { plan: "aml", title: `Balík AML ${aml <= 5 ? 5 : 20}${watch || retro ? " + doplnky" : ""}`, monthly, href: `/objednat?balik=aml-${aml <= 5 ? 5 : 20}${q}`, why, oneOffCost };
  }
  let plan: Advice["plan"] = "start";
  let variant = 10;
  if (partners > 75 || bulk || users > 3) plan = "pro";
  else if (partners > 50 || users === 3) plan = "plus";
  else if (partners > 25) variant = 50;
  else if (partners > 10) variant = 25;
  if (partners > 100 || users > 5 || ((plan === "pro" || plan === "plus") && aml > 20)) plan = "premium";
  if (plan === "start" && aml > 20) plan = "premium";
  const start: Record<number, number> = { 10: 39, 25: 79, 50: 129 };
  // Štart s doplnkami za cenu Balíka Plus alebo viac → Plus (Strážca aj spätné preverenie v cene)
  if (plan === "start" && start[variant] + extras >= PLUS) plan = "plus";
  let monthly = plan === "start" ? r2(start[variant] + extras) : plan === "plus" ? PLUS : plan === "pro" ? PRO : 499;
  const addon = (plan === "start" || plan === "plus" || plan === "pro") && aml > 0;
  if (addon) monthly = r2(monthly + 39);
  if (plan === "start") { why.push(`${variant} preverení mesačne, 2 používatelia, protokol s pečaťou a databáza preverení.`); addonWhy(); }
  if (plan === "plus") {
    why.push("75 preverení mesačne a 3 používatelia; Strážca (do 50 partnerov) a spätné preverenie v cene.");
    if (users === 3 && partners <= 50) why.push("Balík Štart má 2 používateľov – pre 3 je Balík Plus.");
  }
  if (plan === "pro") {
    why.push("100 preverení mesačne a 5 používateľov; Strážca, spätné preverenie a hromadné preverenie z Excelu v cene.");
    if (users > 3) why.push(`Balík Plus má 3 používateľov – pre ${users === 5 ? "4 – 5" : users} treba Balík Pro.`);
    else if (bulk) why.push("Hromadné preverenie zoznamu z Excelu je v Balíku Pro a Premium.");
  }
  if (plan === "premium") why.push("Neobmedzené preverenia, AML v cene, Strážca, spätné preverenie, 10 používateľov a jedno školenie ročne.", "Konečnú cenu určíme podľa vašich požiadaviek – pripravíme ponuku.");
  if (addon) why.push(`Cena ${eur(monthly)} už zahŕňa AML k balíku: ${eur(r2(monthly - 39))} balík${plan === "start" && extras ? " s doplnkami" : ""} + 39 € AML (20 AML overení mesačne)${aml > 20 ? "; nad 20 overení 2,90 € za každé overenie" : ""}.`);
  const href = plan === "start" ? `/objednat?plan=start&variant=${variant}${addon ? "&aml=1" : ""}${q}` : plan === "plus" || plan === "pro" ? `/objednat?plan=${plan}${addon ? "&aml=1" : ""}` : "/objednat?plan=premium";
  const title = plan === "start" ? `Balík Štart ${variant}${addon ? " + AML" : ""}${watch || retro ? " + doplnky" : ""}` : plan === "plus" ? `Balík Plus${addon ? " + AML" : ""}` : plan === "pro" ? `Balík Pro${addon ? " + AML" : ""}` : "Balík Premium";
  return { plan, title, monthly, from: plan === "premium", href, why, oneOffCost };
}
