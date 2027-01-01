import { runCheck, statusFromFindings } from "../check";
import type { CheckResult, Ctx, Finding, SearchLog } from "../types";
import { convictedLookup, type Conviction } from "./convictedcopy";
import { META } from "./meta";

/**
 * Odsúdené právnické osoby – zoznam právoplatne odsúdených (Generálna prokuratúra SR, otvorené údaje). Hľadá sa v dennej kópii
 * (`lib/sources/convictedcopy.ts`), preto každý výsledok uvádza, kedy bol zoznam stiahnutý a po aký dátum siahajú odsúdenia v ňom;
 * „nenašla sa“ znamená len „nie je v tomto zozname“, nikdy nie „bez odsúdenia“. Kópia staršia ako MAX_AGE_DAYS sa nepoužije
 * (kontrola ostane na ručné overenie). Po zahladení odsúdenia firma zo zoznamu môže zmiznúť, preto nález žiada overiť stav v zdroji.
 */
const URL_LIST = "https://esluzby.genpro.gov.sk/zoznam-odsudenych-pravnickych-osob";
const detailUrl = (zid: string | null) =>
  zid
    ? `${URL_LIST}?p_p_id=popoportlet_WAR_popo&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view&_popoportlet_WAR_popo_mvcPath=%2Fpopo%2FpopoDetail.jsp&_popoportlet_WAR_popo_zid=${zid}`
    : URL_LIST;

/** Po toľkých dňoch od stiahnutia sa kópia už nepoužije. */
export const MAX_AGE_DAYS = 90;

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

/** Trestné činy v oblasti daní a poistného (§ 276 – 278a Trestného zákona). */
const TAX = new Set(["276", "277", "277a", "278", "278a"]);
/** Odsúdenie za daňový trestný čin mladšie ako toľko rokov = „Rizikové zistenia“, staršie ostáva upozornením. */
export const TAX_YEARS = 5;

/**
 * Nálezy z odsúdení. Kritické: trest zrušenia právnickej osoby (−40) a trestný čin v oblasti daní a poistného právoplatný za posledných
 * TAX_YEARS rokov (−35). Ostatné odsúdenia: upozornenie −25 so stropom „S výhradou“. Boduje sa len najzávažnejšie, ďalšie sú informácia.
 */
export function convictionFindings(items: Conviction[], now = Date.now()): Finding[] {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - TAX_YEARS);
  const since = d.toISOString().slice(0, 10);
  // bez dátumu právoplatnosti rozhoduje dátum rozhodnutia; bez oboch sa odsúdenie nepovažuje za nedávne
  const when = (c: Conviction) => c.final || c.date || "";
  const rank = (c: Conviction) => (c.penalties.includes("zrusenie") ? 2 : c.sections.some((x) => TAX.has(x)) && when(c) >= since ? 1 : 0);
  const [main, ...others] = [...items].sort((a, b) => rank(b) - rank(a) || when(b).localeCompare(when(a)));
  const level = rank(main);
  const head =
    level === 2
      ? "Právoplatné odsúdenie s trestom zrušenia právnickej osoby"
      : level === 1
        ? `Právoplatné odsúdenie za trestný čin v oblasti daní a poistného za posledných ${TAX_YEARS} rokov`
        : items.length > 1
          ? `Právoplatné odsúdenia právnickej osoby (${items.length})`
          : "Právoplatné odsúdenie právnickej osoby";
  return [
    {
      severity: level ? "critical" : "warning",
      text: `${head} – ${describe(main)}`,
      penalty: level === 2 ? 40 : level === 1 ? 35 : 25,
      ...(level ? {} : { cap: "caution" as const }),
      ask: "Vyžiadajte si vyjadrenie k odsúdeniu (čoho sa týkalo, či je trest vykonaný) a aktuálny výpis z registra trestov právnickej osoby.",
    },
    ...others.map((c): Finding => ({ severity: "info", text: `Ďalšie odsúdenie: ${describe(c)}`, penalty: 0 })),
  ];
}

export async function checkConvicted(ctx: Ctx, now = Date.now()): Promise<CheckResult> {
  return runCheck({ id: "convicted", ...META.convicted }, async () => {
    const ico = ctx.ico.replace(/\D/g, "").padStart(8, "0");
    const { state, firm } = await convictedLookup(ico);
    const until = day(state.lastFinal);
    const local = (iso: string) => day(new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" }));
    const got = local(state.at);
    const published = state.modified ? `zverejnený ${local(state.modified)}, ` : "";
    if (now - +new Date(state.at) > MAX_AGE_DAYS * 86400_000)
      return {
        status: "manual",
        summary: `Zoznam odsúdených právnických osôb sa nepodarilo obnoviť viac ako ${MAX_AGE_DAYS} dní, preto sa nepoužil – overte ručne podľa IČO.`,
        findings: [],
        data: { penaltyIfFound: 25, severityIfFound: "warning" },
        verifyUrl: URL_LIST,
      };
    const note = `Zoznam právoplatne odsúdených právnických osôb sa overuje v kópii otvorených údajov Generálnej prokuratúry SR (súbor ${published}stiahnutý ${got}); posledné odsúdenie v nej je právoplatné ${until}. Novšie a zahladené odsúdenia nemusia byť zohľadnené – aktuálny stav ukáže zdroj.`;
    const n = firm?.items.length || 0;
    const search: SearchLog[] = [
      { dataset: "Zoznam odsúdených právnických osôb (Generálna prokuratúra SR, otvorené údaje)", queries: [{ by: "IČO", value: ico, returned: n, matched: n }], rule: "zhoda IČO", total: state.count, asOf: `${published}stiahnutý ${got}, posledná právoplatnosť ${until}` },
    ];
    if (!firm) return { status: "ok", search, note, summary: `V zozname s odsúdeniami do ${until} sa nenašla.`, findings: [], data: { convictions: [], listUntil: state.lastFinal, listAt: state.at }, verifyUrl: URL_LIST };
    const findings = convictionFindings(firm.items, now);
    return {
      status: statusFromFindings(findings),
      search,
      note,
      summary: `Je v zozname právoplatne odsúdených právnických osôb (${n} ${n === 1 ? "odsúdenie" : n < 5 ? "odsúdenia" : "odsúdení"}, zoznam do ${until}). Pred rozhodnutím overte aktuálny stav v zdroji.`,
      findings,
      data: { convictions: firm.items, listName: firm.name, listUntil: state.lastFinal, listAt: state.at },
      verifyUrl: detailUrl(firm.zid),
    };
  });
}
