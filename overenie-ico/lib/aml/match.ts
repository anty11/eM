/**
 * Porovnávanie mien pre AML (sankčné zoznamy, neskôr PEP): normalizácia, Jaro-Winkler a skóre zhody osoby / subjektu.
 * Zámerne prísne na úplnosť (všetky slová mena musia mať náprotivok) a tolerantné na preklepy, diakritiku, poradie slov
 * a prepis z cudzích písiem (Jevgenij ~ Yevgeniy). Rozhodnutie „zhoda / možná zhoda“ robí volajúci podľa skóre a dátumu narodenia.
 */

/** Tituly a oslovenia – v mene sa ignorujú. */
const TITLES = new Set(
  "ing mgr bc phd judr mudr mvdr rndr paeddr phdr thdr doc prof csc drsc mba msc bsc dr dipl artd llm mpa mph ma ba sir mr mrs ms mme gen col lt maj sheikh haji hajji".split(" "),
);
/** Právne formy a obchodné prívesky – pri subjektoch sa ignorujú (s.r.o. ~ Ltd. ~ LLC). */
const LEGAL = new Set(
  "sro spol ro as akc akciova spolocnost spolocnost s r o a v o k ks vos sp zo oo z o o ltd limited llc inc co corp corporation company plc gmbh ag kg se sa sas sarl srl spa bv nv oy ab oao ooo zao pao ojsc jsc cjsc tov pjsc fze fzco fzc llp lp group holding holdings the of".split(" "),
);

/** Malé písmená bez diakritiky, len písmená a číslice oddelené medzerou. Cyrilika a iné písma sa vynechajú (zoznamy majú latinku). */
export function foldName(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[øØ]/g, "o")
    .replace(/[łŁ]/g, "l")
    .replace(/[đĐ]/g, "d")
    .replace(/[æÆ]/g, "ae")
    .toLowerCase()
    .replace(/['’`´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Slová mena bez titulov (osoba) alebo bez právnej formy (subjekt). */
export function nameTokens(s: string, kind: "P" | "E"): string[] {
  const toks = foldName(s).split(" ").filter(Boolean);
  const stop = kind === "P" ? TITLES : LEGAL;
  const out = toks.filter((t) => !stop.has(t) && !(kind === "P" && t.length === 1));
  return out.length ? out : toks;
}

/** Bežné prepisy z cyriliky/arabčiny, aby sa Yevgeniy a Jevgenij, Mohammed a Muhammad priblížili. */
export function translit(t: string): string {
  return t
    .replace(/^ye/, "e")
    .replace(/^je/, "e")
    .replace(/kh/g, "h")
    .replace(/ch/g, "c")
    .replace(/sh/g, "s")
    .replace(/zh/g, "z")
    .replace(/ts/g, "c")
    .replace(/y/g, "i")
    .replace(/j/g, "i")
    .replace(/w/g, "v")
    .replace(/ou/g, "u")
    .replace(/oo/g, "u")
    .replace(/ph/g, "f")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/(.)\1/g, "$1")
    .replace(/[aeiou]+/g, (v) => v[0]);
}

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false);
  const bm = new Array(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (bm[j] || a[i] !== b[j]) continue;
      am[i] = bm[j] = true;
      m++;
      break;
    }
  }
  if (!m) return 0;
  let t = 0;
  for (let i = 0, k = 0; i < a.length; i++) {
    if (!am[i]) continue;
    while (!bm[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let p = 0;
  while (p < 4 && a[p] && a[p] === b[p]) p++;
  return jaro + p * 0.1 * (1 - jaro);
}

/** Podobnosť dvoch slov (priamo aj po prepise). Krátke slová (do 3 znakov) musia sedieť presne. */
export function tokenSim(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length <= 3 || b.length <= 3) return translit(a) === translit(b) ? 0.95 : 0;
  const sim = Math.max(jaroWinkler(a, b), translit(a) === translit(b) ? 0.96 : jaroWinkler(translit(a), translit(b)) - 0.02);
  // slovo s dlhou príponou je iné slovo (Novák ≠ Nováková, Vladimir ≠ Vladimirovna) – Jaro-Winkler by spoločný začiatok preceňoval
  return Math.abs(a.length - b.length) >= 3 ? sim - 0.1 : sim;
}

/** Prah podobnosti slova, od ktorého ho považujeme za to isté slovo. */
export const TOKEN_MIN = 0.9;

/**
 * Skóre zhody mena (0–1). Každé slovo kratšieho mena musí mať náprotivok v dlhšom (bez opakovania); osoba musí mať aspoň
 * 2 zhodné slová (meno aj priezvisko), subjekt všetky slová. Navyše sa penalizuje, keď dlhšie meno má veľa slov naviac
 * (Ján Novák ≠ Ján Novák Al-Rashid Hussein), aby bežné mená nedávali zhodu s dlhými záznamami.
 */
export function nameScore(query: string, candidate: string, kind: "P" | "E"): number {
  const q = nameTokens(query, kind);
  const c = nameTokens(candidate, kind);
  if (!q.length || !c.length) return 0;
  if (kind === "E" && q.join(" ") === c.join(" ")) return 1;
  const [short, long] = q.length <= c.length ? [q, c] : [c, q];
  if (kind === "P" && short.length < 2) return 0;
  const used = new Set<number>();
  let sum = 0;
  for (const t of short) {
    let best = 0;
    let bi = -1;
    long.forEach((u, i) => {
      if (used.has(i)) return;
      const s = tokenSim(t, u);
      if (s > best) [best, bi] = [s, i];
    });
    if (best < TOKEN_MIN) return 0;
    used.add(bi);
    sum += best;
  }
  const extra = long.length - short.length;
  const base = sum / short.length;
  // osoba: 1 slovo naviac je bežné (druhé meno), viac znižuje; subjekt: každé slovo naviac znižuje
  const pen = kind === "P" ? Math.max(0, extra - 1) * 0.04 : extra * 0.06;
  return Math.max(0, Math.round((base - pen) * 1000) / 1000);
}

/** Dátum narodenia na porovnanie: „1970“, „1970-05“ alebo „1970-05-12“. */
export function normDob(s?: string): string | undefined {
  const v = String(s || "").trim();
  if (!v) return undefined;
  const iso = v.match(/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?/);
  if (iso) return [iso[1], iso[2]?.padStart(2, "0"), iso[3]?.padStart(2, "0")].filter(Boolean).join("-");
  const sk = v.match(/^(\d{1,2})[./ ]\s*(\d{1,2})[./ ]\s*(\d{4})/);
  if (sk) return `${sk[3]}-${sk[2].padStart(2, "0")}-${sk[1].padStart(2, "0")}`;
  const months: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
  const en = v.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (en && months[en[2].toLowerCase()]) return `${en[3]}-${months[en[2].toLowerCase()]}-${en[1].padStart(2, "0")}`;
  const my = v.match(/^([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (my && months[my[1].toLowerCase()]) return `${my[2]}-${months[my[1].toLowerCase()]}`;
  const y = v.match(/\b(19|20)\d{2}\b/);
  return y ? y[0] : undefined;
}

/**
 * Porovnanie dátumov narodenia: "same" = zhodujú sa v najpresnejšom spoločnom údaji (aspoň rok), "differ" = líšia sa
 * (iný rok, alebo pri úplných dátumoch iný deň), "unknown" = jeden z nich chýba.
 */
export function dobCompare(a: string | undefined, list: string[] | undefined): "same" | "differ" | "unknown" {
  if (!a || !list?.length) return "unknown";
  let differ = false;
  for (const b of list) {
    const n = Math.min(a.length, b.length);
    if (n < 4) continue;
    if (a.slice(0, n) === b.slice(0, n)) return "same";
    differ = true;
  }
  return differ ? "differ" : "unknown";
}
