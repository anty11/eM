import type { CheckResult, CompanyProfile, KeyFact } from "./types";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK", { day: "numeric", month: "numeric", year: "numeric" }) : "");
const monthsSince = (iso?: string) => (iso ? (Date.now() - +new Date(iso)) / (30.44 * 864e5) : NaN);

function ageText(iso?: string): string {
  if (!iso) return "";
  const from = new Date(iso);
  const now = new Date();
  let m = (now.getFullYear() - from.getFullYear()) * 12 + (now.getMonth() - from.getMonth());
  if (now.getDate() < from.getDate()) m--;
  const y = Math.floor(m / 12);
  const mm = m % 12;
  const yw = y === 1 ? "rok" : y >= 2 && y <= 4 ? "roky" : "rokov";
  const mw = mm === 1 ? "mesiac" : mm >= 2 && mm <= 4 ? "mesiace" : "mesiacov";
  return [y ? `${y} ${yw}` : "", mm ? `${mm} ${mw}` : ""].filter(Boolean).join(" ") || "menej ako mesiac";
}

const unavailable = (c?: CheckResult) => !c || c.status === "error" || (c.status === "manual" && c.automated === false && c.id.startsWith("fs-"));

/** Prehľad odpovedí na kľúčové otázky – zobrazuje sa na začiatku výsledku a v PDF. */
export function keyFacts(p: CompanyProfile, checks: CheckResult[]): KeyFact[] {
  const c = (id: string) => checks.find((x) => x.id === id);
  const rpo = c("rpo"), ruz = c("ruz"), vat = c("fs-vat"), ids = c("fs-ids"), dppo = c("fs-dppo");
  const debt = c("fs-debtors"), soc = c("socpoist"), ins = c("insolvency");
  const rd = (ruz?.data || {}) as any;
  const facts: KeyFact[] = [];

  // 1. Účtovná závierka / daňové priznanie
  {
    const dp = (dppo?.data || {}) as any;
    const taxPart = dp.filed ? ` Daňové priznanie${dp.year ? ` za ${dp.year}` : ""} podané${dp.via === "ruz" ? " (podľa závierky uloženej v RÚZ" : " (zoznam FS"}${dp.tax !== undefined && dp.tax !== null && dp.tax !== "" ? `; daň ${typeof dp.tax === "number" ? dp.tax.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u00a0\u202f]/g, " ") : dp.tax} €` : ""}).` : "";
    let f: KeyFact;
    if (!ruz || ruz.status === "error") f = { id: "filed", question: "Podala účtovnú závierku / daňové priznanie?", answer: "Nepodarilo sa overiť – skontrolujte v RÚZ.", tone: "unknown" };
    else if (rd.dissolutionRisk)
      f = {
        id: "filed",
        question: "Podala účtovnú závierku / daňové priznanie?",
        answer: `NIE – závierka chýba za ${rd.missingPeriods} po sebe idúce účtovné obdobia${rd.lastFiledYear ? ` (posledná za rok ${rd.lastFiledYear})` : ""}. Dve a viac období je dôvodom na zrušenie spoločnosti súdom (§ 68b ods. 1 písm. c) ObZ).${taxPart}`,
        tone: "bad",
      };
    else if (rd.incomplete || (!rd.lastFiledYear && rd.duePeriods >= 6))
      f = { id: "filed", question: "Podala účtovnú závierku / daňové priznanie?", answer: `Nepodarilo sa spoľahlivo overiť – ${rd.incomplete ? "detail závierok sa nenačítal, zopakujte zdroj alebo" : "register neobsahuje žiadnu závierku zavedenej spoločnosti,"} skontrolujte priamo v RÚZ.${taxPart}`, tone: "unknown" };
    else if (!rd.lastFiledYear) {
      const young = rd.duePeriods === 0 || (rd.duePeriods === undefined && monthsSince(p.established) < 24);
      f = {
        id: "filed",
        question: "Podala účtovnú závierku / daňové priznanie?",
        answer: young
          ? `Zatiaľ nie – spoločnosť vznikla ${d(p.established)}, lehota na prvú závierku${rd.firstDuePeriod ? ` (za rok ${rd.firstDuePeriod})` : ""} ešte neuplynula.`
          : `NIE – chýba prvá účtovná závierka${rd.firstDuePeriod ? ` za rok ${rd.firstDuePeriod}` : ""}.`,
        tone: young ? "neutral" : "warn",
      };
    } else
      f = {
        id: "filed",
        question: "Podala účtovnú závierku / daňové priznanie?",
        answer: `${rd.filedExpected ? "Áno" : "Oneskorene"} – posledná závierka za rok ${rd.lastFiledYear}${rd.lastFiledOn ? `, uložená ${d(rd.lastFiledOn)}` : ""}${!rd.filedExpected && rd.expectedYear ? `; chýba závierka za ${rd.expectedYear}` : ""}.${taxPart}`,
        tone: rd.filedExpected ? "good" : "warn",
      };
    f.source = "Register účtovných závierok" + (dp.filed ? ", Finančná správa" : "");
    facts.push(f);
  }

  // 2. Konanie o zrušení / výmaze / likvidácii
  {
    const hit = (rpo?.data as any)?.dissolution || (ins?.data as any)?.dissolution;
    const text = (rpo?.data as any)?.dissolutionText || (ins?.data as any)?.dissolutionText;
    const pending = !ins || ins.status === "manual" || ins.status === "error";
    const insolvent = !hit && ins?.status === "critical" && (ins?.data as any)?.insolvent !== false;
    facts.push({
      id: "dissolution",
      question: "Je vedené konanie o zrušení, výmaze alebo likvidácii?",
      answer: hit
        ? `ÁNO – ${text || "zápis v registri úpadcov a likvidácií"}.`
        : insolvent
          ? "Konanie o zrušení nie je, ale je vedené INSOLVENČNÉ konanie (konkurz / reštrukturalizácia)."
          : pending
            ? "V obchodnom registri bez záznamu; register likvidácií treba potvrdiť manuálne."
            : "Nie – bez záznamu v obchodnom registri ani v registri likvidácií.",
      tone: hit || insolvent ? "bad" : pending ? "unknown" : "good",
      source: "Obchodný register (RPO), REPLIK",
    });
  }

  // 3. Typ a vek spoločnosti
  facts.push({ id: "form", question: "Typ spoločnosti", answer: p.legalForm || "–", tone: "neutral", source: "Obchodný register" });
  {
    const m = monthsSince(p.established);
    facts.push({
      id: "age",
      question: "Vek spoločnosti",
      answer: p.terminated ? `Zanikla ${d(p.terminated)}` : p.established ? `${ageText(p.established)} (vznik ${d(p.established)})` : "–",
      tone: p.terminated ? "bad" : m < 12 ? "warn" : m < 24 ? "neutral" : "good",
      source: "Obchodný register",
    });
  }

  // 4. Predmet činnosti
  {
    const acts = p.activities || [];
    facts.push({
      id: "activity",
      question: "Predmet obchodnej činnosti",
      answer: [p.mainActivity ? `Hlavná činnosť: ${p.mainActivity}` : "", acts.length ? `${acts.length} ${acts.length === 1 ? "predmet" : acts.length < 5 ? "predmety" : "predmetov"} podnikania v registri (zoznam nižšie)` : ""].filter(Boolean).join(". ") || "–",
      tone: "neutral",
      source: "Obchodný register, ŠÚ SR",
    });
  }

  // 5. Posledná zmena vlastníctva
  {
    const owners = p.owners || [];
    const isAs = /akciov/i.test(p.legalForm || "");
    const m = monthsSince(p.lastOwnershipChange);
    facts.push({
      id: "ownership",
      question: "Dátum poslednej zmeny vlastníctva",
      answer: p.lastOwnershipChange
        ? `${d(p.lastOwnershipChange)}${owners.length ? ` – súčasní vlastníci: ${owners.map((o) => o.name).join(", ")}` : ""}`
        : isAs
          ? "Akcionári akciovej spoločnosti sa v obchodnom registri nezverejňujú (okrem jediného akcionára)."
          : "V registri nie sú údaje o spoločníkoch.",
      tone: p.lastOwnershipChange ? (m < 6 ? "warn" : "neutral") : "unknown",
      source: "Obchodný register",
    });
  }

  // 6. Posledná zmena štatutárneho orgánu
  {
    const m = monthsSince(p.lastStatutoryChange);
    facts.push({
      id: "statutory",
      question: "Dátum poslednej zmeny štatutárneho orgánu",
      answer: p.lastStatutoryChange
        ? `${d(p.lastStatutoryChange)}${p.statutory?.length ? ` – súčasný štatutár: ${p.statutory.map((s) => s.name).join(", ")}` : ""}`
        : "–",
      tone: p.lastStatutoryChange ? (m < 6 ? "warn" : "neutral") : "unknown",
      source: "Obchodný register",
    });
  }

  // 6b. Ďalšie firmy osôb (prepojenia) – len keď je zdroj v preverení (od v2.11.33 zaparkovaný)
  if (c("persons")) {
    const pc = c("persons");
    const pd = (pc?.data || {}) as any;
    const links = (pd.persons || []) as { companies: { name: string; verified: boolean; risky: boolean; flags: string[]; terminated?: string }[] }[];
    const comps = links.flatMap((l) => l.companies);
    const uniq = comps.filter((x, i, arr) => arr.findIndex((y) => y.name === x.name) === i);
    const risky = uniq.filter((x) => x.verified && x.risky);
    let f: KeyFact;
    if (!pc || pc.status === "error" || pc.status === "pending") f = { id: "persons", question: "Majú štatutári a spoločníci ďalšie firmy s negatívnym záznamom?", answer: "Nepodarilo sa overiť – vyhľadajte osoby v Obchodnom registri.", tone: "unknown" };
    else if (pc.status === "info" && !links.length) f = { id: "persons", question: "Majú štatutári a spoločníci ďalšie firmy s negatívnym záznamom?", answer: "V registri nie je zapísaná fyzická osoba, ktorej ďalšie firmy by sa dali preveriť.", tone: "neutral" };
    else if (risky.length)
      f = { id: "persons", question: "Majú štatutári a spoločníci ďalšie firmy s negatívnym záznamom?", answer: `ÁNO – ${risky.length} z ${uniq.length} ďalších firiem: ${risky.slice(0, 3).map((x) => `${x.name} (${x.flags.filter((g) => !/^zanikla/.test(g)).join(", ")})`).join("; ")}.`, tone: "bad" };
    else if (!uniq.length) f = { id: "persons", question: "Majú štatutári a spoločníci ďalšie firmy s negatívnym záznamom?", answer: "Nie – osoby nemajú v registri ďalšie firmy (mimo menovcov s iným bydliskom).", tone: "good" };
    else f = { id: "persons", question: "Majú štatutári a spoločníci ďalšie firmy s negatívnym záznamom?", answer: `Nie – ${uniq.length} ${uniq.length === 1 ? "ďalšia firma" : uniq.length <= 4 ? "ďalšie firmy" : "ďalších firiem"} bez negatívneho záznamu v sledovaných registroch${uniq.some((x) => !x.verified) ? " (časť zhoda len podľa mena)" : ""}.`, tone: "good" };
    f.source = "RPO – vyhľadávanie podľa osoby";
    facts.push(f);
  }

  // 7. Spoľahlivý platiteľ DPH
  {
    let f: KeyFact;
    const idsVal = String(((ids?.data as any)?.row && Object.values((ids!.data as any).row).find((v) => /spo[lľ]ahliv/i.test(String(v)))) || "");
    if (unavailable(vat)) f = { id: "vat", question: "Je spoľahlivý platiteľ DPH?", answer: "Automaticky neoverené – skontrolujte v zoznamoch Finančnej správy.", tone: "unknown" };
    else if (vat!.status === "manual" && !(vat!.data as any)?.cancelledOn) f = { id: "vat", question: "Je spoľahlivý platiteľ DPH?", answer: `Zoznamy Finančnej správy neodpovedali – podľa EÚ VIES ${p.icDph ? `je registrovaný platiteľ ${p.icDph}` : "nie je platiteľom DPH"}; dôvody na zrušenie registrácie overte manuálne.`, tone: "unknown" };
    else if (vat!.status === "critical") f = { id: "vat", question: "Je spoľahlivý platiteľ DPH?", answer: "NIE – u platiteľa nastali dôvody na zrušenie registrácie DPH (riziko ručenia za DPH).", tone: "bad" };
    else if ((vat!.data as any)?.cancelledOn || (/bola zrušená|zrušená dňa|registrácia zanikla|vymazan/i.test(vat!.summary) && !p.icDph)) {
      const vd = (vat!.data as any) || {};
      const when = vd.cancelledOn ? String(vd.cancelledOn).replace(/^(\d{4})-(\d{2})-(\d{2}).*/, (_, y, mo, d) => `${Number(d)}. ${Number(mo)}. ${y}`) : "";
      f = { id: "vat", question: "Je spoľahlivý platiteľ DPH?", answer: `NIE – registrácia pre DPH bola zrušená${when ? ` dňa ${when}` : ""}${vd.deletedExOfficio ? " z úradnej moci (vymazaný platiteľ podľa § 52 ods. 8 daňového poriadku)" : ""}${/menej/i.test(idsVal) ? `; index daňovej spoľahlivosti: ${idsVal}` : ""}.`, tone: "bad" };
    }
    else if (!p.icDph) f = { id: "vat", question: "Je spoľahlivý platiteľ DPH?", answer: `Nie je platiteľom DPH${/menej/i.test(idsVal) ? ` (index daňovej spoľahlivosti: ${idsVal})` : ""}.`, tone: /menej/i.test(idsVal) ? "warn" : "neutral" };
    else if (/menej/i.test(idsVal)) f = { id: "vat", question: "Je spoľahlivý platiteľ DPH?", answer: `Registrovaný platiteľ ${p.icDph}, ale index daňovej spoľahlivosti: ${idsVal}.`, tone: "warn" };
    else f = { id: "vat", question: "Je spoľahlivý platiteľ DPH?", answer: `Áno – registrovaný platiteľ DPH ${p.icDph} bez dôvodov na zrušenie registrácie${idsVal ? `, index daňovej spoľahlivosti: ${idsVal}` : ""}.`, tone: "good" };
    f.source = "Finančná správa";
    facts.push(f);
  }

  // 8. Nedoplatky
  {
    const bad = [debt?.status === "critical" ? "daňový dlžník" : "", soc?.status === "critical" ? "dlžník Sociálnej poisťovne" : ""].filter(Boolean);
    const unknown = unavailable(debt) || !soc || soc.status === "manual" || soc.status === "error";
    facts.push({
      id: "arrears",
      question: "Má nedoplatky na daniach alebo v Sociálnej poisťovni?",
      answer: bad.length ? `ÁNO – ${bad.join(", ")}.` : unknown ? "V dostupných zoznamoch bez záznamu; niektorý zdroj neodpovedal – pri ňom platí posledný záznam z našej zálohy s dátumom." : "Nie – nie je v zozname daňových dlžníkov ani dlžníkov Sociálnej poisťovne.",
      tone: bad.length ? "bad" : unknown ? "unknown" : "good",
      source: "Finančná správa, Sociálna poisťovňa",
    });
  }

  // 9. AML – sankčné zoznamy (vlastný index) a voliteľne PEP (dilisense)
  {
    const sc = c("sanctions");
    const pc = c("aml");
    const pcDone = pc && pc.status !== "pending" && !(pc.data as any)?.onDemand ? pc : undefined;
    const pp = c("pep");
    const all = [sc, pp, pcDone].filter((x): x is CheckResult => Boolean(x && x.status !== "pending"));
    const hasPep = Boolean(pcDone || (pp && pp.status !== "pending"));
    if (all.length) {
      const q = hasPep ? "Je subjekt alebo jeho osoby na sankčnom zozname, prípadne politicky exponovaná osoba?" : "Je subjekt alebo jeho osoby na sankčnom zozname?";
      const crit = all.find((x) => x.status === "critical");
      const pep = all.some((x) => x.findings.some((f) => /Politicky exponovan/.test(f.text)));
      const f: KeyFact = crit
        ? { id: "aml", question: q, answer: `ÁNO – ${crit.findings.find((x) => x.severity === "critical")?.text || "zhoda so sankčným zoznamom"}`, tone: "bad" }
        : all.some((x) => x.status === "manual")
          ? { id: "aml", question: q, answer: "Možná zhoda len podľa mena – posúďte, či ide o tú istú osobu.", tone: "warn" }
          : all.some((x) => x.status === "error" || x.status === "info")
            ? { id: "aml", question: q, answer: all.some((x) => x.status === "info" && /pripravuj/.test(x.summary)) ? "Zoznamy sa pripravujú – overte na sanctionsmap.eu." : all.some((x) => x.status === "error") ? "Nepodarilo sa úplne overiť – skúste znova." : pep ? "Sankcie bez zhody; niektorá osoba je pravdepodobne politicky exponovaná – pri AML zvýšená starostlivosť." : "Bez zhody so sankčnými zoznamami EÚ, OSN, USA a UK.", tone: all.some((x) => x.status === "error" || /pripravuj/.test(x.summary)) ? "unknown" : pep ? "warn" : "good" }
            : pep
              ? { id: "aml", question: q, answer: "Sankcie bez zhody; niektorá osoba je pravdepodobne politicky exponovaná – pri AML zvýšená starostlivosť.", tone: "warn" }
              : { id: "aml", question: q, answer: `Nie – bez zhody so sankčnými zoznamami EÚ, OSN, USA a UK${hasPep ? " ani so zoznamom PEP" : ""}.`, tone: "good" };
      facts.push({ ...f, source: "Sankčné zoznamy EÚ, OSN, USA, UK" + (hasPep ? "; PEP" : "") });
    }
  }
  return facts;
}
