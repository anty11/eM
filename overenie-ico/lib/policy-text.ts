/**
 * Smernica o preverovaní obchodných partnerov – znenie šablóny (schválila používateľka 2. 1. 2027, dokument „Smernica o preverovaní
 * obchodných partnerov“). Čistá funkcia bez servera: rovnaký text zobrazuje náhľad, tlač aj test. Jedna šablóna pre všetky právne formy:
 * pri živnostníkovi „štatutárny orgán“ a „Spoločnosť“ nahradí „Podnikateľ“ a príloha s podpismi je len vtedy, keď má zamestnancov.
 */
export interface PolicySettings {
  orgName?: string;
  ico?: string;
  address?: string;
  /** štatutári „meno, funkcia; …“ – kto podpisuje */
  statutory?: string;
  /** company = s.r.o., a.s. a iné právnické osoby; sole = podnikateľ – fyzická osoba */
  form?: "company" | "sole";
  /** má zamestnancov (pri živnostníkovi rozhoduje o prílohe) */
  employees?: boolean;
  /** spôsob konania podľa obchodného registra – pomôcka, kto podpisuje; v smernici sa neuvádza */
  acting?: string;
  effectiveFrom?: string;
  city?: string;
  signedAt?: string;
  /** kto preveruje, kto rozhoduje o obchodoch, kto zodpovedá za dodržiavanie */
  checkers?: string;
  deciders?: string;
  responsible?: string;
  /** od akej hodnoty obchodu bez DPH; 0 = bez ohľadu na hodnotu */
  minAmount?: number;
  repeatMonths?: number;
  version?: string;
  updatedAt?: string;
  updatedBy?: string;
}
/** Znenie šablóny – pri zmene textu zvýšte, potvrdenie pred tlačou sa vyžiada znova. */
export const POLICY_TEMPLATE = "2027-01-02";
export const POLICY_PRICE = 49;
export const POLICY_CONFIRM_TEXT =
  "Beriem na vedomie, že smernica je vzor, nie právna služba. Pred použitím ju prispôsobím svojej firme a sťahujem a používam ju na vlastné riziko.";
export const REPEAT_MONTHS = [3, 6, 12] as const;

const NB = "\u00a0";
const LINE = "______________________";
export const policyDate = (iso?: string) => {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3])}.${NB}${Number(m[2])}.${NB}${m[1]}` : "";
};
const money = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB)}${NB}€`;

export interface PolicyDoc {
  decision: { title: string; intro: string; items: string[]; place: string; signing?: string; signers: string[] };
  articles: { title: string; items: string[] }[];
  annex?: { title: string; text: string };
}

export function policyDoc(p: PolicySettings): PolicyDoc {
  const sole = p.form === "sole";
  const S = sole ? { n: "Podnikateľ", g: "Podnikateľa", i: "Podnikateľom" } : { n: "Spoločnosť", g: "Spoločnosti", i: "Spoločnosťou" };
  const body = sole ? "Podnikateľ" : "štatutárny orgán";
  const annex = !sole || p.employees === true;
  const v = (x?: string, w = LINE) => x?.trim() || w;
  const amount = p.minAmount === undefined ? `, ak hodnota obchodu dosiahne aspoň __________ € bez DPH` : p.minAmount > 0 ? `, ak hodnota obchodu dosiahne aspoň ${money(p.minAmount)} bez DPH` : ", bez ohľadu na hodnotu obchodu";
  const signers = (p.statutory || "").split(";").map((x) => x.trim()).filter(Boolean);
  return {
    decision: {
      title: sole ? "Rozhodnutie podnikateľa o prijatí smernice" : "Rozhodnutie štatutárneho orgánu o prijatí smernice",
      intro: sole
        ? `Podnikateľ ${v(p.orgName)}, s miestom podnikania ${v(p.address)}, IČO: ${v(p.ico, "__________")} (ďalej len „Podnikateľ“), rozhodol o zavedení preverovania svojich obchodných partnerov a na tento účel prijíma túto internú smernicu (ďalej len „Smernica“).`
        : `Štatutárny orgán spoločnosti ${v(p.orgName)}, so sídlom ${v(p.address)}, IČO: ${v(p.ico, "__________")} (ďalej len „Spoločnosť“), rozhodol o zavedení preverovania obchodných partnerov Spoločnosti a na tento účel prijíma túto internú smernicu (ďalej len „Smernica“).`,
      items: [
        `Smernica nadobúda účinnosť dňa ${v(policyDate(p.effectiveFrom), "__________")}.`,
        `Preverovaním obchodných partnerov sú poverení: ${v(p.checkers)}.`,
        `O uzavretí obchodov rozhodujú: ${v(p.deciders)}.`,
        `Za dodržiavanie Smernice zodpovedá: ${v(p.responsible)}.`,
      ],
      place: `V ${v(p.city)} dňa ${v(policyDate(p.signedAt), "__________")}`,
      signing: sole ? undefined : "Za Spoločnosť podpisujú osoby oprávnené konať v jej mene spôsobom zapísaným v obchodnom registri. Ak tieto osoby konajú spoločne, vyžaduje sa podpis všetkých osôb potrebných na platné konanie.",
      signers: signers.length ? signers : [sole ? v(p.orgName) : LINE],
    },
    articles: [
      { title: "Účel", items: [
        `Smernica upravuje postup ${S.g} pri zisťovaní verejne dostupných údajov o obchodných partneroch pred uzavretím obchodu a pri zaznamenávaní zistených skutočností vrátane času ich zistenia.`,
        `Účelom Smernice je zabezpečiť postup s primeranou obozretnosťou v obchodných vzťahoch, najmä so zreteľom na ručenie za daň podľa §${NB}69 ods.${NB}13 a §${NB}69b zákona č.${NB}222/2004 Z.${NB}z. o dani z pridanej hodnoty v znení neskorších predpisov.`,
        "Výsledok preverenia je podkladom na rozhodnutie. Nepredstavuje záruku, že obchodný partner splní svoje záväzky.",
      ] },
      { title: "Rozsah a čas preverovania", items: [
        `Preverovaniu podliehajú dodávatelia aj odberatelia ${S.g}, a to právnické osoby aj fyzické osoby – podnikatelia (ďalej len „Obchodný partner“).`,
        `Nový Obchodný partner sa preveruje pred uzavretím zmluvy, prvou objednávkou alebo prvou platbou, podľa toho, čo nastane skôr${amount}.`,
        `Obchodní partneri, s ktorými ${S.n} ${sole ? "spolupracoval" : "spolupracovala"} pred nadobudnutím účinnosti Smernice a ktorí neboli preverení postupom podľa Smernice, sa preveria po nadobudnutí jej účinnosti v rozsahu interných nariadení ${S.g}.`,
        "Bez ohľadu na hodnotu obchodu sa Obchodný partner preveruje vždy, ak požaduje platbu vopred, platbu v hotovosti alebo úhradu na iný bankový účet než dovtedy.",
        `Preverenie stáleho Obchodného partnera sa opakuje ${p.repeatMonths ? `${p.repeatMonths === 3 ? "každé" : "každých"} ${p.repeatMonths}${NB}${p.repeatMonths === 3 ? "mesiace" : "mesiacov"}` : "každých ____ mesiacov"}.`,
        "Preverovaniu nepodliehajú štátne orgány, obce, banky, poisťovne a dodávatelia energií, ak neexistuje osobitný dôvod na ich preverenie.",
      ] },
      { title: "Osoby poverené preverovaním", items: [
        `Preverovanie vykonáva ${sole ? "Podnikateľ alebo ním poverený zamestnanec" : "zamestnanec poverený Spoločnosťou"} (ďalej len „Poverený zamestnanec“) pod vlastným prihlásením. Prihlasovacie údaje nesmie sprístupniť inej osobe.`,
        sole && !p.employees
          ? "Ak je Poverený zamestnanec k Obchodnému partnerovi v blízkom alebo inom osobnom vzťahu, uvedie to v poznámke k preverení."
          : `Ak je Poverený zamestnanec k Obchodnému partnerovi v blízkom alebo inom osobnom vzťahu, preverenie vykoná iný zamestnanec alebo ${body}.`,
      ] },
      { title: "Postup pri preverovaní", items: [
        "Poverený zamestnanec zadá IČO Obchodného partnera do aplikácie Obozretne a skontroluje údaje zistené z registrov.",
        "Ak je Obchodný partner platiteľom dane z pridanej hodnoty, Poverený zamestnanec overí, či je jeho bankový účet uvedený v zozname účtov platiteľov dane.",
        "Poverený zamestnanec posúdi okolnosti obchodu, najmä cenu, spôsob platby, prepravu, dokumentáciu, časový tlak a oprávnenie osoby konajúcej za Obchodného partnera.",
        "Ak niektorý register v čase preverenia neodpovedá, Poverený zamestnanec overí údaje ručne v príslušnom registri alebo preverenie zopakuje.",
        "Ak z výsledku preverenia vyplývajú nejasnosti, Poverený zamestnanec si od Obchodného partnera vyžiada vysvetlenie a zaznamená ho.",
      ] },
      { title: "Rozhodovanie o obchode", items: [
        `Poverený zamestnanec vyhotoví protokol o preverení (ďalej len „Protokol“) a výsledok postúpi osobe zodpovednej za obchod, ak interné nariadenia ${S.g} neurčujú inak.`,
        `Osoba zodpovedná za obchod, ktorú ${S.n} ${sole ? "poveril" : "poverila"}, rozhodne o uzavretí obchodu v súlade s internými nariadeniami ${S.g}.`,
        "Rozhodnutie o obchode nie je možné delegovať na inú osobu.",
        "Výsledok z aplikácie má výlučne podkladový charakter a rozhodnutie o obchode nenahrádza.",
      ] },
      { title: "Evidencia a uchovávanie Protokolov", items: [
        "Protokol podpíše zamestnanec, ktorý ho vyhotovil. Podpísaný Protokol sa uloží do samostatnej evidencie vedenej v elektronickej alebo listinnej podobe.",
        `Protokoly sa uchovávajú 10${NB}rokov, rovnako dlho ako súvisiace účtovné doklady.`,
        "Vyhotovený Protokol nemožno dodatočne meniť. Pri zmene údajov sa vykoná nové preverenie s novým dátumom.",
      ] },
      { title: "Osobné údaje a mlčanlivosť", items: [
        "Údaje o Obchodných partneroch a členoch ich štatutárnych orgánov sa používajú výlučne na posúdenie obchodu, a to v nevyhnutnom rozsahu.",
        `Výsledky preverenia sa neposkytujú tretím osobám s výnimkou úradov, súdov, audítora, účtovníka a advokáta ${S.g}.`,
        "Preverovanie súkromných osôb mimo obchodného vzťahu je zakázané.",
      ] },
      { title: "Záverečné ustanovenia", items: [
        ...(annex ? ["Smernica je záväzná pre všetkých zamestnancov, ktorí obchody pripravujú alebo uzatvárajú. Záväzok dodržiavať Smernicu potvrdia podpisom v prílohe."] : []),
        `Výnimku zo Smernice môže povoliť len ${body} alebo iná oprávnená osoba, a to písomne a s odôvodnením.`,
        "Osoba zodpovedná za dodržiavanie Smernice raz ročne skontroluje jej dodržiavanie a výsledok kontroly zaznamená.",
        `Ak je ${S.n} povinnou osobou podľa zákona č.${NB}297/2008 Z.${NB}z. o ochrane pred legalizáciou príjmov z trestnej činnosti a o ochrane pred financovaním terorizmu, overovanie klientov sa riadi ${sole ? "jeho" : "jej"} programom vlastnej činnosti. Smernica tento program nenahrádza.`,
      ] },
    ],
    ...(annex ? { annex: { title: "Príloha – Oboznámenie zamestnancov so Smernicou", text: "Svojím podpisom potvrdzujem, že som sa oboznámil(a) so Smernicou o preverovaní obchodných partnerov a zaväzujem sa ju dodržiavať." } } : {}),
  };
}

/** Čo ešte chýba pred podpisom (v texte je namiesto toho čiara). */
export function policyGaps(p: PolicySettings): string[] {
  const g: string[] = [];
  if (!p.orgName || !p.ico || !p.address) g.push("údaje firmy");
  if (!p.checkers) g.push("kto preveruje");
  if (!p.deciders) g.push("kto rozhoduje o obchodoch");
  if (!p.responsible) g.push("kto zodpovedá za dodržiavanie");
  if (p.minAmount === undefined) g.push("od akej hodnoty obchodu");
  if (!p.repeatMonths) g.push("ako často preverenie opakovať");
  if (!p.effectiveFrom) g.push("dátum účinnosti");
  if (p.effectiveFrom && p.signedAt && p.effectiveFrom < p.signedAt) g.push("účinnosť nemôže byť skôr ako podpis");
  return g;
}
