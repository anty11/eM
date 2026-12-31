/** Výsledok jednej kontroly (jeden register / zdroj). */
export type CheckStatus =
  | "ok" // overené, bez negatívneho záznamu
  | "warning" // overené, zistené riziko strednej závažnosti
  | "critical" // overené, zistený závažný negatívny záznam
  | "info" // informatívny údaj bez hodnotenia
  | "manual" // nie je možné overiť automaticky – treba manuálne overenie
  | "error" // zdroj nedostupný / chyba
  | "pending"; // práve sa overuje (priebežné zobrazenie)

export type Severity = "critical" | "warning" | "info" | "positive";

export interface Finding {
  severity: Severity;
  text: string;
  /** Body, ktoré sa odpočítajú (kladné) alebo pripočítajú (záporné) od skóre 100. */
  penalty: number;
  /** Odporúčaná otázka na partnera – odpoveď zaznamená poverený zamestnanec do protokolu (napr. dôvod chýbajúcej závierky). */
  ask?: string;
  /** Zistenie nedovolí verdikt „Odporúčame“ – najlepšie „S výhradou“ (napr. chýbajúca závierka), aj keď by skóre stačilo. */
  cap?: "caution";
}

/** Jeden dopyt do zdroja – podľa čoho, akou hodnotou, koľko záznamov zdroj vrátil a koľko sa zhodovalo. */
export interface SearchQuery {
  /** podľa čoho: „IČO“, „obchodné meno“, „priezvisko štatutára“ … */
  by: string;
  value: string;
  /** adresa dopytu (bez kľúčov) – dá sa zopakovať a overiť */
  url?: string;
  /** koľko záznamov zdroj na dopyt vrátil (null = zdroj počet neuvádza) */
  returned: number | null;
  /** koľko z nich zodpovedalo preverovanému subjektu */
  matched: number;
  note?: string;
}

/**
 * Záznam vyhľadávania v zdroji – do protokolu: čo sa prehľadalo, ako, koľko záznamov a podľa akého pravidla sa rozhodlo.
 * Bez neho by „nenájdené“ nebolo preskúmateľné (podnet 10/2026: chybné nastavenie zdroja sa prejavilo len ako „nie je v zozname“).
 */
export interface SearchLog {
  /** zdroj a zoznam (dataset) */
  dataset: string;
  queries: SearchQuery[];
  /** pravidlo zhody slovami (napr. „zhoda IČO“, „celé obchodné meno vrátane právnej formy“) */
  rule: string;
  /** veľkosť zoznamu, ak ju zdroj uvádza */
  total?: number | null;
  /** stav zoznamu k (dátum aktualizácie), ak ho zdroj uvádza */
  asOf?: string;
  /** ukážka vrátených záznamov, ktoré sa NEzhodovali – na kontrolu, či hľadanie mieri správne */
  sample?: string[];
}

export interface CheckResult {
  id: string;
  category: CategoryId;
  name: string;
  source: string;
  sourceUrl: string;
  /** Odkaz na overenie konkrétneho subjektu priamo v zdroji. */
  verifyUrl?: string;
  status: CheckStatus;
  summary: string;
  /** Poznámka k rozsahu zdroja (čo zdroj nepokrýva) – zobrazí sa malým pod protokolom s odkazom pri kontrole, nie v súhrne. */
  note?: string;
  findings: Finding[];
  data?: Record<string, unknown>;
  checkedAt: string;
  durationMs: number;
  automated: boolean;
  /** Len odkaz na ručné overenie mimo počtu zdrojov a mimo skóre (ÚVO – zákaz účasti vo verejnom obstarávaní). */
  offCount?: boolean;
  /** Výsledok z vyrovnávacej pamäte servera (čas uloženia) – registre sa menia nanajvýš denne, opakované preverenia ich nezaťažujú. */
  cachedAt?: string;
  /** Výsledok je ZÁLOHA – posledný úspešný výsledok registra (čas, za ktorý ručí, a prečo register teraz neodpovedal), `lib/backup.ts`. */
  backup?: { at: string; reason: string; /** „firmapi“ = platená databáza (FirmAPI.sk), inak náš posledný úspešný výsledok */ source?: string };
  /** Vyplnené, ak výsledok pochádza zo záložného AI vyhľadávania. */
  ai?: {
    provider: string;
    model: string;
    at: string;
    evidence: { url: string; quote?: string }[];
    rawResult?: string;
    rejected?: string;
    usage?: unknown;
    /** browser = agent s prehliadačom na serveri (vyplnil formulár), web = webové vyhľadávanie/načítanie stránok */
    mode?: "browser" | "web";
    /** Počet krokov agenta a stručný záznam akcií (otvoriť / vyplniť / kliknúť) */
    steps?: number;
    trace?: string[];
    note?: string;
  };
  /** Ako sa v zdroji hľadalo (dopyty, počty záznamov, pravidlo zhody) – zobrazí sa pri kontrole aj v protokole. */
  search?: SearchLog[];
  /** Vyplnené, ak výsledok určil poverený zamestnanec manuálne (s prípadnou poznámkou, čo zistil). */
  manual?: { answer: "clean" | "found"; note?: string };
}

export type CategoryId =
  | "register"
  | "aml"
  | "tax"
  | "insurance"
  | "insolvency"
  | "financials"
  | "public"
  | "media"
  | "deal";

export const CATEGORIES: Record<CategoryId, string> = {
  register: "Obchodný register a identifikácia",
  aml: "Sankcie, PEP a kriminálne záznamy (AML)",
  tax: "Dane a DPH",
  insurance: "Sociálna a zdravotné poisťovne",
  insolvency: "Konkurz, exekúcie, súdy a odsúdenia",
  financials: "Účtovné závierky a hospodárenie",
  public: "Verejný sektor",
  media: "Médiá a internet",
  deal: "Údaje o obchode a indikátory rizika",
};

/** Osoba z registra (štatutár, spoločník). Meno a priezvisko zvlášť a bydlisko slúžia na hľadanie jej ďalších firiem a odlíšenie menovcov. */
export interface Person {
  name: string;
  role: string;
  since?: string;
  /** krstné meno / priezvisko z RPO (personName.givenNames / familyNames) – ak register uvádza */
  given?: string;
  family?: string;
  /** bydlisko (obec, prípadne ulica) z RPO – na porovnanie s inými zápismi tej istej osoby */
  residence?: string;
  /** zápis je právnická osoba (materská firma), nie človek */
  entity?: boolean;
}

export interface CompanyProfile {
  /** Názov a sídlo z Registra účtovných závierok – záloha, keď Register právnických osôb neodpovie včas */
  ruzName?: string;
  ruzAddress?: string;
  ico: string;
  dic?: string;
  icDph?: string;
  name?: string;
  formerNames?: string[];
  address?: string;
  legalForm?: string;
  established?: string;
  terminated?: string;
  registrationOffice?: string;
  registrationNumber?: string;
  mainActivity?: string;
  statutory?: Person[];
  /** Bývalí štatutári (zápis skončil v posledných 3 rokoch) – register diskvalifikácií, médiá; zmena tesne pred obchodom. */
  formerStatutory?: (Person & { until?: string })[];
  equity?: number;
  activities?: string[];
  /** spoločníci; `share` = podiel na základnom imaní v % (z vkladov, ak ich register uvádza), `ico` = IČO spoločníka – právnickej osoby */
  owners?: (Person & { country?: string; share?: number; ico?: string })[];
  lastOwnershipChange?: string;
  lastStatutoryChange?: string;
  /** Konanie menom spoločnosti (spôsob konania štatutárov) – RPO `authorizations`, inak výpis ORSR „Konanie menom spoločnosti“ */
  acting?: string;
  /** prokuristi a spôsob konania prokuristov (RPO zainteresované osoby „prokurista“, inak ORSR „Prokúra“) */
  procurators?: { name: string; since?: string }[];
  procuraActing?: string;
  /** odkiaľ je spôsob konania: "RPO" | "ORSR" */
  actingSource?: string;
  /** IČO sa v Registri právnických osôb nenašlo – ostatné kontroly sa nevykonávajú. */
  notFound?: boolean;
}

export type VerdictLevel = "recommended" | "caution" | "not_recommended";

export interface Verdict {
  level: VerdictLevel;
  label: string;
  score: number;
  reasons: string[];
  preliminary: boolean;
  pendingManual: number;
}

/** Odpoveď na jednu z kľúčových otázok (prehľad na začiatku protokolu). */
export interface KeyFact {
  id: string;
  question: string;
  answer: string;
  /** good = v poriadku, bad = riziko, warn = pozor, neutral = informácia, unknown = nezistené */
  tone: "good" | "bad" | "warn" | "neutral" | "unknown";
  source?: string;
}

export interface ScanReport {
  scanId: string;
  ico: string;
  scannedAt: string;
  profile: CompanyProfile;
  checks: CheckResult[];
  verdict: Verdict;
  appVersion: string;
  keyFacts: KeyFact[];
  /** IČO nebolo nájdené v registri – preverenie sa skončilo pri obchodnom registri. */
  notFound?: boolean;
  /** CZ = česká firma preverená podľa českých registrov (ARES, MF ČR, ISIR) */
  country?: "CZ";
  /** Spojenie sa prerušilo pred koncom preverenia – nedokončené zdroje sú označené ako nedostupné. */
  incomplete?: boolean;
  /** Spätné preverenie: rozhodný dátum začiatku spolupráce (protokol je vyhotovený dnes, k tomuto dátumu uvádza, čo bolo zistiteľné). */
  asOf?: string;
  /** Kto preverenie spustil – len meno povereného zamestnanca, bez e-mailu (doplní API; e-mail ostáva v audite). */
  scannedBy?: string;
  /** Názov firmy, ktorá preverenie vykonala (do hlavičky protokolu) */
  orgName?: string;
  /** Dostupnosť záložného AI vyhľadávania (doplní API). */
  ai?: { available: boolean; auto?: boolean; noApiSources?: boolean; provider?: string };
}

/** Kontext zdieľaný medzi kontrolami (výstup RPO / RÚZ pre ďalšie kroky). */
export interface Ctx {
  ico: string;
  profile: CompanyProfile;
  /** Splnené po dokončení identifikácie (RPO) – ostatné kontroly naň čakajú len ak potrebujú meno/vek. */
  rpoDone?: Promise<unknown>;
  /** Výsledok Registra účtovných závierok (daň z príjmov z výkazu, uložené závierky) – pre daňové kontroly. */
  ruzDone?: Promise<CheckResult | null>;
  /** Samostatné AML overenie: presný zoznam mien na porovnanie (inak sa zostaví z profilu subjektu). */
  amlSubjects?: { name: string; kind: "P" | "E"; roles: string[]; dob?: string }[];
  /** Výsledok RPVS (koneční užívatelia výhod) – pre AML overenie osôb. */
  rpvsDone?: Promise<CheckResult | undefined>;
  /** Splnené, keď je známe DIČ (z RÚZ) alebo je jasné, že nie je. */
  dicReady?: Promise<unknown>;
  /** Interné: vyriešenie dicReady. */
  resolveDic?: () => void;
  /** Rozhodný dátum existujúcej spolupráce (YYYY-MM-DD) – zdroje doplnia, čo bolo k tomuto dňu zistiteľné (spätné preverenie, len verzia Rozšírené). */
  asOf?: string;
  /** Interné: jedno záložné volanie platenej databázy (FirmAPI) na preverenie – zdieľajú ho všetky zlyhané zdroje. */
  paidFallback?: Promise<unknown>;
}
