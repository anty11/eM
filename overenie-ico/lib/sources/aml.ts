import { runCheck } from "../check";
import { dilisense, dilisenseKey } from "../aml/dilisense";
import { withBudget } from "../aml/budget";
import { LISTS, listsMeta, ownLists, type ListId } from "../aml/lists";
import { loadPepIndex, ownPep, pepMeta } from "../aml/pep";
import { dobCompare, nameScore, nameTokens } from "../aml/match";
import { SOURCE_LABEL, sourceName, type AmlHit, type AmlProvider } from "../aml/provider";
import { sq } from "../searchlog";
import type { CheckResult, CompanyProfile, Ctx, Finding, SearchQuery } from "../types";

/**
 * AML – dve kontroly nad spoločným vyhodnotením zhôd:
 *  - `sanctions` – VLASTNÉ sankčné zoznamy EÚ, OSN, OFAC, UK (`lib/aml/lists.ts`, denný index, bez poplatkov) – v každom preverení,
 *  - `aml` – voliteľný externý poskytovateľ dilisense (PEP, kriminálne zoznamy; spoplatnené, na požiadanie) – len s kľúčom.
 * Preveruje sa subjekt (aj predchádzajúce obchodné mená), štatutári, spoločníci a koneční užívatelia výhod z RPVS.
 * Poskytovateľ vracia aj voľné (fuzzy) zhody; tie sa tu prefiltrujú vlastným porovnaním mien (`lib/aml/match.ts`):
 *  - zhoda so sankčným / kriminálnym zoznamom: subjekt s takmer zhodným menom, osoba s menom aj dátumom narodenia → KRITICKÉ
 *  - zhoda len podľa mena (RPO dátum narodenia osôb nezverejňuje) → „možná zhoda“ na manuálne posúdenie (falošná zhoda
 *    menovca sa označí „bez záznamu“, potvrdená zhoda ako nález)
 *  - PEP → upozornenie bez bodov (pri AML znamená zvýšenú starostlivosť, nie negatívny záznam)
 * Bez kľúča DILISENSE_API_KEY sa kontrola nespúšťa (`amlEnabled`). Volania sú spoplatnené, preto sa AML predvolene spúšťa NA POŽIADANIE
 * (v preverení je položka s tlačidlom „Spustiť AML preverenie“, `amlOnDemand`); automaticky v každom preverení len s `AML_AUTO=1`.
 * Pamäť výsledkov a mesačný strop volaní: `lib/aml/budget.ts`.
 */
export const SANCTIONS_META = {
  id: "sanctions",
  category: "aml" as const,
  name: "Sankčné zoznamy (EÚ, OSN, USA, UK)",
  source: "Vlastný denný index oficiálnych zoznamov – EÚ (FSF), OSN, OFAC SDN, UK FCDO",
  sourceUrl: "https://www.sanctionsmap.eu",
};

export const PEP_META = {
  id: "pep",
  category: "aml" as const,
  name: "Politicky exponované osoby (PEP)",
  source: "Vlastný denný zoznam z Wikidata (CC0) – funkcie podľa § 6 zákona 297/2008, SK, susedné krajiny, EÚ, hlavy štátov",
  sourceUrl: "https://www.wikidata.org",
};

export const AML_META = {
  id: "aml",
  category: "aml" as const,
  name: "PEP a kriminálne záznamy (dilisense)",
  source: "dilisense – sankcie EÚ, OSN, OFAC (USA), UK a ďalšie, PEP, kriminálne zoznamy",
  sourceUrl: "https://www.sanctionsmap.eu",
};

export const amlEnabled = () => Boolean(dilisenseKey());
/** AML v každom preverení automaticky (inak na požiadanie tlačidlom). */
export const amlAuto = () => process.env.AML_AUTO === "1";

export interface AmlSubject {
  name: string;
  kind: "P" | "E";
  /** úlohy osoby / subjektu (štatutár, spoločník, KUV …) */
  roles: string[];
  dob?: string;
}

/** Najviac toľko mien sa preverí v jednom preverení (každé meno = jedno spoplatnené volanie). */
export const AML_MAX_SUBJECTS = 12;

/** Zoznam mien na preverenie z profilu subjektu a KUV z RPVS – bez duplicít (porovnanie bez diakritiky, titulov a právnej formy). */
export function amlSubjects(profile: CompanyProfile, kuv: string[] = []): AmlSubject[] {
  const out: AmlSubject[] = [];
  const add = (name: string | undefined, kind: "P" | "E", role: string, dob?: string) => {
    const n = String(name || "").replace(/\s+/g, " ").trim();
    if (n.length < 3) return;
    const k = (x: string, t: "P" | "E") => `${t}:${nameTokens(x, t).join(" ")}`;
    const ex = out.find((s) => k(s.name, s.kind) === k(n, kind));
    if (ex) {
      if (!ex.roles.includes(role)) ex.roles.push(role);
      if (!ex.dob && dob) ex.dob = dob;
      return;
    }
    out.push({ name: n, kind, roles: [role], dob });
  };
  add(profile.name, "E", "preverovaný subjekt");
  for (const f of (profile.formerNames || []).slice(0, 2)) add(f, "E", "predchádzajúce obchodné meno");
  for (const p of profile.statutory || []) add(p.name, p.entity ? "E" : "P", p.role || "štatutár");
  for (const p of profile.owners || []) add(p.name, p.entity ? "E" : "P", p.role || "spoločník");
  for (const k of kuv) add(k, "P", "konečný užívateľ výhod (RPVS)");
  return out.slice(0, AML_MAX_SUBJECTS);
}

export interface AmlMatch {
  subject: string;
  roles: string[];
  kind: "P" | "E";
  hit: AmlHit;
  score: number;
  /** strong = zhoda aj podľa dátumu narodenia (osoba) alebo takmer zhodného mena (subjekt); possible = len podľa mena */
  strength: "strong" | "possible";
}

/** Vyhodnotí odpoveď poskytovateľa pre jedno meno: zhody, ktoré obstoja, a počet vylúčených (iné meno / iný dátum narodenia). */
export function classifyHits(s: AmlSubject, hits: AmlHit[]): { matches: AmlMatch[]; excluded: number } {
  const matches: AmlMatch[] = [];
  let excluded = 0;
  for (const h of hits) {
    if (s.kind === "P" && h.entityType === "ENTITY") {
      excluded++;
      continue;
    }
    const score = Math.max(...[h.name, ...h.aliases].filter(Boolean).map((c) => nameScore(s.name, c, s.kind)), 0);
    const dob = dobCompare(s.dob, h.dob);
    if (score < 0.9 || dob === "differ") {
      excluded++;
      continue;
    }
    const strong = s.kind === "E" ? score >= 0.97 : score >= 0.95 && dob === "same";
    matches.push({ subject: s.name, roles: s.roles, kind: s.kind, hit: h, score, strength: strong ? "strong" : "possible" });
  }
  return { matches, excluded };
}

const who = (m: AmlMatch) => `${m.subject} (${m.roles.join(", ")})`;
const hitLine = (m: AmlMatch) => {
  const h = m.hit;
  const extra = [
    sourceName(h.sourceId),
    h.pepType ? h.pepType.toLowerCase() : "",
    h.positions?.length ? h.positions.slice(0, 2).join("; ") : "",
    h.dob?.length ? `nar. ${h.dob[0]}` : "",
    h.citizenship?.length ? h.citizenship.slice(0, 2).join(", ") : "",
    h.listedOn ? `zaradený ${h.listedOn}` : "",
  ].filter(Boolean);
  return `„${h.name}“ – ${extra.join(", ")}`;
};

/** Pre test a samostatné AML preverenie: preverí zoznam mien u poskytovateľa a zostaví výsledok kontroly. */
export async function screenSubjects(subjects: AmlSubject[], provider: AmlProvider = dilisense, checkName = AML_META.name): Promise<Omit<CheckResult, keyof typeof AML_META | "checkedAt" | "durationMs" | "automated">> {
  const queries: SearchQuery[] = [];
  const matches: AmlMatch[] = [];
  const failed: string[] = [];
  // po 4 súbežne – poskytovateľ uvádza len mesačnú kvótu, nie limit za sekundu
  for (let i = 0; i < subjects.length; i += 4) {
    await Promise.all(
      subjects.slice(i, i + 4).map(async (s) => {
        try {
          const r = await provider.screen({ name: s.name, kind: s.kind, dob: s.dob });
          const c = classifyHits(s, r.hits);
          matches.push(...c.matches);
          queries.push(sq(s.kind === "E" ? "obchodného mena" : "mena osoby", `${s.name} – ${s.roles.join(", ")}`, r.total, c.matches.length, undefined, c.excluded ? `${c.excluded} voľných zhôd vylúčených (iné meno alebo dátum narodenia)` : undefined));
        } catch (e) {
          failed.push(s.name);
          queries.push(sq(s.kind === "E" ? "obchodného mena" : "mena osoby", `${s.name} – ${s.roles.join(", ")}`, null, 0, undefined, `chyba: ${(e as Error).message.slice(0, 120)}`));
        }
      }),
    );
  }
  if (subjects.length && failed.length === subjects.length) throw new Error(`AML poskytovateľ neodpovedal (${failed.length} ${failed.length === 1 ? "meno" : "mien"})`);

  const search = [
    {
      dataset: `AML zoznamy – ${provider.label}`,
      queries,
      rule: "osoba: všetky slová mena (bez diakritiky, s toleranciou prepisu) a dátum narodenia, ak je známy; subjekt: obchodné meno bez právnej formy",
    },
  ];
  const bad = matches.filter((m) => m.hit.sourceType === "SANCTION" || m.hit.sourceType === "CRIMINAL");
  const strong = bad.filter((m) => m.strength === "strong");
  const possible = bad.filter((m) => m.strength === "possible");
  const peps = matches.filter((m) => m.hit.sourceType === "PEP");
  const pepText = peps.length ? ` Politicky exponované osoby (možná zhoda podľa mena): ${[...new Set(peps.map(who))].join("; ")} – pri AML zvýšená starostlivosť.` : "";
  const failText = failed.length ? ` Nepreverené pre chybu poskytovateľa: ${failed.join(", ")}.` : "";
  const data = {
    provider: provider.id,
    subjects: subjects.map((s) => ({ name: s.name, kind: s.kind, roles: s.roles })),
    matches: matches.map((m) => ({ subject: m.subject, roles: m.roles, strength: m.strength, score: m.score, type: m.hit.sourceType, list: sourceName(m.hit.sourceId), name: m.hit.name, dob: m.hit.dob, citizenship: m.hit.citizenship, pepType: m.hit.pepType, positions: m.hit.positions, listedOn: m.hit.listedOn, details: m.hit.details })),
    failed,
  };
  const pepFindings: Finding[] = [...new Map(peps.map((m) => [m.subject, m])).values()].map((m) => ({
    severity: "warning",
    text: `Politicky exponovaná osoba – ${who(m)}: možná zhoda s ${hitLine(m)}`,
    penalty: 0,
    ask: "Overte totožnosť osoby (dátum narodenia) a pri AML uplatnite zvýšenú starostlivosť (pôvod finančných prostriedkov).",
  }));

  if (strong.length) {
    const f: Finding[] = [...new Map(strong.map((m) => [m.subject + m.hit.sourceId, m])).values()].map((m) => ({
      severity: "critical",
      text: `${m.hit.sourceType === "SANCTION" ? "Sankčný zoznam" : "Kriminálny záznam"} – ${who(m)}: zhoda s ${hitLine(m)}`,
      penalty: 100,
    }));
    return {
      search,
      status: "critical",
      summary: `ZHODA: ${strong.length === 1 ? "1 záznam" : `${strong.length} záznamy`} v ${[...new Set(strong.map((m) => SOURCE_LABEL[m.hit.sourceType]))].join(" a ")} (${[...new Set(strong.map(who))].join("; ")}). Obchod nerealizujte bez právneho posúdenia; pri sankciách platí zákaz sprístupniť prostriedky.${pepText}${failText}`,
      findings: [...f, ...pepFindings],
      data,
    };
  }
  if (possible.length)
    return {
      search,
      status: "manual",
      summary: `Možná zhoda len podľa mena – treba posúdiť, či ide o tú istú osobu (porovnajte dátum narodenia, štátnu príslušnosť): ${possible.map((m) => `${who(m)} ↔ ${hitLine(m)}`).join("; ")}. Ak ide o menovca, označte „bez záznamu“.${pepText}${failText}`,
      findings: pepFindings,
      data: { ...data, penaltyIfFound: 100, severityIfFound: "critical" },
    };
  if (failed.length)
    return {
      search,
      status: "error",
      summary: `Preverenie nie je úplné.${failText} Bez zhody: ${subjects.filter((s) => !failed.includes(s.name)).map((s) => s.name).join(", ") || "–"}.${pepText}`,
      findings: [{ severity: "warning", text: `${checkName}: časť mien sa nepodarilo preveriť – skúste znova`, penalty: 0 }, ...pepFindings],
      data,
    };
  return {
    search,
    status: peps.length ? "warning" : "ok",
    summary: `Bez zhody so sankčnými a kriminálnymi zoznamami (${subjects.length} ${subjects.length === 1 ? "meno" : subjects.length <= 4 ? "mená" : "mien"}: ${subjects.map((s) => s.name).join(", ")}).${pepText}`,
    findings: pepFindings,
    data,
  };
}

/** Mená na preverenie z kontextu (čaká na RPO a KUV z RPVS). */
async function subjectsOf(ctx: Ctx): Promise<AmlSubject[]> {
  if (ctx.amlSubjects) return ctx.amlSubjects.map((s) => ({ ...s, roles: [...s.roles] }));
  await ctx.rpoDone;
  const rpvs = await ctx.rpvsDone?.catch(() => undefined);
  const kuv = ((rpvs?.data as any)?.kuv || []) as string[];
  return amlSubjects(ctx.profile, kuv);
}

export async function checkAml(ctx: Ctx, provider: AmlProvider = withBudget(dilisense)): Promise<CheckResult> {
  return runCheck(AML_META, async () => {
    const subjects = await subjectsOf(ctx);
    if (!subjects.length) return { status: "info", summary: "Nie je čo preveriť – register neuvádza obchodné meno ani osoby.", findings: [] };
    return { ...(await screenSubjects(subjects, provider)), verifyUrl: AML_META.sourceUrl };
  });
}

/** Vlastné sankčné zoznamy – v každom preverení, bez poplatkov. Bez postaveného indexu „zoznamy sa pripravujú“ (informácia). */
/** Záloha za chýbajúci zoznam EÚ cez dilisense (spoplatnené, s pamäťou a mesačným stropom) – vypnúť `AML_EU_BACKUP=0`. */
export const euBackupEnabled = () => Boolean(dilisenseKey()) && process.env.AML_EU_BACKUP !== "0";

/**
 * Vlastné zoznamy + záloha: každé meno sa porovná s vlastným indexom a navyše u dilisense (len sankčné záznamy). Chyba zálohy
 * (vyčerpaný strop, výpadok) preverenie nezastaví – len sa zaznamená.
 */
function withEuBackup(own: AmlProvider, backup: AmlProvider, log: { used: number; failed: string[] }): AmlProvider {
  return {
    ...own,
    label: `${own.label} + záloha za zoznam EÚ: ${backup.label}`,
    async screen(q) {
      const a = await own.screen(q);
      try {
        const b = await backup.screen(q);
        log.used++;
        return { ...a, hits: [...a.hits, ...b.hits.filter((h) => h.sourceType === "SANCTION")] };
      } catch (e) {
        log.failed.push(`${q.name}: ${(e as Error).message.slice(0, 120)}`);
        return a;
      }
    },
  };
}

export async function checkSanctions(ctx: Ctx, provider: AmlProvider = ownLists, backup: AmlProvider = withBudget(dilisense)): Promise<CheckResult> {
  return runCheck(SANCTIONS_META, async () => {
    const meta = await listsMeta();
    const ok = Object.entries(meta?.lists || {}).filter(([, l]) => l?.count);
    if (!ok.length)
      return {
        status: "info",
        summary: "Sankčné zoznamy sa pripravujú (prvé načítanie nočnou úlohou, správca: Diagnostika → „Sankčné zoznamy – postaviť index teraz“). Overte na sanctionsmap.eu.",
        findings: [],
        verifyUrl: SANCTIONS_META.sourceUrl,
        search: [{ dataset: "Sankčné zoznamy EÚ, OSN, OFAC, UK (vlastný denný index)", queries: [], rule: "index zoznamov ešte nie je postavený – vyhľadávanie neprebehlo" }],
      };
    const subjects = await subjectsOf(ctx);
    if (!subjects.length) return { status: "info", summary: "Nie je čo preveriť – register neuvádza obchodné meno ani osoby.", findings: [], search: [{ dataset: "Sankčné zoznamy EÚ, OSN, OFAC, UK (vlastný denný index)", queries: [], rule: "register neuvádza meno subjektu ani osoby" }] };
    const missing = (Object.keys(LISTS) as ListId[]).filter((id) => !meta?.lists[id]?.count);
    const useBackup = missing.includes("EU") && euBackupEnabled();
    const blog = { used: 0, failed: [] as string[] };
    const r = await screenSubjects(subjects, useBackup ? withEuBackup(provider, backup, blog) : provider, SANCTIONS_META.name);
    const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "?");
    const state = ok.map(([id, l]) => `${id} ${l!.count.toLocaleString("sk-SK")} zázn. k ${d(l!.at)}`).join(", ");
    const backupText = useBackup
      ? blog.failed.length === subjects.length
        ? ` Záloha za zoznam EÚ (dilisense) neprebehla: ${blog.failed[0]} – zoznam EÚ overte na sanctionsmap.eu.`
        : ` Zoznam EÚ je dočasne nedostupný – nahradený overením cez dilisense (${blog.used} ${blog.used === 1 ? "meno" : blog.used <= 4 ? "mená" : "mien"}${blog.failed.length ? `, nepreverené: ${blog.failed.length}` : ""}).`
      : "";
    const stale = ok.some(([, l]) => Date.now() - +new Date(l!.at) > 3 * 864e5);
    if (r.search?.[0]) r.search[0].asOf = d(meta?.at);
    return {
      ...r,
      summary: `${r.summary} Zoznamy: ${state}.${missing.length && !useBackup ? ` Nenačítané: ${missing.join(", ")} (zdroj je dočasne nedostupný${missing.includes("EU") ? " – zoznam EÚ overte na sanctionsmap.eu" : ""}).` : ""}${backupText}${stale ? " Pozor: niektorý zoznam je starší ako 3 dni." : ""}`,
      verifyUrl: SANCTIONS_META.sourceUrl,
      data: { ...(r.data || {}), lists: meta?.lists, ...(useBackup ? { euBackup: { provider: backup.id, used: blog.used, failed: blog.failed } } : {}) },
    };
  });
}

/**
 * Politicky exponované osoby z vlastného zoznamu (Wikidata) – v každom preverení, bez poplatkov. Len osoby (štatutári, spoločníci,
 * KUV). Zhoda = upozornenie bez bodov (pri AML zvýšená starostlivosť), nie negatívny záznam.
 */
export async function checkPep(ctx: Ctx, provider: AmlProvider = ownPep): Promise<CheckResult> {
  return runCheck(PEP_META, async () => {
    const dataset = "Politicky exponované osoby (vlastný zoznam z Wikidata)";
    const meta = await pepMeta();
    const total = meta ? (await loadPepIndex())?.entries.length || 0 : 0;
    if (!meta || !total)
      return { status: "info", summary: "Zoznam PEP sa pripravuje (prvé načítanie nočnou úlohou, správca: Diagnostika → „Zoznam PEP – postaviť teraz“).", findings: [], search: [{ dataset, queries: [], rule: "zoznam ešte nie je postavený – vyhľadávanie neprebehlo" }] };
    const persons = (await subjectsOf(ctx)).filter((s) => s.kind === "P");
    if (!persons.length) return { status: "info", summary: "Register neuvádza fyzické osoby (štatutárov, spoločníkov, KUV) na porovnanie so zoznamom PEP.", findings: [], search: [{ dataset, queries: [], rule: "žiadna fyzická osoba na porovnanie" }] };
    const r = await screenSubjects(persons, provider, PEP_META.name);
    const m = ((r.data as any)?.matches || []) as { subject: string; roles: string[]; name: string; positions?: string[]; dob?: string[] }[];
    const asOf = new Date(meta.at).toLocaleDateString("sk-SK");
    if (r.search?.[0]) {
      r.search[0].dataset = dataset;
      r.search[0].total = total;
      r.search[0].asOf = asOf;
    }
    const tail = ` Zoznam: ${total.toLocaleString("sk-SK")} osôb k ${asOf}; rodinných príslušníkov a blízke osoby nepokrýva – pri AML použite čestné vyhlásenie klienta.`;
    const summary =
      r.status === "warning"
        ? `Možná zhoda s politicky exponovanou osobou (podľa mena): ${m.map((x) => `${x.subject} (${x.roles.join(", ")}) ↔ ${x.name}${x.positions?.length ? ` – ${x.positions.slice(0, 2).join("; ")}` : ""}${x.dob?.length ? `, nar. ${x.dob[0]}` : ""}`).join("; ")}. Overte totožnosť; pri AML uplatnite zvýšenú starostlivosť.${tail}`
        : r.status === "ok"
          ? `Bez zhody so zoznamom PEP (${persons.length} ${persons.length === 1 ? "osoba" : persons.length <= 4 ? "osoby" : "osôb"}: ${persons.map((p) => p.name).join(", ")}).${tail}`
          : `${r.summary}${tail}`;
    return { ...r, summary, verifyUrl: PEP_META.sourceUrl };
  });
}

/** Položka v preverení, keď sa AML spúšťa na požiadanie: bez vplyvu na hodnotenie, s počtom mien (= kreditov) na preverenie. */
export async function amlOnDemand(ctx: Ctx): Promise<CheckResult> {
  return runCheck(AML_META, async () => {
    const subjects = await subjectsOf(ctx);
    const n = subjects.length;
    return {
      status: "info",
      summary: n
        ? `AML preverenie sa spúšťa na požiadanie – tlačidlom „Spustiť AML preverenie“. Preverí sa ${n} ${n === 1 ? "meno" : n <= 4 ? "mená" : "mien"} (${subjects.map((s) => s.name).join(", ")}); každé meno spotrebuje 1 kredit, ak nebolo preverené za posledných 24 hodín.`
        : "Nie je čo preveriť – register neuvádza obchodné meno ani osoby.",
      findings: [],
      data: { onDemand: n > 0, subjects: subjects.map((s) => ({ name: s.name, kind: s.kind, roles: s.roles })) },
      search: [{ dataset: `AML zoznamy – ${dilisense.label}`, queries: [], rule: "spúšťa sa na požiadanie – zatiaľ nespustené" }],
    };
  });
}
