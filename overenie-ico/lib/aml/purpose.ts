/**
 * Dôvod AML overenia fyzickej osoby – povinný, aby sa aplikácia nedala zneužiť na lustráciu súkromných osôb (sused, bývalý partner).
 * Zapíše sa do záznamu, do protokolu činností (audit) a pri jednorazovej objednávke do objednávky.
 */
export const FO_PURPOSES = [
  { key: "new", label: "Nový klient – uzatvárame zmluvu alebo obchod" },
  { key: "existing", label: "Existujúci klient – aktualizácia starostlivosti" },
  { key: "occasional", label: "Príležitostný obchod (napr. platba v hotovosti od 10 000 €)" },
  { key: "kuv", label: "Konečný užívateľ výhod alebo štatutár klienta" },
  { key: "acting", label: "Osoba konajúca v mene klienta" },
] as const;
export type FoPurpose = (typeof FO_PURPOSES)[number]["key"];

export const foPurpose = (v: unknown): FoPurpose | undefined => FO_PURPOSES.find((p) => p.key === v)?.key;
export const foPurposeLabel = (v?: string) => FO_PURPOSES.find((p) => p.key === v)?.label || "";

/** Text potvrdenia, ktoré používateľ odklikne pri fyzickej osobe. */
export const FO_CONFIRM = "Potvrdzujem, že osobu overujem len v súvislosti s obchodným vzťahom alebo obchodom podľa zákona č. 297/2008 Z. z., nie na súkromné účely.";
