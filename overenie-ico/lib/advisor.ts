/**
 * Odporúčanie balíka podľa počtu preverení a AML overení mesačne, počtu používateľov a potreby Strážcu / Excelu
 * (ceny z app/components/site/pricing.ts – schválené 27. 12. 2026). Čistá funkcia – použitá na stránke Cenník a v teste.
 */
export interface AdvisorInput { partners: number; aml: number; users: number; watch: boolean }
export interface Advice { plan: "jednorazove" | "start" | "pro" | "premium" | "aml"; title: string; monthly: number; from?: boolean; href: string; why: string[]; oneOffCost: number }

const ONE = { partner: 14.9, aml: 9.9 };

export function advise(i: AdvisorInput): Advice {
  const partners = Math.max(0, Math.round(i.partners));
  const aml = Math.max(0, Math.round(i.aml));
  const users = Math.max(1, Math.round(i.users));
  const oneOffCost = Math.round((partners * ONE.partner + aml * ONE.aml) * 100) / 100;
  const why: string[] = [];
  // málo overení a jeden používateľ – jednorazovo
  if (partners + aml <= 2 && users === 1 && !i.watch) {
    return { plan: "jednorazove", title: "Jednorazové overenia", monthly: oneOffCost, href: aml && !partners ? "/objednat?druh=aml" : "/objednat?druh=partner", why: ["Pri jednom-dvoch overeniach mesačne je jednorazová platba lacnejšia ako balík.", "Bez zmluvy – protokol s pečaťou dostanete e-mailom."], oneOffCost };
  }
  // len AML (povinná osoba bez preverovania partnerov)
  if (!partners && !i.watch) {
    if (aml <= 5 && users <= 2) return { plan: "aml", title: "AML 5", monthly: 29, href: "/objednat?balik=aml-5", why: ["5 AML overení mesačne a 2 používatelia.", "Záznam na 5 rokov, evidencia hlásení a školení."], oneOffCost };
    if (aml <= 20 && users <= 2) return { plan: "aml", title: "AML 20", monthly: 49, href: "/objednat?balik=aml-20", why: ["20 AML overení mesačne a 2 používatelia.", `Overenie nad limit 2,90 € za každé overenie.`], oneOffCost };
  }
  let plan: Advice["plan"] = "start";
  let variant = 10;
  if (partners > 50 || i.watch || users > 2) plan = "pro";
  else if (partners > 25) variant = 50;
  else if (partners > 10) variant = 25;
  if (partners > 100 || users > 5 || (plan === "pro" && aml > 20)) plan = "premium";
  if (plan === "start" && aml > 20) plan = "premium";
  const start: Record<number, number> = { 10: 39, 25: 79, 50: 129 };
  let monthly = plan === "start" ? start[variant] : plan === "pro" ? 249 : 449;
  const addon = (plan === "start" || plan === "pro") && aml > 0;
  if (addon) monthly += 39;
  if (plan === "start") why.push(`${variant} preverení mesačne, 2 používatelia, protokol s pečaťou a databáza preverení.`);
  if (plan === "pro") {
    why.push("100 preverení mesačne a 5 používateľov.");
    if (i.watch) why.push("Strážca denne sleduje stálych partnerov (dlžníci, sankcie) a hromadné preverenie z Excelu.");
    if (users > 2) why.push(`Štart má 2 používateľov – pre ${users} treba Pro.`);
  }
  if (plan === "premium") why.push("Neobmedzené preverenia, AML v cene, 10 používateľov a jedno školenie ročne.");
  if (addon) why.push(`AML k balíku (+39 € mesačne, 20 AML overení)${aml > 20 ? " – nad 20 overení 2,90 € za každé overenie" : ""}.`);
  if (oneOffCost > monthly) why.push(`Jednorazovo by ste zaplatili ${oneOffCost.toLocaleString("sk-SK", { minimumFractionDigits: 2 })} € mesačne.`);
  const href = plan === "start" ? `/objednat?plan=start&variant=${variant}${addon ? "&aml=1" : ""}` : plan === "pro" ? `/objednat?plan=pro${addon ? "&aml=1" : ""}` : "/objednat?plan=premium";
  const title = plan === "start" ? `Štart ${variant}${addon ? " + AML" : ""}` : plan === "pro" ? `Pro${addon ? " + AML" : ""}` : "Premium";
  return { plan, title, monthly, from: plan === "premium", href, why, oneOffCost };
}
