/**
 * AML preverenie mien cez externého poskytovateľa (sankcie, PEP, kriminálne záznamy). Poskytovateľ je vymeniteľný –
 * zvyšok aplikácie pracuje len s `AmlHit`. Dnes: dilisense (`lib/aml/dilisense.ts`, kľúč `DILISENSE_API_KEY`).
 */
export type AmlSourceType = "SANCTION" | "PEP" | "CRIMINAL" | "OTHER";

export interface AmlHit {
  /** meno v zázname poskytovateľa */
  name: string;
  aliases: string[];
  sourceType: AmlSourceType;
  /** identifikátor zoznamu u poskytovateľa (napr. us_department_of_treasury_sdn, dilisense_pep) */
  sourceId: string;
  entityType: "INDIVIDUAL" | "ENTITY" | "OTHER";
  pepType?: string;
  positions?: string[];
  /** dátumy narodenia normalizované na YYYY / YYYY-MM / YYYY-MM-DD */
  dob?: string[];
  citizenship?: string[];
  details?: string;
  /** dátum zaradenia do zoznamu (ISO), ak ho poskytovateľ uvádza */
  listedOn?: string;
}

export interface AmlQuery {
  name: string;
  kind: "P" | "E";
  /** dátum narodenia (YYYY-MM-DD), ak je známy – spresní zhodu osôb */
  dob?: string;
}

export interface AmlProvider {
  id: string;
  label: string;
  /** odkaz pre protokol (odkiaľ údaje pochádzajú) */
  url: string;
  screen(q: AmlQuery): Promise<{ hits: AmlHit[]; total: number; url: string }>;
}

/** Slovenský názov zoznamu podľa typu záznamu. */
export const SOURCE_LABEL: Record<AmlSourceType, string> = {
  SANCTION: "sankčný zoznam",
  PEP: "politicky exponovaná osoba",
  CRIMINAL: "kriminálny záznam / hľadaná osoba",
  OTHER: "iný záznam",
};

/** Čitateľný názov zoznamu z identifikátora poskytovateľa (us_department_of_treasury_sdn → „US Department Of Treasury Sdn“). */
export function sourceName(id: string): string {
  const known: Record<string, string> = {
    us_department_of_treasury_sdn: "OFAC SDN (USA)",
    eu_consolidated_financial_sanctions: "EÚ – konsolidovaný zoznam finančných sankcií",
    un_security_council_consolidated: "OSN – konsolidovaný zoznam Bezpečnostnej rady",
    uk_hm_treasury_consolidated: "UK – zoznam sankcií",
    dilisense_pep: "databáza PEP (dilisense)",
    EU: "EÚ – konsolidovaný zoznam finančných sankcií",
    UN: "OSN – konsolidovaný zoznam Bezpečnostnej rady",
    OFAC: "USA – OFAC SDN",
    UK: "UK – UK Sanctions List",
  };
  if (known[id]) return known[id];
  return id
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}
