/**
 * Rodné číslo (SR/ČR) – § 7 ods. 1 písm. a) zákona č. 297/2008 Z. z. vyžaduje pri fyzickej osobe rodné číslo; dátum narodenia
 * stačí len vtedy, ak rodné číslo nebolo pridelené. Kontrola tvaru, deliteľnosti 11 (od roku 1954) a odvodenie dátumu narodenia.
 */
export interface BirthNumber { valid: boolean; normalized?: string; dob?: string; error?: string }

export function parseBirthNumber(raw: string): BirthNumber {
  const digits = String(raw || "").replace(/[\s/]/g, "");
  if (!digits) return { valid: false, error: "prázdne" };
  if (!/^\d{9,10}$/.test(digits)) return { valid: false, error: "Rodné číslo má 9 alebo 10 číslic (napr. 855215/1234)." };
  const yy = Number(digits.slice(0, 2));
  let mm = Number(digits.slice(2, 4));
  let dd = Number(digits.slice(4, 6));
  let year: number;
  if (digits.length === 9) {
    if (yy >= 54) return { valid: false, error: "Deväťmiestne rodné číslo sa prideľovalo len do roku 1953." };
    year = 1900 + yy;
  } else {
    year = yy >= 54 ? 1900 + yy : 2000 + yy;
    const num = Number(digits);
    const mod = Number(digits.slice(0, 9)) % 11;
    const ok = num % 11 === 0 || (mod === 10 && digits[9] === "0");
    if (!ok) return { valid: false, error: "Rodné číslo nemá správny kontrolný súčet – skontrolujte ho." };
  }
  if (mm > 70) mm -= 70; else if (mm > 50) mm -= 50; else if (mm > 20) mm -= 20;
  if (dd > 40) dd -= 40; // náhradné rodné čísla (výnimočne)
  const dt = new Date(Date.UTC(year, mm - 1, dd));
  if (mm < 1 || mm > 12 || dt.getUTCMonth() !== mm - 1 || dt.getUTCDate() !== dd || dt > new Date()) return { valid: false, error: "Z rodného čísla nevychádza platný dátum narodenia." };
  return { valid: true, normalized: `${digits.slice(0, 6)}/${digits.slice(6)}`, dob: dt.toISOString().slice(0, 10) };
}
