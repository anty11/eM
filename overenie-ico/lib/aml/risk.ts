/**
 * Hodnotenie rizika klienta pri AML overení (zákon č. 297/2008 Z. z. – § 10 základná, § 11 zjednodušená, § 12 zvýšená
 * starostlivosť; od 10. 7. 2027 nariadenie (EÚ) 2024/1624 – AMLR). Čistá funkcia bez závislostí (server aj prehliadač):
 * server ju prepočíta pri uložení záznamu, aby výsledok nezávisel od prehliadača.
 */

export type CountryRisk = "sk" | "eu" | "third" | "high";
export type BusinessType = "standard" | "real_estate" | "crypto" | "cash_intensive" | "trust_or_shell" | "other_high";

export interface AmlAnswers {
  /** účel a zamýšľaná povaha obchodného vzťahu (§ 10 ods. 1 písm. c) */
  purpose: string;
  businessType: BusinessType;
  /** predpokladaná hodnota obchodu / ročný objem v € */
  value?: number;
  /** platba v hotovosti 10 000 € a viac */
  cash: boolean;
  /** krajina sídla / pobytu klienta */
  country: CountryRisk;
  /** klient (zástupca) bol pri identifikácii fyzicky prítomný alebo sa identifikoval eID / kvalifikovaným certifikátom */
  faceToFace: boolean;
  /** čestné vyhlásenie klienta o PEP (aj rodinný príslušník alebo blízka osoba) */
  pepDeclared: "no" | "pep" | "family" | "associate";
  /** pôvod finančných prostriedkov / majetku – povinné pri zvýšenej starostlivosti */
  sourceOfFunds?: string;
  /** koneční užívatelia výhod overení (vyhlásenie klienta porovnané s registrom) */
  kuvVerified: boolean;
  kuvNote?: string;
  /** vzťah: obchodný vzťah alebo príležitostný obchod (pri príležitostnom obchode je starostlivosť povinná od 15 000 €) */
  relation?: "business" | "occasional";
  /** osoba, ktorá za klienta koná (štatutár, splnomocnenec, zákonný zástupca; pri FO aj sám klient) – identifikácia a oprávnenie */
  acting?: {
    role: ActingRole; name?: string; dob?: string; idDocument?: string; /** platnosť dokladu totožnosti (YYYY-MM-DD) */ idValidUntil?: string; authority?: string;
    /** rodné číslo (§ 7 ods. 1 písm. a) – pri klientovi FO aj pri osobe, ktorá za klienta koná */ birthNumber?: string;
    /** rodné číslo nebolo pridelené (cudzinec) – stačí dátum narodenia */ noBirthNumber?: boolean;
  };
  /** klient – fyzická osoba je podnikateľ: miesto podnikania, skutočné miesto výkonu činnosti, IČO, register (§ 7 ods. 1 písm. a) */
  entrepreneur?: { on: boolean; ico?: string; address?: string; realAddress?: string; register?: string };
  /** klient – právnická osoba: adresa skutočného miesta výkonu podnikateľskej činnosti, ak je iná ako sídlo (§ 7 ods. 1 písm. b) */
  realAddress?: string;
  /** spôsob overenia identifikácie (§ 8) – nahrádza `faceToFace`, ak je vyplnený */
  idMethod?: IdMethod;
  /** koná klient vo vlastnom mene? ak nie, v mene koho (tú osobu treba identifikovať a overiť tiež) */
  ownBehalf?: "yes" | "no";
  onBehalfOf?: string;
  /** druh pôvodu prostriedkov a podporný doklad (pri zvýšenej starostlivosti povinné) */
  fundsType?: FundsType;
  fundsEvidence?: string;
  fundsVerified?: boolean;
  /** súhlas štatutárneho orgánu so vznikom / pokračovaním vzťahu pri zvýšenej starostlivosti (§ 12) */
  approval?: { name?: string; date?: string };
  /** zjednodušená starostlivosť (§ 11) – len pri nízkom riziku a s odôvodnením */
  simplified?: { on: boolean; reason?: string };
  /** starostlivosť nemožno vykonať v požadovanom rozsahu (§ 15) – obchodný vzťah nevznikne / skončí; posúdenie neobvyklej obchodnej operácie */
  refusal?: { reason: string; unusualAssessed?: boolean; unusualNote?: string };
  /** stav dokladov do spisu (`lib/aml/docs.ts`) */
  docs?: Record<string, { status: "on_file" | "uploaded" | "missing" | "not_needed"; note?: string; files?: { name: string; type: string; size: number; sha256: string; pathname: string; uploadedAt: string; by: string }[] }>;
}

export type ActingRole = "client" | "statutory" | "proxy" | "legal_rep";
export type IdMethod = "physical" | "kep" | "eid" | "remote" | "none";
export type FundsType = "employment" | "business" | "property_sale" | "inheritance" | "loan" | "savings" | "other";

export const ACTING_LABEL: Record<ActingRole, string> = {
  client: "klient koná sám (fyzická osoba)",
  statutory: "štatutárny orgán (konateľ, predstavenstvo …)",
  proxy: "splnomocnenec (na základe plnej moci)",
  legal_rep: "zákonný zástupca",
};
export const ID_METHOD_LABEL: Record<IdMethod, string> = {
  physical: "fyzická prítomnosť – doklad totožnosti (OP, pas)",
  kep: "kvalifikovaný elektronický podpis (považuje sa za fyzickú prítomnosť)",
  eid: "občiansky preukaz s čipom (eID) / eDoklady",
  remote: "na diaľku iným spôsobom (kópia dokladu, videohovor …)",
  none: "totožnosť zatiaľ neoverená",
};
export const FUNDS_LABEL: Record<FundsType, { label: string; evidence: string }> = {
  employment: { label: "príjem zo zamestnania", evidence: "potvrdenie o príjme, výplatná páska" },
  business: { label: "podnikateľská činnosť", evidence: "účtovná závierka, daňové priznanie, faktúry" },
  property_sale: { label: "predaj nehnuteľnosti alebo majetku", evidence: "kúpna zmluva, doklad o úhrade" },
  inheritance: { label: "dedičstvo alebo dar", evidence: "uznesenie o dedičstve, darovacia zmluva" },
  loan: { label: "pôžička alebo úver", evidence: "zmluva o pôžičke / úvere, prípadne doklad o pôvode prostriedkov veriteľa" },
  savings: { label: "úspory", evidence: "výpis z účtu, doklady o pôvode úspor" },
  other: { label: "iný pôvod", evidence: "doklad podľa povahy prostriedkov" },
};

export interface ScreeningSummary {
  /** silná zhoda so sankčným zoznamom (meno + dátum narodenia / názov subjektu) */
  sanctionStrong: number;
  /** možné zhody len podľa mena – každú treba posúdiť */
  sanctionPossible: number;
  /** z nich posúdené ako menovec */
  sanctionCleared: number;
  /** z nich potvrdené */
  sanctionConfirmed: number;
  /** zhody s PEP (z vlastného zoznamu) a potvrdené zamestnancom */
  pepMatches: number;
  pepConfirmed: number;
  /** sankčné zoznamy nie sú úplné (napr. výpadok zoznamu EÚ bez zálohy) */
  incomplete?: boolean;
  /** negatívne správy v médiách (adverse media): nájdené, posúdené ako netýkajúce sa klienta, potvrdené */
  mediaHits?: number;
  mediaCleared?: number;
  mediaConfirmed?: number;
  /** subjekt (PO) – zložitá štruktúra: spoločník je právnická osoba alebo zahraničná osoba */
  complexOwnership?: boolean;
  /** subjekt vznikol pred menej ako 12 mesiacmi */
  youngCompany?: boolean;
  /** spoločníci / KUV z vysokorizikovej tretej krajiny (zoznam EÚ) – názvy krajín */
  highRiskOwners?: string[];
  /** klient (PO) – IČO / meno; nastaví server, aby vedel, či ide o fyzickú osobu */
  clientType?: "PO" | "FO";
}

export type RiskLevel = "forbidden" | "pending" | "high" | "medium" | "low";

export interface RiskFactor {
  level: "forbidden" | "pending" | "high" | "medium";
  text: string;
}

export interface RiskResult {
  level: RiskLevel;
  label: string;
  care: string;
  decision: string;
  factors: RiskFactor[];
  /** najneskorší termín ďalšieho preverenia (ISO dátum) */
  nextReview?: string;
  /** chýbajúce povinné údaje dotazníka */
  missing: string[];
}

export const BUSINESS_LABEL: Record<BusinessType, string> = {
  standard: "bežný obchod / služba",
  real_estate: "nehnuteľnosti",
  crypto: "virtuálne aktíva (kryptomeny)",
  cash_intensive: "obchod s vysokým podielom hotovosti",
  trust_or_shell: "zverenecký fond, schránková alebo účelová spoločnosť",
  other_high: "iný rizikový predmet (zbrane, drahé kovy, hazard …)",
};

export const COUNTRY_LABEL: Record<CountryRisk, string> = {
  sk: "Slovensko",
  eu: "iný štát EÚ / EHP",
  third: "tretia krajina (mimo EÚ, nie na zozname vysokorizikových)",
  high: "vysokoriziková tretia krajina (zoznam EÚ)",
};

/**
 * Vysokorizikové tretie krajiny podľa delegovaného nariadenia Komisie (EÚ) 2016/1675 v znení delegovaných nariadení (EÚ) 2026/46
 * a 2026/83 – účinné od 29. 1. 2026 (pribudli Bolívia, Britské Panenské ostrovy a Rusko; vypadli Burkina Faso, Mali, Mozambik,
 * Nigéria, Južná Afrika a Tanzánia). Zoznam sa mení po zasadnutiach FATF (február, jún, október) – pri zmene aktualizovať tu
 * a dátum v `HIGH_RISK_AS_OF`. `en` / `iso` slúžia na rozpoznanie krajiny spoločníka z registra.
 */
export const HIGH_RISK_AS_OF = "29. 1. 2026";
export const HIGH_RISK_LIST: { sk: string; en: string[]; iso: string }[] = [
  { sk: "Afganistan", en: ["afghanistan"], iso: "AF" },
  { sk: "Alžírsko", en: ["algeria", "alzir"], iso: "DZ" },
  { sk: "Angola", en: ["angola"], iso: "AO" },
  { sk: "Bolívia", en: ["bolivia"], iso: "BO" },
  { sk: "Britské Panenské ostrovy", en: ["british virgin islands", "virgin islands (british)", "panenske ostrovy"], iso: "VG" },
  { sk: "Haiti", en: ["haiti"], iso: "HT" },
  { sk: "Irán", en: ["iran"], iso: "IR" },
  { sk: "Jemen", en: ["yemen", "jemen"], iso: "YE" },
  { sk: "Južný Sudán", en: ["south sudan", "juzny sudan"], iso: "SS" },
  { sk: "Kamerun", en: ["cameroon", "kamerun"], iso: "CM" },
  { sk: "Keňa", en: ["kenya", "kena"], iso: "KE" },
  { sk: "Kongo (KDR)", en: ["democratic republic of the congo", "congo, democratic", "konzska demokraticka", "kongo (kdr)"], iso: "CD" },
  { sk: "KĽDR (Severná Kórea)", en: ["north korea", "korea, democratic", "democratic people", "kldr", "severna korea"], iso: "KP" },
  { sk: "Laos", en: ["laos", "lao people"], iso: "LA" },
  { sk: "Libanon", en: ["lebanon", "libanon"], iso: "LB" },
  { sk: "Monako", en: ["monaco", "monako"], iso: "MC" },
  { sk: "Mjanmarsko", en: ["myanmar", "mjanmar", "burma"], iso: "MM" },
  { sk: "Namíbia", en: ["namibia"], iso: "NA" },
  { sk: "Nepál", en: ["nepal"], iso: "NP" },
  { sk: "Pobrežie Slonoviny", en: ["cote d'ivoire", "cote d’ivoire", "ivory coast", "pobrezie slonoviny"], iso: "CI" },
  { sk: "Rusko", en: ["russia", "russian federation", "rusko", "ruska federacia"], iso: "RU" },
  { sk: "Sýria", en: ["syria", "syrian", "syria"], iso: "SY" },
  { sk: "Trinidad a Tobago", en: ["trinidad"], iso: "TT" },
  { sk: "Vanuatu", en: ["vanuatu"], iso: "VU" },
  { sk: "Venezuela", en: ["venezuela"], iso: "VE" },
  { sk: "Vietnam", en: ["vietnam", "viet nam"], iso: "VN" },
];
export const HIGH_RISK_COUNTRIES = HIGH_RISK_LIST.map((c) => c.sk);

/** FATF k 30. 10. 2026 – čierny zoznam (výzva na protiopatrenia / zvýšenú starostlivosť) a sivý zoznam (zvýšené monitorovanie). */
export const FATF_AS_OF = "30. 10. 2026";
export const FATF_BLACK = ["KĽDR (Severná Kórea)", "Irán", "Mjanmarsko"];
export const FATF_GREY = ["Angola", "Bolívia", "Bosna a Hercegovina", "Britské Panenské ostrovy", "Haiti", "Irak", "Jemen", "Južný Sudán", "Kamerun", "Keňa", "Kuvajt", "Laos", "Libanon", "Nepál", "Papua-Nová Guinea", "Sýria", "Venezuela", "Vietnam"];

const foldTxt = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
/** Krajina (text alebo ISO kód z registra) → názov vysokorizikovej krajiny podľa zoznamu EÚ, alebo null. */
export function highRiskCountry(country?: string | null): string | null {
  if (!country) return null;
  const c = foldTxt(String(country));
  if (!c) return null;
  for (const h of HIGH_RISK_LIST) {
    if (c === h.iso.toLowerCase() || c === foldTxt(h.sk) || h.en.some((e) => new RegExp(`(^|[^a-z])${foldTxt(e).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(c))) return h.sk;
  }
  return null;
}

const LABELS: Record<RiskLevel, string> = {
  forbidden: "ZÁKAZ – obchod neuzatvárať",
  pending: "NEDOKONČENÉ – treba posúdiť zhody alebo doplniť údaje",
  high: "VYSOKÉ RIZIKO – zvýšená starostlivosť",
  medium: "STREDNÉ RIZIKO – základná starostlivosť",
  low: "NÍZKE RIZIKO",
};

function addMonths(iso: string, m: number): string {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + m);
  return d.toISOString().slice(0, 10);
}

export function evaluateRisk(a: AmlAnswers, s: ScreeningSummary, at = new Date().toISOString()): RiskResult {
  const f: RiskFactor[] = [];
  const missing: string[] = [];
  if (!a.purpose?.trim()) missing.push("účel a povaha obchodného vzťahu");

  if (s.sanctionStrong || s.sanctionConfirmed)
    f.push({ level: "forbidden", text: `Zhoda so sankčným zoznamom (${s.sanctionStrong + s.sanctionConfirmed}) – zákaz sprístupniť prostriedky a uzavrieť obchod; zvážte hlásenie neobvyklej obchodnej operácie (§ 17) a postup podľa zákona č. 289/2016 Z. z.` });
  const open = s.sanctionPossible - s.sanctionCleared - s.sanctionConfirmed;
  if (open > 0) f.push({ level: "pending", text: `Možné zhody so sankčným zoznamom len podľa mena (${open}) – posúďte, či ide o tú istú osobu` });
  if (s.incomplete) f.push({ level: "medium", text: "Sankčné zoznamy neboli úplné (výpadok zdroja) – overte manuálne (sanctionsmap.eu)" });

  const pep = a.pepDeclared !== "no" || s.pepConfirmed > 0;
  if (pep) f.push({ level: "high", text: `Politicky exponovaná osoba${a.pepDeclared === "family" ? " – rodinný príslušník" : a.pepDeclared === "associate" ? " – blízka osoba" : ""}${s.pepConfirmed ? " (potvrdené zo zoznamu PEP)" : " (vyhlásenie klienta)"} – zvýšená starostlivosť, súhlas štatutárneho orgánu, pôvod prostriedkov (§ 12 ods. 2 písm. c)` });
  else if (s.pepMatches > s.pepConfirmed && s.pepMatches) f.push({ level: "medium", text: `Možná zhoda so zoznamom PEP (${s.pepMatches - s.pepConfirmed}) – klient vyhlásil, že nie je PEP; porovnajte totožnosť` });
  const mediaOpen = (s.mediaHits || 0) - (s.mediaCleared || 0) - (s.mediaConfirmed || 0);
  if (s.mediaConfirmed) f.push({ level: "high", text: `Negatívne správy o klientovi alebo jeho osobách potvrdené (${s.mediaConfirmed}) – zvýšená starostlivosť, preverte okolnosti a pôvod prostriedkov` });
  else if (mediaOpen > 0) f.push({ level: "medium", text: `Negatívne správy v médiách (${mediaOpen}) – posúďte, či sa týkajú klienta (možní menovci)` });
  if (a.country === "high") f.push({ level: "high", text: "Klient zo vysokorizikovej tretej krajiny (zoznam EÚ) – zvýšená starostlivosť (§ 12 ods. 2 písm. b)" });
  else if (a.country === "third") f.push({ level: "medium", text: "Klient z tretej krajiny mimo EÚ / EHP" });
  if (!a.kuvVerified) f.push({ level: "high", text: "Koneční užívatelia výhod nie sú overení – bez ich identifikácie obchod neuzatvárať (§ 15)" });
  if (a.businessType === "trust_or_shell" || a.businessType === "crypto") f.push({ level: "high", text: `Rizikový predmet obchodu: ${BUSINESS_LABEL[a.businessType]}` });
  else if (a.businessType !== "standard") f.push({ level: "medium", text: `Rizikový predmet obchodu: ${BUSINESS_LABEL[a.businessType]}` });
  if (a.cash) f.push({ level: "medium", text: "Platba v hotovosti 10 000 € a viac (od 10. 7. 2027 limit hotovosti podľa AMLR)" });
  if (a.refusal?.reason?.trim())
    f.push({ level: "forbidden", text: `Starostlivosť nemožno vykonať v požadovanom rozsahu (${a.refusal.reason.trim()}) – obchodný vzťah neuzatvoriť alebo ukončiť, obchod nevykonať (§ 15); ${a.refusal.unusualAssessed ? "posúdenie neobvyklej obchodnej operácie zaznamenané" : "posúďte, či nejde o neobvyklú obchodnú operáciu"}` });
  const today = at.slice(0, 10);
  if (a.acting?.idValidUntil && a.acting.idValidUntil < today) missing.push(`platný doklad totožnosti (uvedený doklad platil do ${a.acting.idValidUntil.split("-").reverse().join(". ")})`);
  const method: IdMethod | undefined = a.idMethod;
  if (method === "none") missing.push("overenie totožnosti (§ 8)");
  else if (method === "remote" || (!method && !a.faceToFace)) f.push({ level: "medium", text: "Identifikácia bez fyzickej prítomnosti (na diaľku) – overte doklady inak (eID, kvalifikovaný podpis, prevod z účtu v banke v EÚ); samotná kópia dokladu e-mailom nestačí" });
  // osoba, ktorá za klienta koná (§ 10 – identifikácia a overenie aj osoby konajúcej v mene klienta a jej oprávnenia)
  if (a.acting && !a.acting.birthNumber && !a.acting.noBirthNumber && (a.acting.role === "client" || a.acting.name?.trim()))
    missing.push(a.acting.role === "client" ? "rodné číslo klienta (alebo označenie, že nebolo pridelené)" : "rodné číslo osoby, ktorá za klienta koná (alebo označenie, že nebolo pridelené)");
  if (a.entrepreneur?.on && (!a.entrepreneur.ico?.trim() || !a.entrepreneur.address?.trim())) missing.push("IČO a miesto podnikania klienta – podnikateľa");
  if (a.acting) {
    if (a.acting.role !== "client" && !a.acting.name?.trim()) missing.push("meno osoby, ktorá za klienta koná");
    if ((a.acting.role === "proxy" || a.acting.role === "legal_rep") && !a.acting.authority?.trim()) missing.push("doklad o oprávnení konať za klienta (plná moc, rozhodnutie)");
    if (a.acting.role === "proxy") f.push({ level: "medium", text: "Za klienta koná splnomocnenec – identifikujte a overte aj splnomocnenca a rozsah plnej moci" });
  } else if (s.clientType === "PO") missing.push("osoba, ktorá za klienta koná");
  if (a.ownBehalf === "no") {
    f.push({ level: "high", text: `Klient nekoná vo vlastnom mene${a.onBehalfOf?.trim() ? ` (koná v mene: ${a.onBehalfOf.trim()})` : ""} – identifikujte a overte aj osobu, v mene ktorej koná, a prečo` });
    if (!a.onBehalfOf?.trim()) missing.push("v mene koho klient koná");
  }
  if (a.relation === "occasional" && typeof a.value === "number" && a.value >= 15_000) f.push({ level: "medium", text: "Príležitostný obchod v hodnote 15 000 € a viac – starostlivosť je povinná aj mimo obchodného vzťahu (§ 10)" });
  if (s.highRiskOwners?.length) f.push({ level: "high", text: `Spoločník alebo konečný užívateľ výhod z vysokorizikovej tretej krajiny (${s.highRiskOwners.join(", ")}) – zvýšená starostlivosť (§ 12)` });
  if (s.complexOwnership) f.push({ level: "medium", text: "Zložitá vlastnícka štruktúra (spoločník je právnická alebo zahraničná osoba)" });
  if (s.youngCompany) f.push({ level: "medium", text: "Subjekt vznikol pred menej ako 12 mesiacmi" });
  if (typeof a.value === "number" && a.value >= 1_000_000) f.push({ level: "medium", text: "Hodnota obchodu 1 000 000 € a viac" });

  const high = f.some((x) => x.level === "high");
  if (high && !a.sourceOfFunds?.trim() && !a.fundsType) missing.push("pôvod finančných prostriedkov (povinný pri zvýšenej starostlivosti)");
  if (high && a.fundsType && !a.fundsEvidence?.trim()) missing.push(`podporný doklad o pôvode prostriedkov (napr. ${FUNDS_LABEL[a.fundsType].evidence})`);
  if (high && !a.approval?.name?.trim()) missing.push("súhlas štatutárneho orgánu so vznikom / pokračovaním vzťahu (§ 12) – kto a kedy");

  const level: RiskLevel = f.some((x) => x.level === "forbidden") ? "forbidden" : f.some((x) => x.level === "pending") || missing.length ? "pending" : high ? "high" : f.some((x) => x.level === "medium") ? "medium" : "low";
  const care =
    level === "forbidden"
      ? "Obchodný vzťah nevznikne; zdokumentujte zistenie."
      : level === "high"
        ? "Zvýšená starostlivosť (§ 12): pôvod prostriedkov, súhlas štatutárneho orgánu, sústavné sledovanie vzťahu."
        : level === "medium"
          ? "Základná starostlivosť (§ 10): identifikácia, overenie, KUV, účel obchodu, sledovanie vzťahu."
          : level === "low"
            ? a.simplified?.on && a.simplified.reason?.trim()
              ? `Zjednodušená starostlivosť (§ 11) – odôvodnenie nízkeho rizika: ${a.simplified.reason.trim()}`
              : "Základná starostlivosť (§ 10); zjednodušenú (§ 11) možno uplatniť len pri splnení zákonných podmienok."
            : "Dokončite posúdenie zhôd a povinné údaje.";
  const decision =
    level === "forbidden" ? "Obchod NEUZATVÁRAŤ." : level === "pending" ? "Rozhodnutie zatiaľ nemožno urobiť." : level === "high" ? "Zákon pri vysokom riziku vyžaduje zvýšenú starostlivosť a súhlas štatutárneho orgánu; o obchode rozhoduje povinná osoba." : "Podľa zadaných údajov sa nenašla prekážka; o obchode rozhoduje povinná osoba.";
  const nextReview = level === "high" ? addMonths(at, 12) : level === "medium" ? addMonths(at, 36) : level === "low" ? addMonths(at, 60) : undefined;
  return { level, label: LABELS[level], care, decision, factors: f, nextReview, missing };
}
