import data from "../data/convicted.json";
import { runCheck, statusFromFindings } from "../check";
import type { CheckResult, Ctx, Finding, SearchLog } from "../types";
import { META } from "./meta";

/**
 * Zoznam právoplatne odsúdených právnických osôb (Generálna prokuratúra SR). Zatiaľ KÓPIA zo súboru (`lib/data/convicted.json`,
 * vytvára `scripts/odsudene.py`), nie živý dopyt – preto každý výsledok uvádza dátum poslednej právoplatnosti v kópii a „nenašla sa“
 * znamená len „nie je v tejto kópii“, nikdy nie „bez odsúdenia“. Kópia staršia ako MAX_AGE_DAYS sa nepoužije (kontrola ostane
 * na ručné overenie). Po zahladení odsúdenia môže firma zo zoznamu zmiznúť, preto nález vždy žiada overiť aktuálny stav v zdroji.
 */
export interface Conviction { court: string; date: string | null; ref: string | null; final: string | null; sections: string[]; penalties: string[] }
export interface ConvictedFirm { name: string; zid: string | null; items: Conviction[] }
export interface ConvictedData { received: string; lastFinal: string; count: number; firms: Record<string, ConvictedFirm> }

const LIST = data as ConvictedData;
const URL_LIST = "https://esluzby.genpro.gov.sk/zoznam-odsudenych-pravnickych-osob";
const detailUrl = (zid: string | null) =>
  zid
    ? `${URL_LIST}?p_p_id=popoportlet_WAR_popo&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view&_popoportlet_WAR_popo_mvcPath=%2Fpopo%2FpopoDetail.jsp&_popoportlet_WAR_popo_zid=${zid}`
    : URL_LIST;

/** Po toľkých dňoch od prijatia súboru sa kópia už nepoužije. */
export const MAX_AGE_DAYS = 90;
/** Po toľkých dňoch ranná kontrola pripomenie nahratie nového súboru. */
export const REFRESH_DAYS = 35;

export const convictedMeta = () => ({ received: LIST.received, lastFinal: LIST.lastFinal, count: LIST.count });
export const convictedAgeDays = (now = Date.now()) => Math.floor((now - +new Date(`${LIST.received}T00:00:00Z`)) / 86400_000);

/** Názvy trestných činov (len tie, ktoré sa v zozname vyskytujú); ostatné sa uvedú číslom paragrafu. */
const CRIME: Record<string, string> = {
  "213": "sprenevera",
  "221": "podvod",
  "222": "úverový podvod",
  "225": "subvenčný podvod",
  "233": "legalizácia výnosu z trestnej činnosti",
  "240": "zvýhodňovanie veriteľa",
  "251": "neoprávnené podnikanie",
  "259": "skresľovanie údajov hospodárskej a obchodnej evidencie",
  "261": "poškodzovanie finančných záujmov EÚ",
  "276": "skrátenie dane a poistného",
  "277": "neodvedenie dane a poistného",
  "277a": "daňový podvod",
  "278": "nezaplatenie dane a poistného",
  "302": "neoprávnené nakladanie s odpadmi",
  "333": "podplácanie",
  "348": "marenie výkonu úradného rozhodnutia",
};
const PENALTY: Record<string, string> = {
  zrusenie: "zrušenie právnickej osoby",
  "zakaz-cinnosti": "zákaz činnosti",
  "zakaz-vo": "zákaz účasti vo verejnom obstarávaní",
  "zakaz-dotacii": "zákaz prijímať dotácie alebo pomoc EÚ",
  prepadnutie: "prepadnutie majetku alebo veci",
  penazny: "peňažný trest",
  zverejnenie: "zverejnenie rozsudku",
};

const NB = "\u00a0";
/** 2026-10-20 → 20. 10. 2026 (bez zalomenia medzi číslami) */
const day = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${d}.${NB}${m}.${NB}${y}`; };
const crime = (s: string) => (CRIME[s] ? `${CRIME[s]} (§${NB}${s})` : `§${NB}${s} Trestného zákona`);
const describe = (c: Conviction) =>
  `${c.sections.map(crime).join(", ") || "trestný čin v zozname neuvedený"}; ${c.court}${c.ref ? `, sp.${NB}zn.${NB}${c.ref}` : ""}, ${c.final ? `právoplatné ${day(c.final)}` : "dátum právoplatnosti zoznam neuvádza"}${c.penalties.length ? `; trest: ${c.penalties.map((p) => PENALTY[p] || p).join(", ")}` : ""}`;

/** Nálezy z odsúdení: trest zrušenia právnickej osoby = kritické, ostatné upozornenie so stropom „S výhradou“. */
export function convictionFindings(items: Conviction[]): Finding[] {
  const dissolved = items.some((c) => c.penalties.includes("zrusenie"));
  const sorted = [...items].sort((a, b) => (b.final || "9").localeCompare(a.final || "9"));
  const head = dissolved ? "Právoplatné odsúdenie s trestom zrušenia právnickej osoby" : items.length > 1 ? `Právoplatné odsúdenia právnickej osoby (${items.length})` : "Právoplatné odsúdenie právnickej osoby";
  return [
    {
      severity: dissolved ? "critical" : "warning",
      text: `${head} – ${describe(sorted.find((c) => !dissolved || c.penalties.includes("zrusenie"))!)}`,
      penalty: dissolved ? 40 : 25,
      ...(dissolved ? {} : { cap: "caution" as const }),
      ask: "Vyžiadajte si vyjadrenie k odsúdeniu (čoho sa týkalo, či je trest vykonaný) a aktuálny výpis z registra trestov právnickej osoby.",
    },
    ...(sorted.length > 1
      ? sorted.filter((c) => c !== sorted.find((x) => !dissolved || x.penalties.includes("zrusenie"))).map((c): Finding => ({ severity: "info", text: `Ďalšie odsúdenie: ${describe(c)}`, penalty: 0 }))
      : []),
  ];
}

export async function checkConvicted(ctx: Ctx, now = Date.now()): Promise<CheckResult> {
  return runCheck({ id: "convicted", ...META.convicted }, async () => {
    const ico = ctx.ico.replace(/\D/g, "").padStart(8, "0");
    const until = day(LIST.lastFinal);
    const note = `Zoznam právoplatne odsúdených právnických osôb sa overuje v kópii, ktorú sme dostali ${day(LIST.received)}; posledné odsúdenie v nej je právoplatné ${until}. Novšie odsúdenia a zahladené odsúdenia nemusia byť zohľadnené – aktuálny stav ukáže zdroj.`;
    const age = convictedAgeDays(now);
    if (age > MAX_AGE_DAYS)
      return {
        status: "manual",
        summary: `Kópia zoznamu odsúdených právnických osôb je staršia ako ${MAX_AGE_DAYS} dní, preto sa nepoužila – overte ručne podľa IČO.`,
        findings: [],
        data: { penaltyIfFound: 25, severityIfFound: "warning" },
        verifyUrl: URL_LIST,
      };
    const firm = LIST.firms[ico];
    const search: SearchLog[] = [
      { dataset: "Zoznam právoplatne odsúdených právnických osôb (Generálna prokuratúra SR) – kópia", queries: [{ by: "IČO", value: ico, returned: firm ? firm.items.length : 0, matched: firm ? firm.items.length : 0 }], rule: "zhoda IČO", total: LIST.count, asOf: `posledná právoplatnosť ${until}` },
    ];
    if (!firm) return { status: "ok", search, note, summary: `V zozname s odsúdeniami do ${until} sa nenašla.`, findings: [], data: { convictions: [], listUntil: LIST.lastFinal }, verifyUrl: URL_LIST };
    const findings = convictionFindings(firm.items);
    const n = firm.items.length;
    return {
      status: statusFromFindings(findings),
      search,
      note,
      summary: `Je v zozname právoplatne odsúdených právnických osôb (${n} ${n === 1 ? "odsúdenie" : n < 5 ? "odsúdenia" : "odsúdení"}, zoznam do ${until}). Pred rozhodnutím overte aktuálny stav v zdroji.`,
      findings,
      data: { convictions: firm.items, listName: firm.name, listUntil: LIST.lastFinal },
      verifyUrl: detailUrl(firm.zid),
    };
  });
}
