/**
 * Test „Som povinná osoba?“ – orientačné posúdenie podľa predmetov podnikania (RPO) voči § 5 ods. 1 zákona č. 297/2008 Z. z.
 * (znenie účinné od 17. 8. 2026). Nejde o právne posúdenie. Podľa FSJ (usmernenie zo 14. 10. 2026) zakladá postavenie povinnej osoby už
 * samotné oprávnenie (zápis predmetu podnikania), aj keď sa činnosť nevykonáva – výnimkou je organizačné a ekonomické poradenstvo,
 * kde rozhoduje skutočné poskytovanie vymenovaných služieb (`byPerformance`).
 */
export interface ObligedMatch {
  id: string;
  ref: string;
  label: string;
  activity: string;
  /** povinnou osobou je len pri skutočnom výkone (nie samotným zápisom) */
  byPerformance?: boolean;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");

/** Pravidlá (na text bez diakritiky). Poradie = poradie v zákone. */
export const OBLIGED_RULES: { id: string; ref: string; label: string; re: RegExp; not?: RegExp; byPerformance?: boolean }[] = [
  { id: "fin", ref: "§ 5 ods. 1 písm. b) a n)", label: "finančné činnosti (úvery, leasing, zmenáreň, pohľadávky, platobné služby, kryptoaktíva)", re: /uver|pozicie?k|leasing|financn\w* prenaj|faktoring|forfaiting|zmenaren|obchodovani\w* s pohladav|odplatn\w* postupovani\w* pohladav|platobn\w* sluzb|elektronick\w* peniaz|kryptoaktiv|virtualn\w* men/ },
  { id: "gamb", ref: "§ 5 ods. 1 písm. d)", label: "prevádzkovanie hazardných hier", re: /hazard|kurzov\w* stav|loteri|kasin|tipovaci/ },
  { id: "post", ref: "§ 5 ods. 1 písm. e)", label: "poštové, kuriérske a zasielateľské služby", re: /postov\w* sluzb|kurier|zasielatel/ },
  { id: "porad", ref: "§ 5 ods. 1 písm. l)", label: "organizačné a ekonomické poradenstvo (len pri službách, ktoré zákon vymenúva)", re: /organizacn\w* a ekonomick\w* porad/, byPerformance: true },
  { id: "exek", ref: "§ 5 ods. 1 písm. f) a g)", label: "exekučná činnosť, správca konkurznej podstaty", re: /exekuc\w* cinnost|exekutor|spravc\w* konkurz|spravc\w* v konkurz/ },
  { id: "uct", ref: "§ 5 ods. 1 písm. h)", label: "účtovníctvo, audit, daňové poradenstvo", re: /uctovn|audit|danov\w* porad|danovy poradca/, not: /mzdov\w* uctov\w* ako|bez uctovn/ },
  { id: "real", ref: "§ 5 ods. 1 písm. i)", label: "sprostredkovanie predaja, kúpy alebo prenájmu nehnuteľností", re: /realit|sprostredk\w*[^.;]{0,60}nehnutel|nehnutel\w*[^.;]{0,40}sprostredk/ },
  { id: "adv", ref: "§ 5 ods. 1 písm. j)", label: "advokácia, notárska činnosť", re: /advokat|notar|pravn\w* sluzb|pravn\w* pomoc|pravn\w* porad|poskytovani\w* pravn/ },
  { id: "tcsp", ref: "§ 5 ods. 1 písm. k)", label: "služby pre obchodné spoločnosti a správa majetku iných", re: /zakladani\w* (obchodn\w* )?spolocnost|poskytovani\w* sidla|virtualn\w* sidl|sprav\w* majetku|sluzb\w* pre obchodn\w* spolocnost|vykon\w* funkcie (konatela|statutar)/ },
  { id: "art", ref: "§ 5 ods. 1 písm. m)", label: "umenie, starožitnosti, zberateľské predmety, drahé kovy a kamene, záložňa, aukcie", re: /umeleck\w* (diel|predmet)|starozitn|zberatel|drah\w* kov|drah\w* kamen|klenot|zlatn|zalozn|zaloz\w* (pozic|sluzb)|aukc|drazob|drazb/ },
];

/** Činnosti, pri ktorých bývajú obchody v hotovosti nad 10 000 € (§ 5 ods. 3) – len upozornenie. */
const CASH_RE = /motorov\w* vozid|ojazden|predaj vozid|stavebn\w* (material|stroj)|polnohospodarsk\w* (stroj|produkt)|drevo|stavebn\w* prac|kupa tovaru na ucely jeho predaja/;

/** Názov firmy, ktorý prezrádza činnosť povinnej osoby (advokátska s.r.o. má často jediný predmet „poskytovanie právnych služieb“). */
const NAME_RULES: { id: string; re: RegExp }[] = [
  { id: "adv", re: /advokat|\blegal\b|\blaw\b|attorney|notar/ },
  { id: "uct", re: /uctovn|audit|\btax\b|danov\w* porad/ },
  { id: "real", re: /realit|real estate/ },
];

export function classifyActivities(activities: string[], name = ""): { matches: ObligedMatch[]; cash: string[] } {
  const matches: ObligedMatch[] = [];
  const cash: string[] = [];
  for (const raw of activities || []) {
    const a = String(raw || "").trim();
    if (!a) continue;
    const n = norm(a);
    for (const r of OBLIGED_RULES) {
      if (r.re.test(n) && !(r.not && r.not.test(n)) && !matches.some((m) => m.id === r.id && m.activity === a)) matches.push({ id: r.id, ref: r.ref, label: r.label, activity: a, ...(r.byPerformance ? { byPerformance: true } : {}) });
    }
    if (CASH_RE.test(n) && cash.length < 3) cash.push(a);
  }
  // názov firmy: len ak predmety podnikania danú skupinu neukázali (zobrazí sa ako „z obchodného mena“)
  const nn = norm(name);
  for (const nr of NAME_RULES) {
    if (!nn || !nr.re.test(nn) || matches.some((m) => m.id === nr.id)) continue;
    const r = OBLIGED_RULES.find((x) => x.id === nr.id)!;
    matches.push({ id: r.id, ref: r.ref, label: r.label, activity: `obchodné meno „${name}“` });
  }
  return { matches, cash };
}
