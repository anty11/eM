import { FUNDS_LABEL, type AmlAnswers, type ScreeningSummary } from "./risk";

/**
 * Doklady do spisu klienta (AML) – zoznam sa skladá z odpovedí dotazníka a výsledku preverenia. Čistá funkcia (server aj prehliadač).
 * Stav každého dokladu zapíše zamestnanec (`AmlAnswers.docs`): v spise (papierovo / elektronicky mimo aplikácie), nahraté (po zapojení
 * úložiska), chýba, netreba (s dôvodom). Doklady, ktoré vytvorí aplikácia (výpis z registrov, vyhlásenie klienta na podpis), sú
 * označené `generated`. Chýbajúci povinný doklad nemení hodnotenie rizika – záznam je „dokumentácia neúplná“ (`docsMissing`).
 */
export type DocStatus = "on_file" | "uploaded" | "missing" | "not_needed";
export interface DocState {
  status: DocStatus;
  /** pri „netreba“ dôvod, inak poznámka (napr. kde je doklad uložený) */
  note?: string;
  /** nahraté súbory (Vercel Blob, `lib/aml/files.ts`) */
  files?: { name: string; type: string; size: number; sha256: string; pathname: string; uploadedAt: string; by: string }[];
}
export interface RequiredDoc {
  key: string;
  label: string;
  /** prečo sa doklad žiada (z ktorej odpovede vyplýva) */
  why: string;
  required: boolean;
  /** doklad vytvorí aplikácia (odkaz na stránku na tlač) */
  generated?: "vypis" | "vyhlasenie";
}

export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  on_file: "v spise",
  uploaded: "nahraté",
  missing: "chýba",
  not_needed: "netreba",
};

export interface DocsInput {
  clientType: "PO" | "FO";
  answers: AmlAnswers;
  summary?: Partial<ScreeningSummary>;
  /** posúdenie zhôd (sanctions:i / pep:i / media:i → cleared / confirmed) */
  resolutions?: Record<string, string>;
  /** je zložitá štruktúra (zahraničný spoločník, spoločník – PO) */
  complexOwnership?: boolean;
}

export function requiredDocs(i: DocsInput): RequiredDoc[] {
  const a = i.answers;
  const out: RequiredDoc[] = [];
  const add = (d: RequiredDoc) => out.push(d);
  const res = Object.entries(i.resolutions || {});

  // identifikácia a overenie totožnosti
  if (i.clientType === "PO") add({ key: "registry", label: "Výpis z obchodného alebo iného registra (stav k dátumu preverenia)", why: "identifikácia právnickej osoby", required: true, generated: "vypis" });
  const method = a.idMethod || (a.faceToFace ? "physical" : "remote");
  const who = i.clientType === "FO" && (!a.acting || a.acting.role === "client") ? "klienta" : "osoby, ktorá za klienta koná";
  if (method === "physical") add({ key: "id_copy", label: `Kópia dokladu totožnosti ${who} (OP, pas)`, why: "overenie totožnosti za fyzickej prítomnosti (§ 8)", required: true });
  if (method === "kep") add({ key: "kep_doc", label: `Dokument podpísaný kvalifikovaným elektronickým podpisom ${who}`, why: "overenie totožnosti cez KEP (považuje sa za fyzickú prítomnosť)", required: true });
  if (method === "eid") add({ key: "eid_proof", label: `Záznam alebo snímka overenia cez eID / eDoklady (${who})`, why: "overenie totožnosti cez eID", required: true });
  if (method === "remote") add({ key: "remote_proof", label: "Doklad o náhradnom overení totožnosti (napr. výpis o prvej platbe z účtu v banke v EÚ, záznam videohovoru)", why: "identifikácia na diaľku – samotná kópia dokladu e-mailom nestačí", required: true });

  // osoba konajúca za klienta a jej oprávnenie
  if (a.acting?.role === "proxy") add({ key: "power_of_attorney", label: "Plná moc (rozsah a dátum)", why: "za klienta koná splnomocnenec", required: true });
  if (a.acting?.role === "legal_rep") add({ key: "legal_rep_doc", label: "Doklad o zákonnom zastúpení (rozhodnutie súdu, rodný list …)", why: "za klienta koná zákonný zástupca", required: true });

  // koneční užívatelia výhod a štruktúra
  if (i.clientType === "PO") add({ key: "kuv_declaration", label: "Vyhlásenie klienta o konečných užívateľoch výhod (podpísané)", why: "zistenie a overenie KUV (§ 6a, § 10)", required: true, generated: "vyhlasenie" });
  if (i.clientType === "PO" && (i.complexOwnership || i.summary?.complexOwnership)) add({ key: "structure_chart", label: "Schéma vlastníckej a riadiacej štruktúry a výpis zahraničnej / materskej spoločnosti", why: "zložitá štruktúra – zisťovanie treba dotiahnuť až po fyzické osoby", required: true });

  // PEP a konanie vo vlastnom mene – čestné vyhlásenie klienta
  add({ key: "pep_declaration", label: "Čestné vyhlásenie klienta o politickej exponovanosti a konaní vo vlastnom mene (podpísané)", why: "preverenie PEP (aj rodinní príslušníci a blízke osoby)", required: true, generated: "vyhlasenie" });
  if (a.ownBehalf === "no") add({ key: "on_behalf_docs", label: `Identifikačné doklady osoby, v mene ktorej klient koná${a.onBehalfOf ? ` (${a.onBehalfOf})` : ""}, a dôvod`, why: "klient nekoná vo vlastnom mene", required: true });

  // pôvod prostriedkov
  if (a.fundsType) add({ key: "funds_evidence", label: `Doklad o pôvode prostriedkov – ${FUNDS_LABEL[a.fundsType].evidence}`, why: `pôvod: ${FUNDS_LABEL[a.fundsType].label}`, required: true });

  // zvýšená starostlivosť – súhlas štatutára
  const enhanced = a.pepDeclared !== "no" || (i.summary?.pepConfirmed || 0) > 0 || a.country === "high" || a.ownBehalf === "no" || (i.summary?.highRiskOwners?.length || 0) > 0 || (i.summary?.mediaConfirmed || 0) > 0 || a.businessType === "trust_or_shell" || a.businessType === "crypto";
  if (enhanced || a.approval?.name) add({ key: "approval", label: "Súhlas štatutárneho orgánu so vznikom / pokračovaním obchodného vzťahu", why: "zvýšená starostlivosť (§ 12)", required: enhanced });

  // posúdené zhody a potvrdené správy
  if (res.some(([k, v]) => /^(sanctions|pep):/.test(k) && v === "cleared")) add({ key: "match_assessment", label: "Podklad k posúdeniu menovca (napr. iný dátum narodenia z dokladu totožnosti)", why: "zhoda so sankčným zoznamom alebo PEP posúdená ako iná osoba", required: true });
  if (res.some(([k, v]) => k.startsWith("media:") && v === "confirmed")) add({ key: "media_articles", label: "Uložené negatívne správy o klientovi (článok, dátum, zdroj)", why: "negatívna správa sa týka klienta", required: true });

  // príležitostný obchod
  if (a.relation === "occasional" && typeof a.value === "number" && a.value >= 15_000) add({ key: "transaction_doc", label: "Doklad o príležitostnom obchode (zmluva, faktúra)", why: "príležitostný obchod od 15 000 €", required: false });
  return out;
}

/** Povinné doklady, ktoré nie sú v spise ani nahraté a nie sú odôvodnene „netreba“. */
export function missingDocs(list: RequiredDoc[], states: Record<string, DocState> = {}): RequiredDoc[] {
  return list.filter((d) => {
    if (!d.required) return false;
    const s = states[d.key];
    if (!s) return true;
    if (s.status === "on_file" || s.status === "uploaded") return false;
    if (s.status === "not_needed") return !s.note?.trim();
    return true;
  });
}
