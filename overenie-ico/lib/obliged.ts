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
  { id: "bank", ref: "§ 5 ods. 1 písm. a) a c)", label: "banka", re: /\bbankov\w* cinnost|\bbankov\w* sluz|prijimani\w* vklad/ },
  { id: "invest", ref: "§ 5 ods. 1 písm. b) body 1 – 5 a 7", label: "cenné papiere a investície (obchodník s cennými papiermi, burza, správcovská spoločnosť, depozitár, kolektívne investovanie)", re: /cenn\w* papier|investicn\w* sluz|kolektivn\w* investov|burz\w* cennych|komoditn\w* burz|depozitar|spravcovsk\w* spolocnost/ },
  { id: "finsp", ref: "§ 5 ods. 1 písm. b) bod 6", label: "finančné sprostredkovanie a finančné poradenstvo (okrem neživotného poistenia)", re: /financn\w* sprostredk|financn\w* porad|samostatn\w* financn\w* agent|viazan\w* financn\w* agent|sprostredkovan\w* (uver|poisten|zaistenia|doplnkov\w* dochodkov)/ },
  { id: "poist", ref: "§ 5 ods. 1 písm. b) body 8 – 10", label: "životné poistenie, dôchodkové sporenie (poisťovňa, dôchodková a doplnková dôchodková spoločnosť)", re: /zivotn\w* poisten|poistovnictv|dochodkov\w* sporen|dochodkov\w* spravcovsk|doplnkov\w* dochodkov\w* spolocnost/ },
  { id: "fin", ref: "§ 5 ods. 1 písm. b) body 11 – 15 a písm. n)", label: "zmenáreň, obchodovanie s pohľadávkami, dražby mimo exekúcie, finančný prenájom, platobné služby, elektronické peniaze, kryptoaktíva, úvery", re: /uver|pozicie?k|leasing|financn\w* prenaj|faktoring|forfaiting|zmenaren|obchodovani\w* s pohladav|odplatn\w* postupovani\w* pohladav|platobn\w* sluz|elektronick\w* peniaz|kryptoaktiv|virtualn\w* men|drazob|drazb/, not: /exekuc\w* drazb/ },
  { id: "gamb", ref: "§ 5 ods. 1 písm. d)", label: "prevádzkovanie hazardných hier", re: /hazard|kurzov\w* stav|loteri|kasin|tipovaci/ },
  { id: "post", ref: "§ 5 ods. 1 písm. e)", label: "poštové služby (poštový podnik)", re: /postov\w* sluz|postov\w* podnik/ },
  { id: "exek", ref: "§ 5 ods. 1 písm. f) a g)", label: "súdny exekútor, správca (konkurz, reštrukturalizácia, oddlženie)", re: /exekuc\w* cinnost|exekutor|spravc\w* konkurz|spravc\w* v konkurz|spravc\w* (pri )?restruktur|oddlzen/ },
  { id: "uct", ref: "§ 5 ods. 1 písm. h)", label: "účtovníctvo, audit, daňové poradenstvo", re: /uctovn|audit|danov\w* porad|danovy poradca/, not: /mzdov\w* uctov\w* ako|bez uctovn/ },
  { id: "real", ref: "§ 5 ods. 1 písm. i)", label: "sprostredkovanie predaja, kúpy alebo prenájmu nehnuteľností (prenájom len od 10 000 € mesačne)", re: /realit|sprostredk\w*[^.;]{0,60}nehnutel|nehnutel\w*[^.;]{0,40}sprostredk/ },
  { id: "adv", ref: "§ 5 ods. 1 písm. j)", label: "advokácia, notárska činnosť (pri službách k nehnuteľnostiam, správe majetku a účtov, zakladaniu a riadeniu spoločností)", re: /advokat|notar|pravn\w* sluz|pravn\w* pomoc|pravn\w* porad|poskytovani\w* pravn/ },
  { id: "tcsp", ref: "§ 5 ods. 1 písm. k)", label: "služby pre obchodné spoločnosti a správa majetku iných", re: /zakladani\w* (obchodn\w* )?spolocnost|poskytovani\w* sidla|virtualn\w* sidl|sprav\w* majetku|sluz\w* pre obchodn\w* spolocnost|vykon\w* funkcie (konatela|statutar)/ },
  { id: "kur", ref: "§ 5 ods. 1 písm. l)", label: "kuriérske a zasielateľské služby, verejný prenos", re: /kurier|zasielatel|verejn\w* prenos/ },
  { id: "porad", ref: "§ 5 ods. 1 písm. l)", label: "organizačné a ekonomické poradenstvo (len pri službách, ktoré zákon vymenúva)", re: /organizacn\w* a ekonomick\w* porad/, byPerformance: true },
  { id: "art", ref: "§ 5 ods. 1 písm. m)", label: "aukčná sieň, umenie, starožitnosti, zberateľské predmety, kultúrne pamiatky, drahé kovy a kamene, záložňa (pri obchode od 10 000 €)", re: /umeleck\w* (diel|predmet)|starozitn|zberatel|kulturn\w* pamiat|drah\w* kov|drah\w* kamen|klenot|zlatn|zalozn|zaloz\w* (pozic|sluz)|aukc/ },
];

/** Činnosti, pri ktorých bývajú obchody v hotovosti nad 10 000 € (§ 5 ods. 3) – len upozornenie. */
const CASH_RE = /motorov\w* vozid|ojazden|predaj vozid|stavebn\w* (material|stroj)|polnohospodarsk\w* (stroj|produkt)|drevo|stavebn\w* prac|kupa tovaru na ucely jeho predaja/;

/** Názov firmy, ktorý prezrádza činnosť povinnej osoby (advokátska s.r.o. má často jediný predmet „poskytovanie právnych služieb“). */
const NAME_RULES: { id: string; re: RegExp }[] = [
  { id: "adv", re: /advokat|\blegal\b|\blaw\b|attorney|notar/ },
  { id: "uct", re: /uctovn|audit|\btax\b|danov\w* porad/ },
  { id: "finsp", re: /financn\w* (sprostredk|porad)|\binvest/ },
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
