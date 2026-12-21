/**
 * Hodnotenie rizika klienta pri AML preverení (zákon č. 297/2008 Z. z. – § 10 základná, § 11 zjednodušená, § 12 zvýšená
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
}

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
 * Vysokorizikové tretie krajiny podľa delegovaného nariadenia Komisie (EÚ) 2016/1675 v znení z roku 2025 – len pomôcka
 * pri výbere krajiny; zoznam sa mení, zamestnanec overí aktuálne znenie (EUR-Lex).
 */
export const HIGH_RISK_COUNTRIES = [
  "Afganistan", "Alžírsko", "Angola", "Burkina Faso", "Haiti", "Irán", "Jemen", "Južná Afrika", "Južný Sudán", "Kamerun", "Keňa",
  "Kongo (KDR)", "KĽDR (Severná Kórea)", "Laos", "Libanon", "Mali", "Monako", "Mozambik", "Mjanmarsko", "Namíbia", "Nepál",
  "Nigéria", "Pobrežie Slonoviny", "Sýria", "Tanzánia", "Trinidad a Tobago", "Vanuatu", "Venezuela", "Vietnam",
];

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
  if (!a.faceToFace) f.push({ level: "medium", text: "Identifikácia bez fyzickej prítomnosti (na diaľku) – overte doklady inak (eID, kvalifikovaný podpis, prevod z účtu v banke v EÚ)" });
  if (s.complexOwnership) f.push({ level: "medium", text: "Zložitá vlastnícka štruktúra (spoločník je právnická alebo zahraničná osoba)" });
  if (s.youngCompany) f.push({ level: "medium", text: "Subjekt vznikol pred menej ako 12 mesiacmi" });
  if (typeof a.value === "number" && a.value >= 1_000_000) f.push({ level: "medium", text: "Hodnota obchodu 1 000 000 € a viac" });

  const high = f.some((x) => x.level === "high");
  if (high && !a.sourceOfFunds?.trim()) missing.push("pôvod finančných prostriedkov (povinný pri zvýšenej starostlivosti)");

  const level: RiskLevel = f.some((x) => x.level === "forbidden") ? "forbidden" : f.some((x) => x.level === "pending") || missing.length ? "pending" : high ? "high" : f.some((x) => x.level === "medium") ? "medium" : "low";
  const care =
    level === "forbidden"
      ? "Obchodný vzťah nevznikne; zdokumentujte zistenie."
      : level === "high"
        ? "Zvýšená starostlivosť (§ 12): pôvod prostriedkov, súhlas štatutárneho orgánu, sústavné sledovanie vzťahu."
        : level === "medium"
          ? "Základná starostlivosť (§ 10): identifikácia, overenie, KUV, účel obchodu, sledovanie vzťahu."
          : level === "low"
            ? "Základná starostlivosť (§ 10); zjednodušenú (§ 11) možno uplatniť len pri splnení zákonných podmienok."
            : "Dokončite posúdenie zhôd a povinné údaje.";
  const decision =
    level === "forbidden" ? "Obchod NEUZATVÁRAŤ." : level === "pending" ? "Rozhodnutie zatiaľ nemožno urobiť." : level === "high" ? "Obchod možno uzavrieť len po splnení zvýšenej starostlivosti a so súhlasom štatutárneho orgánu." : "Obchod možno uzavrieť.";
  const nextReview = level === "high" ? addMonths(at, 12) : level === "medium" ? addMonths(at, 36) : level === "low" ? addMonths(at, 60) : undefined;
  return { level, label: LABELS[level], care, decision, factors: f, nextReview, missing };
}
