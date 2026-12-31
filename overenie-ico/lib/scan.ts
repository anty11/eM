import { icoChecksumValid } from "./ico";
import { isGood, loadBackup, saveGood } from "./backup";
import { paidFallback } from "./sources/firmapiFallback";
import { icoStore } from "./check";
import { computeVerdict } from "./scoring";
import { keyFacts } from "./keyfacts";
import { checkIds, checkIncomeTax, checkTaxDebtors, checkVat } from "./sources/fs";
import { checkInsolvency } from "./sources/insolvency";
import { manualChecks } from "./sources/manual";
import { checkOv } from "./sources/ov";
import { checkExek } from "./sources/exek";
import { checkCourts } from "./sources/courts";
import { checkDoveraViaFirmapi } from "./sources/firmapi";
import { getFirmapiKey } from "./access";
import { logError } from "./errlog";
import { checkOvViaBrowser, ovSearchLog, PUBLIC_QUERY_IDS, queryPublicRegister } from "./sources/public";
import { kv } from "./auth/kv";
import { checkNews } from "./sources/news";
import { checkRpo } from "./sources/rpo";
import { checkPersons } from "./sources/persons";
import { checkRpvs } from "./sources/rpvs";
import { amlAuto, amlEnabled, amlOnDemand, checkAml, checkPep, checkSanctions } from "./sources/aml";
import { checkRuz } from "./sources/ruz";
import { checkSocpoist } from "./sources/socpoist";
import type { CheckResult, CompanyProfile, Ctx, ScanReport, SearchLog } from "./types";
import { META } from "./sources/meta";

export const APP_VERSION = "2.50.7";

/** Celkový časový limit preverenia – čo nestihne, označí sa ako „zdroj neodpovedal“ (dá sa doplniť cez AI / znova). */
const DEADLINE_MS = 25000;
/** Prepojenia osôb (zaparkované, PERSONS_ENABLED) čakajú na RPO a potom robia desiatky dopytov do RPO – vlastný limit (v rámci limitu registrov bez API, 55 s). */
const DEADLINE_BY_ID: Record<string, number> = { persons: 45000, aml: 40000, sanctions: 40000, pep: 40000 };
/** Prepojenia osôb (`lib/sources/persons.ts`) sú od v2.11.33 zaparkované na pokyn používateľa – kód ostáva, do preverenia sa nezapája. */
export const PERSONS_ENABLED = false;
/** Len informačné zdroje: po limite „informácia – nepodarilo sa overiť“, nie chyba (neobjavia sa v zozname na manuálne overenie). */
const INFO_ONLY_IDS: string[] = [];
/** Registre bez API (vrátane dopytu cez prehliadač na serveri – spustenie Chromia a hľadanie trvá 5 – 15 s) majú vlastný, dlhší limit. */
/** Limit pre registre bez API (MANUAL_DEADLINE_MS len pre testy). */
const manualDeadlineMs = () => Number(process.env.MANUAL_DEADLINE_MS) || 55000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Vyrovnávacia pamäť výsledkov podľa zdroja a IČO – PREDVOLENE VYPNUTÁ: zmyslom preverenia je aktuálny stav registrov v čase dopytu,
 * takže každé preverenie sa pýta registrov nanovo. Zapína sa len vedome premennou CHECK_CACHE_MIN (minúty), napr. 10 – 15 min ako ochrana
 * pred opakovaným načítaním tej istej firmy v krátkom čase pri veľkej prevádzke (limity API registrov). Ukladajú sa len úspešné výsledky,
 * výsledok z pamäte je označený časom uloženia, „Preveriť znova“ (fresh) pamäť vždy obíde a spätné preverenie k dátumu ju nepoužíva.
 */
const cacheTtlSec = (id: string): number => {
  const min = Number(process.env.CHECK_CACHE_MIN || 0);
  if (!min || min <= 0) return 0;
  return Math.round(Math.min(min, id === "news" ? Math.min(min, 120) : min) * 60);
};
const CACHE_VERSION = "1";
const cacheKey = (id: string, ico: string) => `cache:check:${CACHE_VERSION}:${id}:${ico}`;
interface CachedCheck {
  check: CheckResult;
  profile: Partial<CompanyProfile>;
  at: string;
}

async function cachedRun(ctx: Ctx, id: string, fn: () => Promise<CheckResult>, fresh: boolean): Promise<CheckResult> {
  const key = cacheKey(id, ctx.ico);
  const ttl = cacheTtlSec(id);
  if (!ttl) return fn();
  if (!fresh && !ctx.asOf) {
    const hit = await kv().get<CachedCheck>(key).catch(() => null);
    if (hit?.check) {
      for (const [k, v] of Object.entries(hit.profile || {})) if ((ctx.profile as any)[k] === undefined && v !== undefined) (ctx.profile as any)[k] = v;
      if (id === "ruz") ctx.resolveDic?.();
      return { ...hit.check, cachedAt: hit.at };
    }
  }
  const before = JSON.stringify(ctx.profile);
  const check = await fn();
  // „info“ sa ukladá len pri jednoznačnom výsledku registra (data.definitive) – nie pri nezistiteľnom stave (napr. zablokované médiá)
  if (!ctx.asOf && (["ok", "warning", "critical"].includes(check.status) || (check.status === "info" && (check.data as any)?.definitive)) && !ctx.profile.notFound) {
    const prev = JSON.parse(before) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(ctx.profile)) if (JSON.stringify(v) !== JSON.stringify(prev[k])) patch[k] = v;
    await kv()
      .set(key, { check, profile: patch, at: new Date().toISOString() } satisfies CachedCheck, ttl)
      .catch(() => undefined);
  }
  return check;
}

/** Záloha pri výpadku registra: 1. náš posledný úspešný výsledok, 2. platená databáza FirmAPI (najviac 1 volanie na preverenie). */
async function fallbackFor(id: string, ctx: Ctx, reason: string): Promise<CheckResult | null> {
  if (ctx.asOf) return null;
  return (await loadBackup(id, ctx.ico, reason, ctx.profile).catch(() => null)) || (await paidFallback(id, ctx, reason).catch(() => null));
}

/** Údaje profilu, ktoré zdroj doplnil (rozdiel pred a po). */
function profilePatch(before: string, profile: Partial<CompanyProfile>): Partial<CompanyProfile> {
  const prev = JSON.parse(before) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(profile)) if (JSON.stringify(v) !== JSON.stringify(prev[k])) patch[k] = v;
  return patch as Partial<CompanyProfile>;
}

/**
 * Úspešný výsledok uloží ako zálohu (`lib/backup.ts`), pri chybe registra vráti posledný úspešný výsledok (označený „ZÁLOHA“).
 * Spätné preverenie k dátumu zálohu nepoužíva ani neukladá.
 */
async function withBackup(ctx: Ctx, id: string, fn: () => Promise<CheckResult>): Promise<CheckResult> {
  const before = JSON.stringify(ctx.profile);
  const r = await fn();
  if (ctx.asOf) return r;
  if (isGood(r)) {
    if (!ctx.profile.notFound) void saveGood(id, ctx.ico, r, profilePatch(before, ctx.profile));
    return r;
  }
  // aj „manuálne“ pri automatických zdrojoch (napr. API Finančnej správy neodpovedalo / ECONNRESET) – záloha alebo FirmAPI
  if (r.status === "error" || (r.status === "manual" && META[id])) {
    const b = await fallbackFor(id, ctx, r.summary.replace(/^Zdroj sa nepodarilo overiť:\s*/, "").replace(/\.?\s*Overte manuálne\.?$/, ""));
    if (b) return { ...b, durationMs: r.durationMs };
  }
  return r;
}

/** Zmaže uložené výsledky pre IČO (po „Skúsiť znova“ pri jednom zdroji sa obnoví len ten). */
export async function invalidateCache(ico: string, id?: string) {
  const ids = id ? [id] : Object.keys(META);
  await Promise.all(ids.map((i) => kv().del(cacheKey(i, ico)).catch(() => undefined)));
}

export type Progress = (c: CheckResult, profile: Ctx["profile"]) => void;

/** Číslo preverenia (na protokole a pri overení pečate) – z IČO a času začiatku preverenia. */
export const scanIdFor = (ico: string, scannedAt: string) => `SK-${ico}-${scannedAt.replace(/[-:TZ.]/g, "").slice(0, 14)}`;

export async function scan(ico: string, onProgress?: Progress, opts: { asOf?: string; fresh?: boolean; scannedAt?: string } = {}): Promise<ScanReport> {
  return icoStore.run(ico, () => scanInner(ico, onProgress, opts));
}

async function scanInner(ico: string, onProgress?: Progress, opts: { asOf?: string; fresh?: boolean; scannedAt?: string } = {}): Promise<ScanReport> {
  const t0 = Date.now();
  const scannedAt = opts.scannedAt || new Date().toISOString();
  const ctx: Ctx = { ico, profile: { ico }, asOf: opts.asOf };
  const fresh = Boolean(opts.fresh);
  const run = (id: string, fn: (c: Ctx) => Promise<CheckResult>) => withBackup(ctx, id, () => cachedRun(ctx, id, () => fn(ctx), fresh));
  let resolveDic!: () => void;
  ctx.dicReady = new Promise<void>((r) => (resolveDic = r));
  ctx.resolveDic = resolveDic;

  // Všetko beží súčasne; závislé kontroly čakajú len na údaj, ktorý potrebujú
  const cap = (id: string, p: Promise<CheckResult>): Promise<CheckResult> =>
    capRaw(id, p).then((r) => {
      try {
        onProgress?.(r, ctx.profile);
      } catch {
        /* klient sa odpojil */
      }
      return r;
    });
  const capRaw = (id: string, p: Promise<CheckResult>): Promise<CheckResult> => {
    let settled = false;
    p.then(() => (settled = true), () => (settled = true));
    const limit = DEADLINE_BY_ID[id] || DEADLINE_MS;
    return Promise.race([
      p,
      sleep(Math.max(1000, limit - (Date.now() - t0))).then(async (): Promise<CheckResult> => {
        if (!settled) void logError({ kind: "deadline", source: id, ico, message: `zdroj neodpovedal do ${Math.round(limit / 1000)} s (limit preverenia)`, ms: limit, where: "scan" });
        // záloha: posledný úspešný výsledok registra (označený dátumom), ak je
        const b = await fallbackFor(id, ctx, `neodpovedal do ${Math.round(limit / 1000)} s`);
        if (b) return { ...b, durationMs: Date.now() - t0 };
        return {
        id,
        ...META[id],
        status: INFO_ONLY_IDS.includes(id) ? "info" : "error",
        summary: INFO_ONLY_IDS.includes(id) ? `Informácia – zdroj neodpovedal do ${Math.round(limit / 1000)} s, údaj sa nepodarilo overiť (bez vplyvu na hodnotenie). Overte v zdroji.` : `Zdroj neodpovedal do ${Math.round(limit / 1000)} s. Skúste „Preveriť znova“ alebo overte v zdroji.`,
        findings: [],
        checkedAt: new Date().toISOString(),
        durationMs: Date.now() - t0,
        automated: true,
        verifyUrl: META[id].sourceUrl,
      };
      }),
    ]);
  };

  // Všetky zdroje štartujú hneď. Podľa IČO sa pýtajú RÚZ, Sociálna poisťovňa, REPLIK, RPVS a registre bez API; na meno z RPO čakajú
  // len kontroly, ktoré ho potrebujú (FS, médiá, ÚVO, diskvalifikácie) – a najviac 14 s: ak RPO (API ŠÚ SR) odpovedá pomaly,
  // použije sa názov z RÚZ. Pomalý register tak nezdrží ostatné (predtým všetko čakalo na RPO až 25 s pri „0 z 10“).
  const rpoP = run("rpo", checkRpo);
  ctx.rpoDone = rpoP.catch(() => undefined);
  const rpoCapped = capRaw("rpo", rpoP);
  // Registre bez API, ktoré server vie overiť sám (dopyt / index / prehliadač), sa počas pokusu ukazujú ako „Overuje sa…“, nie ako
  // „Overiť manuálne“ – inak sa položka najprv hlási ako manuálna a o chvíľu „sama“ prejde na výsledok (mätie používateľa).
  // Dôvera sa skúša automaticky len s kľúčom FirmAPI – bez neho je rovno manuálna (žiadne „Overuje sa…“, ktoré by sa hneď zmenilo)
  const doveraAuto = Boolean(await getFirmapiKey().catch(() => null));
  for (const m of manualChecks(ctx))
    onProgress?.(AUTO_MANUAL_IDS.includes(m.id) && (m.id !== "dovera" || doveraAuto) ? { ...m, status: "pending", summary: "Overuje sa automaticky…", automated: true } : m, ctx.profile);
  const ruzP = run("ruz", checkRuz);
  ctx.ruzDone = ruzP.catch(() => null);
  const nameFallback = () => {
    if (!ctx.profile.name && ctx.profile.ruzName) {
      ctx.profile.name = ctx.profile.ruzName;
      if (!ctx.profile.address && ctx.profile.ruzAddress) ctx.profile.address = ctx.profile.ruzAddress;
    }
  };
  const nameReady = Promise.race([ctx.rpoDone, sleep(14000)]).then(nameFallback);
  // daňové kontroly: potrebujú meno a DIČ (RÚZ) – na DIČ čakajú najviac 8 s
  const idReady = Promise.all([nameReady, Promise.race([ctx.dicReady, sleep(8000)])]);
  const after = (id: string, fn: (c: Ctx) => Promise<CheckResult>) => idReady.then(() => run(id, fn));

  // Registre bez API: server položí dopyt priamo (diskvalifikácie, ÚVO, VšZP, Union) alebo číta index Obchodného vestníka;
  // ak odpoveď nie je jednoznačná, ostáva manuálna kontrola
  // výsledky registrov bez API, ako prichádzajú – pri vypršaní limitu sa použijú hotové a len zvyšok ostane manuálny
  const rpvsP = run("rpvs", checkRpvs);
  ctx.rpvsDone = Promise.race([rpvsP, sleep(15000).then(() => undefined)]).catch(() => undefined);
  const amlOn = amlEnabled();
  const manualDone = new Map<string, CheckResult>();
  const manualP = resolveManual({ ...ctx, rpoDone: nameReady } as Ctx, (c) => onProgress?.(c, ctx.profile), fresh, manualDone);
  const allP = Promise.all([
    cap("rpo", rpoCapped),
    ...(PERSONS_ENABLED ? [cap("persons", run("persons", checkPersons))] : []),
    cap("ruz", ruzP),
    cap("fs-debtors", after("fs-debtors", checkTaxDebtors)),
    cap("fs-vat", after("fs-vat", checkVat)),
    cap("fs-ids", after("fs-ids", checkIds)),
    cap("fs-dppo", after("fs-dppo", checkIncomeTax)),
    cap("socpoist", run("socpoist", checkSocpoist)),
    cap("insolvency", run("insolvency", checkInsolvency)),
    cap("rpvs", rpvsP),
    cap("news", nameReady.then(() => run("news", checkNews))),
    cap("sanctions", nameReady.then(() => run("sanctions", checkSanctions))),
    cap("pep", nameReady.then(() => run("pep", checkPep))),
    // AML (sankcie, PEP) – len s kľúčom poskytovateľa; čaká na osoby z RPO a KUV z RPVS. Volania sú spoplatnené: predvolene len
    // položka „na požiadanie“ (tlačidlo spustí runOne("aml")), automaticky s AML_AUTO=1
    ...(amlOn ? [cap("aml", nameReady.then(() => (amlAuto() ? run("aml", checkAml) : amlOnDemand(ctx))))] : []),
  ]);

  // IČO neexistuje → koniec (ostatné výsledky sa zahodia)
  const rpoFirst = await rpoCapped;
  if (ctx.profile.notFound || (rpoFirst.data as any)?.notFound) {
    // nie je v RPO SR → skúsi sa česká firma (ARES); ak je, preverí sa podľa českých registrov
    const cz = await czScan(ico, scannedAt, onProgress, opts.asOf).catch((e) => {
      void logError({ kind: "error", source: "ares", ico, message: (e as Error).message.slice(0, 200), ms: Date.now() - t0, where: "scan" });
      return null;
    });
    if (cz) return cz;
    const scanId = scanIdFor(ico, scannedAt);
    return {
      scanId,
      ico,
      scannedAt,
      profile: ctx.profile,
      checks: [rpoFirst],
      verdict: {
        level: "not_recommended",
        label: "IČO NENÁJDENÉ – preverenie nie je možné",
        score: 0,
        reasons: ["IČO nie je evidované v Registri právnických osôb SR ani v ARES (ČR). Skontrolujte správnosť IČO; ostatné registre sa nepreverovali."],
        preliminary: false,
        pendingManual: 0,
      },
      keyFacts: [],
      appVersion: APP_VERSION,
      notFound: true,
    };
  }
  const settled = await allP;
  const [rpo, ...rest] = settled;
  const persons = PERSONS_ENABLED ? rest.shift() : undefined;
  const [ruz, debtors, vat, ids, incomeTax, socpoist, insolvency, rpvs, news, sanctions, pep, ...amlRest] = rest;
  const aml = amlOn ? amlRest[0] : undefined;
  nameFallback();

  const manual = await Promise.race([
    manualP,
    sleep(Math.max(1000, manualDeadlineMs() - (Date.now() - t0))).then(() =>
      Promise.all(
        manualChecks(ctx).map(
          async (m) =>
            manualDone.get(m.id) ||
            (AUTO_MANUAL_IDS.includes(m.id) ? await fallbackFor(m.id, ctx, `neodpovedal do ${Math.round(manualDeadlineMs() / 1000)} s`) : null) ||
            { ...m, durationMs: Date.now() - t0, data: { ...(m.data || {}), autoNote: `register neodpovedal do ${Math.round(manualDeadlineMs() / 1000)} s (časový limit preverenia)` } },
        ),
      ),
    ),
  ]);
  const checks: CheckResult[] = [rpo, ...(persons ? [persons] : []), sanctions, pep, ...(aml ? [aml] : []), debtors, vat, ids, incomeTax, socpoist, ruz, insolvency, rpvs, news, ...manual];
  if (!icoChecksumValid(ico))
    rpo.findings.push({ severity: "info", text: "IČO nespĺňa kontrolný súčet (môže ísť o historické IČO) – overte správnosť", penalty: 0 });

  const scanId = scanIdFor(ico, scannedAt);
  return {
    scanId,
    ico,
    scannedAt,
    profile: ctx.profile,
    checks,
    verdict: computeVerdict(checks),
    keyFacts: keyFacts(ctx.profile, checks),
    appVersion: APP_VERSION,
    asOf: ctx.asOf,
  };
}

/**
 * Preverenie českej firmy (IČO nie je v RPO SR, ale je v ARES): identifikácia, DPH (MF ČR), insolvencie (ISIR), sankcie, PEP, médiá
 * a odkazy na zdroje bez API. Vráti null, ak subjekt nie je ani v ARES.
 */
async function czScan(ico: string, scannedAt: string, onProgress?: Progress, asOf?: string): Promise<ScanReport | null> {
  const { czProfile, checkCzAres, checkCzIsir, checkCzLinks, checkCzVat } = await import("./sources/cz");
  const found = await czProfile(ico);
  if (!found) return null;
  const profile = found.profile;
  const ctx: Ctx = { ico, profile, asOf, rpoDone: Promise.resolve(), rpvsDone: Promise.resolve(undefined), dicReady: Promise.resolve(), resolveDic: () => undefined } as Ctx;
  const tell = (c: CheckResult) => {
    try {
      onProgress?.(c, ctx.profile);
    } catch {
      /* klient sa odpojil */
    }
    return c;
  };
  const ares = tell(checkCzAres(profile, found.inVr));
  const safe = (id: string, p: Promise<CheckResult>) =>
    p.catch((e): CheckResult => ({ id, ...META[id], status: "error", summary: `Zdroj neodpovedal (${(e as Error).message.slice(0, 80)}).`, findings: [], checkedAt: new Date().toISOString(), durationMs: 0, automated: true })).then(tell);
  const [vat, isir, sanctions, pep, news] = await Promise.all([
    checkCzVat(profile).then(tell),
    checkCzIsir(profile).then(tell),
    safe("sanctions", checkSanctions(ctx)),
    safe("pep", checkPep(ctx)),
    safe("news", checkNews(ctx)),
  ]);
  const links = tell(checkCzLinks(profile));
  const checks: CheckResult[] = [ares, sanctions, pep, vat, isir, news, links];
  return {
    scanId: scanIdFor(ico, scannedAt),
    ico,
    scannedAt,
    profile: ctx.profile,
    checks,
    verdict: computeVerdict(checks),
    keyFacts: keyFacts(ctx.profile, checks),
    appVersion: APP_VERSION,
    asOf,
    country: "CZ",
  };
}

/** Registre bez API, ktoré sa skúšajú automaticky (ostatné – CRE, Dôvera – sú vždy manuálne). */
export const AUTO_MANUAL_IDS: readonly string[] = [...PUBLIC_QUERY_IDS, "ov", "exek", "courts", "dovera"];

/** Manuálne registre: pokus o automatické overenie; neúspech = pôvodná manuálna kontrola. Výsledky sa hlásia priebežne. */
export async function resolveManual(ctx: Ctx, onProgress?: (c: CheckResult) => void, fresh = false, sink?: Map<string, CheckResult>): Promise<CheckResult[]> {
  const base = manualChecks(ctx);
  return Promise.all(
    base.map(async (m) => {
      const r = await resolveOne(m);
      sink?.set(r.id, r);
      return r;
    }),
  );

  async function resolveOne(m: CheckResult): Promise<CheckResult> {
      const t0 = Date.now();
      try {
        const ttl = cacheTtlSec(m.id);
        if (ttl && !fresh && !ctx.asOf) {
          const hit = await kv().get<CachedCheck>(cacheKey(m.id, ctx.ico)).catch(() => null);
          if (hit?.check) {
            const c = { ...hit.check, cachedAt: hit.at };
            onProgress?.(c);
            return c;
          }
        }
        let auto: CheckResult | null = null;
        if (m.id === "diskv" || m.id === "uvo") await ctx.rpoDone; // mená štatutárov (diskvalifikácie), obchodné meno (ÚVO)
        if (m.id === "ov") {
          auto = await checkOv(ctx);
          if (!auto) {
            try {
              auto = await checkOvViaBrowser(ctx);
              if (!auto) m.search = ovSearchLog(ctx.ico, { url: m.verifyUrl || "", error: "index exportu MS SR nie je k dispozícii a prehliadač na serveri je vypnutý – vyhľadávanie neprebehlo" });
            } catch (e) {
              m.search = (e as Error & { search?: SearchLog[] }).search || ovSearchLog(ctx.ico, { url: m.verifyUrl || "", error: (e as Error).message.slice(0, 200) });
              m.data = { ...(m.data || {}), autoNote: `prehliadač: ${(e as Error).message.slice(0, 200)}` };
            }
          }
        }
        else if (m.id === "dovera") {
          // Dôvera automatizáciu na svojej stránke zakazuje → licencovaný agregátor FirmAPI (keď je kľúč); inak ostáva manuálne
          const r = await checkDoveraViaFirmapi(ctx);
          if (r && r.status !== "manual") auto = r;
          else if (r) {
            m.search = r.search;
            m.summary = r.summary;
            m.data = { ...(m.data || {}), ...(r.data || {}) };
          }
        } else if (m.id === "exek" || m.id === "courts") {
          const r = await (m.id === "exek" ? checkExek(ctx) : checkCourts(ctx));
          if (r.status !== "manual") auto = r;
          else {
            m.search = r.search;
            m.summary = r.summary;
            m.data = { ...(m.data || {}), ...(r.data || {}) };
          }
        } else if ((PUBLIC_QUERY_IDS as readonly string[]).includes(m.id)) {
          const r = await queryPublicRegister(m.id, ctx);
          auto = r.check;
          // neúspech: stručne prečo (posledný pokus) – zobrazí sa pri manuálnej kontrole a v diagnostike
          if (!auto) {
            if (r.outcome.search) m.search = r.outcome.search;
            const last = r.outcome.attempts[r.outcome.attempts.length - 1];
            m.data = { ...(m.data || {}), autoNote: last ? `${last.info || last.url}: ${last.error || (last.status ? `HTTP ${last.status}` : "")}${last.verdict === "unknown" ? " – výsledok sa nedal vyhodnotiť" : ""}`.slice(0, 300) : undefined };
          }
        }
        if (auto) {
          if (ttl && !ctx.asOf && ["ok", "warning", "critical"].includes(auto.status))
            await kv().set(cacheKey(m.id, ctx.ico), { check: auto, profile: {}, at: new Date().toISOString() } satisfies CachedCheck, ttl).catch(() => undefined);
          if (!ctx.asOf) void saveGood(m.id, ctx.ico, auto);
          onProgress?.(auto);
          return auto;
        }
        // automatický dopyt sa nepodaril → do záznamu chýb (aby bolo vidno, prečo register padá) – Dôvera bez kľúča FirmAPI a CRE
        // sú manuálne zámerne, tie sa nezapisujú
        if (AUTO_MANUAL_IDS.includes(m.id) && !(m.id === "dovera" && !m.search))
          void logError({ kind: "error", source: m.id, ico: ctx.ico, message: String((m.data as any)?.autoNote || m.summary).slice(0, 300), ms: Date.now() - t0, where: "manual" });
      } catch (e) {
        // ostáva manuálne; dôvod si zapamätáme pre diagnostiku a do záznamu chýb
        m.data = { ...(m.data || {}), autoError: (e as Error).message.slice(0, 300) };
        void logError({ kind: "error", source: m.id, ico: ctx.ico, message: (e as Error).message, ms: Date.now() - t0, where: "manual" });
      }
      // záloha: posledný úspešný výsledok registra (ak je a nie je príliš starý)
      if (AUTO_MANUAL_IDS.includes(m.id) && !ctx.asOf) {
        const why = String((m.data as any)?.autoError || (m.data as any)?.autoNote || "automatický dopyt sa nepodaril");
        const b = await fallbackFor(m.id, ctx, why);
        if (b) {
          const r = { ...b, durationMs: Date.now() - t0 };
          onProgress?.(r);
          return r;
        }
      }
      // čas automatického pokusu aj pri neúspechu (záťažová skúška, diagnostika – ktorý register zdržuje)
      return { ...m, durationMs: Date.now() - t0 };
  }
}

const RUNNERS: Record<string, (c: Ctx) => Promise<CheckResult>> = {
  rpo: checkRpo,
  persons: checkPersons,
  ruz: checkRuz,
  "fs-debtors": checkTaxDebtors,
  "fs-vat": checkVat,
  "fs-ids": checkIds,
  "fs-dppo": checkIncomeTax,
  socpoist: checkSocpoist,
  insolvency: checkInsolvency,
  rpvs: checkRpvs,
  news: checkNews,
  aml: async (c) => {
    c.rpvsDone = checkRpvs(c);
    return checkAml(c);
  },
  sanctions: async (c) => {
    c.rpvsDone = checkRpvs(c);
    return checkSanctions(c);
  },
  pep: async (c) => {
    c.rpvsDone = checkRpvs(c);
    return checkPep(c);
  },
  ov: async (c) => (await checkOv(c)) || manualChecks(c).find((m) => m.id === "ov")!,
  exek: checkExek,
  courts: checkCourts,
  dovera: async (c) => (await checkDoveraViaFirmapi(c)) || manualChecks(c).find((m) => m.id === "dovera")!,
  diskv: async (c) => (await queryPublicRegister("diskv", c)).check || manualChecks(c).find((m) => m.id === "diskv")!,
  uvo: async (c) => (await queryPublicRegister("uvo", c)).check || manualChecks(c).find((m) => m.id === "uvo")!,
  vszp: async (c) => (await queryPublicRegister("vszp", c)).check || manualChecks(c).find((m) => m.id === "vszp")!,
  union: async (c) => (await queryPublicRegister("union", c)).check || manualChecks(c).find((m) => m.id === "union")!,
};

/** Znovu spustí jeden zdroj (napr. po výpadku) s už známym profilom subjektu. */
export async function runOne(ico: string, id: string, profile: Partial<CompanyProfile>, opts: { retry?: boolean } = {}): Promise<{ check: CheckResult; profile: CompanyProfile } | null> {
  const fn = RUNNERS[id];
  if (!fn) return null;
  await invalidateCache(ico, id);
  const ctx: Ctx = { ico, profile: { ...profile, ico } as CompanyProfile, rpoDone: Promise.resolve(), dicReady: Promise.resolve(), resolveDic: () => undefined };
  const t0 = Date.now();
  const before = JSON.stringify(ctx.profile);
  let check = await icoStore.run(ico, () => fn(ctx));
  if (isGood(check)) void saveGood(id, ico, check, profilePatch(before, ctx.profile));
  else if (check.status === "error" || (check.status === "manual" && AUTO_MANUAL_IDS.includes(id))) {
    const b = await fallbackFor(id, ctx, String((check.data as any)?.autoNote || check.summary));
    if (b) check = { ...b, durationMs: Date.now() - t0 };
  }
  // opakovanie zo stránky („Skúsiť znova“): výsledok do záznamu chýb – ukáže, ktoré chyby sú prechodné
  if (opts.retry) void logError({ kind: check.status === "error" ? "retry-fail" : "retry-ok", source: id, ico, message: check.status === "error" ? check.summary.slice(0, 300) : `opakovanie uspelo: ${check.status}`, ms: Date.now() - t0, where: "retry" });
  return { check, profile: ctx.profile };
}
