import { accessStatus, getOvAccess } from "@/lib/access";
import { NextResponse, after } from "next/server";
import { errDetail, fetchWithTimeout } from "@/lib/http";
import { proxyFor } from "@/lib/access";
import { handler, requireUser } from "@/lib/auth/guard";
import { kv } from "@/lib/auth/kv";
import { runOne, scan } from "@/lib/scan";
import { aiStatus, getAiConfig } from "@/lib/ai/config";
import { pingLlm } from "@/lib/ai/llm";
import { attemptsFor, probe, PUBLIC_QUERY_IDS } from "@/lib/sources/public";
import { ovMeta } from "@/lib/sources/ov";
import { BrowserSession, browserAvailable, renderSnapshot } from "@/lib/browser/session";
import type { Ctx } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Diagnostika po nasadení: overí dostupnosť každého zdroja zo servera. */
const TARGETS: Record<string, string> = {
  // RPO: obe adresy (od 1. 1. 2027 platí rpoapi.minv.sk, lib/sources/rpoHost.ts) – diagnostika ukáže, ktorá odpovedá
  rpo: "https://api.statistics.sk/rpo/v1/search?identifier=35757442",
  "rpo-new": "https://rpoapi.minv.sk/rpo/v1/search?identifier=35757442",
  ruz: "https://www.registeruz.sk/cruz-public/api/uctovne-jednotky?zmenene-od=2000-01-01&ico=35757442",
  fs: "https://iz.opendata.financnasprava.sk/api/lists",
  "fs-list-detail": "https://iz.opendata.financnasprava.sk/api/lists/ds_dsdd",
  diskv: "https://www.justice.gov.sk/registre/registerDiskvalifikacii/?pageNum=1&size=10",
  uvo: "https://www.uvo.gov.sk/zaujemca-uchadzac/registre-o-hospodarskych-subjektoch/register-osob-so-zakazom",
  vszp: "https://www.vszp.sk/platitelia/platenie-poistneho/zoznam-dlznikov.html",
  union: "https://portal.unionzp.sk/pub/dlznici",
  socpoist: "https://www.socpoist.sk/nastroje-sluzby/zoznam-dlznikov",
  replik: "https://replik.justice.sk/ru-verejnost-web/",
  rpvs: "https://rpvs.gov.sk/opendatav2/PartneriVerejnehoSektora?$top=1",
  news: "https://news.google.com/rss/search?q=Slovensko&hl=sk&gl=SK&ceid=SK:sk",
  "sanctions-eu": "https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw",
  "sanctions-un": "https://scsanctions.un.org/resources/xml/en/consolidated.xml",
  "sanctions-ofac": "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ALT.CSV",
  "sanctions-uk": "https://sanctionslist.fcdo.gov.uk/docs/UK-Sanctions-List.csv",
  "pep-qlever": "https://qlever.cs.uni-freiburg.de/api/wikidata?query=SELECT%20%3Fx%20WHERE%20%7B%20BIND(1%20AS%20%3Fx)%20%7D",
  "pep-wikidata": "https://query.wikidata.org/sparql?format=json&query=SELECT%20%3Fx%20WHERE%20%7B%20BIND(1%20AS%20%3Fx)%20%7D",
  "cz-ares": "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/27074358",
  "cz-vat": "https://adisrws.mfcr.cz/adistc/axis2/services/rozhraniCRPDPH.rozhraniCRPDPHSOAP?wsdl",
  "cz-isir": "https://isir.justice.cz:8443/isir_cuzk_ws/IsirWsCuzkService?wsdl",
};

/** Kľúčové adresy jednotlivých zdrojov – surová odpoveď pre dané IČO (na doladenie parserov bez prístupu k registru). */
const RAW_URLS: Record<string, (ico: string) => string[]> = {
  rpo: (ico) => [`https://rpoapi.minv.sk/rpo/v1/search?identifier=${ico}`, `https://api.statistics.sk/rpo/v1/search?identifier=${ico}`],
  ruz: (ico) => [`https://www.registeruz.sk/cruz-public/api/uctovne-jednotky?zmenene-od=2000-01-01&ico=${ico}`],
  fs: () => ["https://iz.opendata.financnasprava.sk/api/lists", "https://iz.opendata.financnasprava.sk/api/lists/ds_dsdd", "https://iz.opendata.financnasprava.sk/api/lists/ds_dphs"],
  "fs-debtors": (ico) => [`https://iz.opendata.financnasprava.sk/api/lists/ds_dsdd`, `https://iz.opendata.financnasprava.sk/api/data/ds_dsdd/search?page=1&column=ico&search=${ico}`],
  "fs-vat": (ico) => [`https://iz.opendata.financnasprava.sk/api/lists/ds_dphs`, `https://iz.opendata.financnasprava.sk/api/data/ds_dphs/search?page=1&column=ico&search=${ico}`],
  "fs-ids": (ico) => [`https://iz.opendata.financnasprava.sk/api/lists/ds_ids`, `https://iz.opendata.financnasprava.sk/api/data/ds_ids/search?page=1&column=ico&search=${ico}`],
  "fs-dppo": (ico) => [`https://iz.opendata.financnasprava.sk/api/lists/ds_dppo`],
  exek: () => [`https://obcan.justice.sk/pilot/poverenia/`],
  socpoist: () => ["https://www.socpoist.sk/nastroje-sluzby/zoznam-dlznikov"],
  insolvency: (ico) => [`https://replik.justice.sk/ru-verejnost-web/pages/searchKonanie.xhtml?query=${ico}`],
  rpvs: (ico) => [`https://rpvs.gov.sk/opendatav2/PartneriVerejnehoSektora?$filter=Ico eq '${ico}'`],
  news: (ico) => [`https://news.google.com/rss/search?q=%22${ico}%22&hl=sk&gl=SK&ceid=SK:sk`],
  ov: () => ["https://obchodnyvestnik.justice.gov.sk/ObchodnyVestnik/Formular/FormulareZverejnene.aspx"],
  cre: () => ["https://www.cre.sk/"],
  dovera: () => ["https://www.dovera.sk/overenia/dlznici/zoznam-dlznikov"],
};

export const GET = handler(async (req) => {
  await requireUser({ admin: true });
  const p = new URL(req.url).searchParams;
  // Diagnostika jedného registra bez API: ?source=diskv|uvo|vszp|union&ico=…&name=… – vráti všetky pokusy s výňatkami odpovedí,
  // aby sa dali doladiť adresy a rozpoznávanie výsledku bez hádania.
  const sourceRaw = p.get("source");
  const source = sourceRaw === "fs-exports-build" ? "fs-exports" : sourceRaw === "sanctions-build" ? "sanctions" : sourceRaw === "pep-build" ? "pep" : sourceRaw;
  if (source) {
    const ico = p.get("ico") || "47244895";
    const names = (p.get("name") || "").split(";").map((n) => n.trim()).filter(Boolean);
    const t0 = Date.now();
    const result: Record<string, unknown> = { source, ico, at: new Date().toISOString() };
    // 0) prehliadač na serveri (agent AI): spustenie Chromia a snímky vstupných stránok registrov za formulárom
    if (source === "browser") {
      const avail = await browserAvailable();
      result.browser = avail;
      if (avail.ok) {
        const pages = [
          ["union", "https://portal.unionzp.sk/pub/dlznici", ["unionzp.sk"]],
          ["vszp", "https://www.vszp.sk/platitelia/platenie-poistneho/zoznam-dlznikov.html", ["vszp.sk"]],
          ["ov", "https://obchodnyvestnik.justice.gov.sk/ObchodnyVestnik/Formular/FormulareZverejnene.aspx", ["justice.gov.sk"]],
          ["diskv", "https://www.justice.gov.sk/registre/registerDiskvalifikacii/", ["justice.gov.sk", "obcan.justice.sk"]],
        ] as const;
        const snaps: Record<string, unknown> = {};
        for (const [id, url, hosts] of pages) {
          const t1 = Date.now();
          let s: BrowserSession | null = null;
          try {
            // každá stránka má pevný strop 25 s, aby diagnostika nikdy neprekročila limit funkcie
            const snap = await Promise.race([
              (async () => {
                s = await BrowserSession.open([...hosts]);
                return s.open(url);
              })(),
              new Promise<never>((_, rej) => setTimeout(() => rej(new Error("časový limit 25 s")), 25000)),
            ]);
            snaps[id] = { ms: Date.now() - t1, url: snap.url, title: snap.title, elements: snap.elements.length, tables: snap.tables.length, rendered: renderSnapshot(snap).slice(0, 6000) };
          } catch (e) {
            snaps[id] = { ms: Date.now() - t1, error: (e as Error).message.split("\n")[0] };
          } finally {
            await (s as BrowserSession | null)?.close();
          }
        }
        result.pages = snaps;
      }
      return NextResponse.json({ ...result, ms: Date.now() - t0 });
    }
    // 0a) Obchodný register SR (orsr.sk) – záloha identifikácie pri nedostupnom RPO: surové HTML + rozpoznané údaje
    if (source === "orsr") {
      const { orsrExtractLinks, parseOrsrExtract } = await import("@/lib/sources/orsr");
      const get = async (u: string) => {
        const t = Date.now();
        const r = await fetchWithTimeout(u, { timeoutMs: 15000, headers: { Accept: "text/html" } });
        const html = new TextDecoder(/utf-?8/i.test(r.headers.get("content-type") || "") ? "utf-8" : "windows-1250").decode(await r.arrayBuffer());
        return { status: r.status, ms: Date.now() - t, html };
      };
      try {
        const s1 = await get(`https://www.orsr.sk/hladaj_ico.asp?ICO=${ico}&SID=0`);
        const links = orsrExtractLinks(s1.html);
        result.search = { status: s1.status, ms: s1.ms, links, raw: s1.html.slice(0, 3000) };
        if (links[0]) {
          const s2 = await get(links[0]);
          result.extract = { status: s2.status, ms: s2.ms, parsed: parseOrsrExtract(s2.html, links[0]), raw: s2.html.slice(0, 6000) };
        }
      } catch (e) {
        result.error = (e as Error).message;
      }
      return NextResponse.json({ ...result, ms: Date.now() - t0 });
    }
    // 0b) Obchodný vestník cez prehliadač (skript): vyplnenie IČO + dátum od, odoslanie, roztriedenie tabuľky
    if (source === "ov-browser") {
      const { ovFlow } = await import("@/lib/browser/flows");
      const r = await ovFlow(ico, { diag: true });
      return NextResponse.json({ ...result, browserFlow: r, ms: Date.now() - t0 });
    }
    // 1) registre bez API – všetky pokusy s formulármi, skriptmi a surovým HTML
    if (source === "uvo" || (PUBLIC_QUERY_IDS as readonly string[]).includes(source)) {
      const ctx: Ctx = { ico, profile: { ico, statutory: names.map((n) => ({ name: n, role: "štatutár" })) } as any };
      // bez zadaných mien: osoby z RPO ako pri skutočnom preverení (štatutári, bývalí štatutári za 3 roky, spoločníci – FO)
      if (!names.length && (source === "diskv" || source === "uvo")) {
        const r = await runOne(ico, "rpo", {}).catch(() => null);
        if (r) Object.assign(ctx.profile, r.profile);
        if (source === "diskv") {
          const { diskvPersons } = await import("@/lib/sources/diskv");
          const persons = diskvPersons(ctx);
          names.push(...persons.map((x) => x.name));
          result.persons = persons;
        }
      }
      const { attempts, needles } = attemptsFor(source, ctx);
      // source = vyhodnotenie podľa registra (ako pri skutočnom preverení) a diagnostické výňatky pre daný register
      // VšZP ide cez platenú slovenskú proxy – v diagnostike len 1 priamy pokus, potom prehliadač
      const outcome = await probe((source === "vszp" ? attempts.slice(0, 1) : attempts).map((x) => ({ ...x, source })), needles, 15000, { diag: true });
      if (source === "vszp" && process.env.BROWSER_DISABLED !== "1") {
        const { vszpFlow } = await import("@/lib/browser/flows");
        const r = await vszpFlow(ico, { diag: true });
        result.browserFlow = r;
        if (outcome.result === "unknown" && r.verdict !== "unknown") Object.assign(outcome, { result: r.verdict, rows: r.rows });
      }
      // Union: po API aj skriptovaný dopyt cez prehliadač (rovnako ako pri skutočnom preverení)
      if (source === "union" && process.env.BROWSER_DISABLED !== "1") {
        const { unionFlow } = await import("@/lib/browser/flows");
        const r = await unionFlow(ico, { diag: true });
        result.browserFlow = r;
        if (outcome.result === "unknown" && r.verdict !== "unknown") Object.assign(outcome, { result: r.verdict, rows: r.rows });
      }
      // Register diskvalifikácií: API aplikácie Infosud – ukážka odpovede (bez fazet), parameter vyhľadávania a dopyty podľa IČO a mien
      let apiOk = false;
      if (source === "diskv") {
        const d = await import("@/lib/sources/diskv");
        const api: Record<string, unknown> = {};
        try {
          const t1 = Date.now();
          const r = await fetchWithTimeout(`${d.DISKV_API}?page=1&size=3`, { headers: { Accept: "application/json" }, timeoutMs: 15000 });
          const txt = await r.text();
          let j: any = null;
          try { j = JSON.parse(txt); } catch {}
          const got = d.recordsOf(j);
          api.sample = { status: r.status, ms: Date.now() - t1, keys: j && typeof j === "object" ? Object.keys(j) : [], listKey: got.key, numFound: got.total, updateDate: got.updateDate, records: got.records.slice(0, 3), flat: got.records.slice(0, 3).map((x) => d.flatten(x)), raw: j ? undefined : txt.slice(0, 1500) };
          // vyhľadávanie podľa textu – ktorý parameter filtruje (numFound klesne)
          const q = names[0] ? (d.nameParts(names[0])?.raw || names[0]) : ico;
          const tries: Record<string, unknown> = {};
          for (const k of ["query", "q", "text", "meno", "priezvisko", "ico"]) {
            const rr = await fetchWithTimeout(`${d.DISKV_API}?${k}=${encodeURIComponent(q)}&page=1&size=3`, { headers: { Accept: "application/json" }, timeoutMs: 10000 }).catch((e) => e as Error);
            if (rr instanceof Error) { tries[k] = rr.message; continue; }
            const jj = await rr.json().catch(() => null);
            tries[k] = { status: rr.status, numFound: d.recordsOf(jj).total };
          }
          api.searchParams = { value: q, tries };
          // skutočná kontrola: dopyt podľa IČO a priezvisk štatutárov (rovnako ako pri preverení)
          const t2 = Date.now();
          api.param = await d.searchParam().catch((e) => `chyba: ${(e as Error).message}`);
          const terms = [ico, ...names.map((n) => d.nameParts(n)?.raw).filter(Boolean)] as string[];
          api.lookups = await Promise.all(
            terms.map((t) =>
              d.lookupDiskv(t).then(
                (l) => ({ term: t, url: l.url, numFound: l.total, complete: l.complete, records: l.records.slice(0, 5), hits: l.records.filter((x) => d.matchRecord(x, ico, names)).map((x) => d.describeRecord(x)) }),
                (e) => ({ term: t, error: (e as Error).message }),
              ),
            ),
          );
          api.ms = Date.now() - t2;
          apiOk = typeof api.param === "string" && !String(api.param).startsWith("chyba");
        } catch (e) {
          api.error = (e as Error).message;
        }
        result.api = api;
      }
      // ak API nefunguje: stránka je aplikácia React – v prehliadači zaznamenáme jej dopyty (podklad pre priamy dopyt)
      if (source === "diskv" && !apiOk && process.env.BROWSER_DISABLED !== "1") {
        const { diskvCapture } = await import("@/lib/browser/flows");
        result.browserCapture = await Promise.race([
          diskvCapture(ico, names),
          new Promise((res) => setTimeout(() => res({ error: "časový limit 70 s" }), 70000)),
        ]);
      }
      Object.assign(result, { needles, result: outcome.result, rows: outcome.rows, attempts: outcome.attempts });
      return NextResponse.json(result);
    }
    // 2) ostatné zdroje – surová odpoveď kľúčovej adresy + skutočný výsledok kontroly
    const raw: Record<string, unknown> = {};
    const urls = RAW_URLS[source]?.(ico) || [];
    await Promise.all(
      urls.map(async (u) => {
        const t = Date.now();
        try {
          const r = await fetchWithTimeout(u, { timeoutMs: 15000, headers: source.startsWith("fs") && process.env.FS_API_KEY ? { key: process.env.FS_API_KEY, Accept: "application/json" } : { Accept: "application/json, text/html" } });
          const body = await r.text();
          raw[u] = { status: r.status, ms: Date.now() - t, contentType: r.headers.get("content-type"), body: body.slice(0, 2500) };
        } catch (e) {
          // presná príčina (ECONNREFUSED, certifikát, proxy …) a či adresa ide cez proxy – „fetch failed“ samo nič nepovie
          const px = await proxyFor(u).catch(() => null);
          raw[u] = { error: errDetail(e), viaProxy: Boolean(px), ms: Date.now() - t };
        }
      }),
    );
    result.raw = raw;
    if (source === "ov") result.index = await ovMeta().catch((e) => ({ error: (e as Error).message }));
    // exekúcie: zdroj API (kandidáti) + záznam dopytov aplikácie React na stránke poverení (odhalí skutočnú adresu API)
    if (source === "fs-exports") {
      const { buildFsExports, fsExportsMeta, downloadExport, parseXmlRows, FS_EXPORT } = await import("@/lib/sources/fsexports");
      result.before = await fsExportsMeta();
      if (sourceRaw === "fs-exports-build" || p.get("build") === "1") {
        result.build = await buildFsExports().then((m) => m, (e) => ({ error: (e as Error).message }));
      } else {
        // len náhľad štruktúry exportu platiteľov DPH – značka riadku, polia, 2 riadky (export má ~13 MB, číta sa celý)
        try {
          const ex = await downloadExport(FS_EXPORT.vat);
          const p = parseXmlRows(ex.text, 50);
          result.vatPreview = { file: ex.name, bytes: ex.bytes, rowTag: p.rowTag, fields: p.fields, rows: p.rows.slice(0, 2), head: ex.text.slice(0, 600) };
        } catch (e) {
          result.vatPreview = { error: (e as Error).message };
        }
        try {
          const rx = await downloadExport(FS_EXPORT.vatRisk);
          const rp = parseXmlRows(rx.text);
          result.riskPreview = { file: rx.name, bytes: rx.bytes, rowTag: rp.rowTag, fields: rp.fields, count: rp.rows.length, rows: rp.rows.slice(0, 2), head: rx.text.slice(0, 400) };
        } catch (e) {
          result.riskPreview = { error: (e as Error).message };
        }
      }
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (sourceRaw === "rpvs-copy" || sourceRaw === "rpvs-copy-build") {
      const { buildRpvsCopy, rpvsCopyMeta, rpvsFromCopy } = await import("@/lib/sources/rpvscopy");
      result.before = await rpvsCopyMeta();
      if (sourceRaw === "rpvs-copy-build") result.build = await buildRpvsCopy();
      if (ico) result.lookup = await rpvsFromCopy(ico);
      return NextResponse.json(result);
    }
    if (source === "sanctions") {
      // vlastné sankčné zoznamy: stav indexu; náhľad = stiahne súbory a ukáže začiatok, počet záznamov a 2 ukážky; build = obnova teraz
      const { LISTS, buildLists, listsMeta, parseList, loadIndex, searchIndex, download } = await import("@/lib/aml/lists");
      result.before = await listsMeta();
      if (sourceRaw === "sanctions-build" || p.get("build") === "1") result.build = await buildLists().then((m) => m, (e) => ({ error: (e as Error).message }));
      else {
        const prev: Record<string, unknown> = {};
        await Promise.all(
          Object.entries(LISTS).map(async ([id, l]) => {
            const t1 = Date.now();
            try {
              const texts = await Promise.all(l.urls.map(download));
              const entries = parseList(id as any, texts);
              prev[id] = { ms: Date.now() - t1, bytes: texts.map((t) => t.length), count: entries.length, sample: entries.slice(0, 2), head: texts.map((t) => t.slice(0, 500)) };
            } catch (e) {
              prev[id] = { ms: Date.now() - t1, error: (e as Error).message };
            }
          }),
        );
        result.preview = prev;
        // doplňujúci test spojenia na EÚ (príčina „fetch failed“): len hlavička, bez sťahovania celého súboru
        const t2 = Date.now();
        result.euProbe = await fetchWithTimeout("https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw", { timeoutMs: 20000, method: "HEAD" }).then(
          (r) => ({ status: r.status, type: r.headers.get("content-type"), len: r.headers.get("content-length"), ms: Date.now() - t2 }),
          async (e) => ({ error: (await import("@/lib/http")).errDetail(e), ms: Date.now() - t2 }),
        );
      }
      if (names.length) {
        const idx = await loadIndex();
        result.search = idx ? names.map((n) => ({ name: n, hits: searchIndex(idx, { name: n, kind: /\b(s\.?\s?r\.?\s?o|a\.?\s?s|ltd|llc|gmbh|bank|ooo)\b/i.test(n) ? "E" : "P" }).slice(0, 5) })) : "index nie je postavený";
      }
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "suggest") {
      // návrhy firiem: surová odpoveď RPO pre názov (pole Meno) a výsledok suggestCompanies
      const q = names[0] || "urban partners";
      const u = `https://api.statistics.sk/rpo/v1/search?fullName=${encodeURIComponent(q)}`;
      const t1 = Date.now();
      result.rpo = await fetchWithTimeout(u, { timeoutMs: 15000, headers: { Accept: "application/json" } }).then(
        async (r) => { const t = await r.text(); return { url: u, status: r.status, ms: Date.now() - t1, bytes: t.length, head: t.slice(0, 1500) }; },
        async (e) => ({ url: u, error: (await import("@/lib/http")).errDetail(e) }),
      );
      const { suggestCompanies } = await import("@/lib/suggest");
      result.suggest = await suggestCompanies(q).catch((e) => ({ error: (e as Error).message }));
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "pep") {
      const { buildPep, pepMeta, loadPepIndex, pepQueries, runSparql } = await import("@/lib/aml/pep");
      const { searchIndex } = await import("@/lib/aml/lists");
      result.before = await pepMeta();
      if (sourceRaw === "pep-build" || p.get("build") === "1") {
        // dopyty na Wikidata trvajú spolu 1–4 min – obnova beží na pozadí po odoslaní odpovede (after), stav ukáže „Zoznam PEP – stav“
        const only = p.get("part") ? [p.get("part")!] : undefined;
        after(() => buildPep(only).then(() => undefined, () => undefined));
        result.build = { started: true, note: "Zoznam PEP sa stavia na pozadí (1–4 min). Potom spustite „Zoznam PEP – stav“ – ukáže počty po krajinách a prípadné chyby." };
      }
      else if (p.get("part")) {
        // jedna časť dopytu bez uloženia: počet riadkov a ukážka
        const q = pepQueries()[p.get("part")!];
        result.part = q ? await runSparql(q.sparql, 100000).then((rows) => ({ rows: rows.length, sample: rows.slice(0, 3) }), (e) => ({ error: (e as Error).message })) : { error: `neznáma časť; možnosti: ${Object.keys(pepQueries()).join(", ")}` };
      }
      if (names.length) {
        const idx = await loadPepIndex();
        result.search = idx ? names.map((n) => ({ name: n, hits: searchIndex(idx, { name: n, kind: "P" }).slice(0, 5) })) : "zoznam nie je postavený";
      }
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "aml") {
      // AML poskytovateľ: kľúč, surová odpoveď pre zadané meno (alebo celé AML overenie subjektu podľa IČO)
      const { dilisense, dilisenseKey } = await import("@/lib/aml/dilisense");
      result.keyConfigured = Boolean(dilisenseKey());
      if (result.keyConfigured) {
        if (names.length) {
          result.screens = await Promise.all(
            names.map((n) => dilisense.screen({ name: n, kind: /\b(s\.?\s?r\.?\s?o|a\.?\s?s|ltd|llc|gmbh)\b/i.test(n) ? "E" : "P" }).then((r) => ({ name: n, total: r.total, hits: r.hits.slice(0, 10) }), (e) => ({ name: n, error: (e as Error).message }))),
          );
        } else {
          const id = await runOne(ico, "rpo", {});
          const one = await runOne(ico, "aml", id?.profile || {});
          result.check = one?.check;
        }
      }
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "ares") {
      const { aresCompany } = await import("@/lib/sources/ares");
      const r = await aresCompany(ico);
      result.ares = { status: r.status, error: r.error, company: r.company, raw: JSON.stringify(r.raw ?? null).slice(0, 6000) };
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "courts") {
      const { COURTS_BASE, checkCourts } = await import("@/lib/sources/courts");
      const { fetchWithTimeout } = await import("@/lib/http");
      const id = await runOne(ico, "rpo", {}).catch(() => null);
      const name = id?.profile?.name || "";
      // 1) názvy zdrojov priamo z aplikácie Infosud (JS balík stránky) – ktoré cesty …/ress-isu-service/v1/<zdroj> aplikácia volá
      const found = new Set<string>();
      const pages: Record<string, unknown> = {};
      for (const page of ["https://obcan.justice.sk/pilot/isu/", "https://obcan.justice.sk/pilot/"]) {
        try {
          const r = await fetchWithTimeout(page, { timeoutMs: 12000 });
          const html = await r.text();
          const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => new URL(m[1], page).toString()).slice(0, 6);
          pages[page] = { status: r.status, scripts };
          for (const src of scripts) {
            const js = await (await fetchWithTimeout(src, { timeoutMs: 15000 })).text().catch(() => "");
            for (const m of js.matchAll(/ress-isu-service\/v1\/([A-Za-z_-]+)/g)) found.add(m[1]);
            // okolie volaní (parametre zoradenia a filtrov) – na doladenie dopytu
            for (const kw of ["obcianPojednavania", "rozhodnutie?", "sortProperty", "sort="]) {
              let i = js.indexOf(kw);
              for (let n = 0; i >= 0 && n < 2; n++, i = js.indexOf(kw, i + kw.length)) ((result.jsSnippets ||= []) as string[]).push(js.slice(Math.max(0, i - 200), i + 300));
            }
            for (const m of js.matchAll(/["'`]\/(pojednavani[ea]?|rozhodnuti[ea]?|[a-z]*[Pp]ojednav[A-Za-z]*|[a-z]*[Rr]ozhodnut[A-Za-z]*)["'`?]/g)) found.add(m[1]);
          }
        } catch (e) {
          pages[page] = { error: (e as Error).message };
        }
      }
      result.isuPages = pages;
      result.resourcesInApp = [...found];
      // 2) pokusné dopyty na kandidátov (aj nájdené v aplikácii)
      const cands = [...new Set([...found, "pojednavanie", "pojednavania", "rozhodnutie", "rozhodnutia"])].slice(0, 16);
      const q = encodeURIComponent(name || ico);
      result.probes = await Promise.all(
        cands.map(async (c) => {
          const url = `${COURTS_BASE}/${c}?query=${q}&page=1&size=5`;
          try {
            const r = await fetchWithTimeout(url, { headers: { Accept: "application/json" }, timeoutMs: 12000 });
            const body = await r.text();
            return { resource: c, status: r.status, excerpt: body.slice(0, 600) };
          } catch (e) {
            return { resource: c, error: (e as Error).message };
          }
        }),
      );
      // 3) výsledok kontroly tak, ako ju spustí preverenie
      if (name) result.check = await checkCourts({ ico, profile: id!.profile, rpoDone: Promise.resolve() } as Ctx).catch((e) => ({ error: (e as Error).message }));
      result.profile = { name, statutory: (id?.profile?.statutory || []).length };
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "cz") {
      const cz = await import("@/lib/sources/cz");
      const f = await cz.czProfile(ico).catch((e) => ({ error: (e as Error).message }) as any);
      result.cz = { profile: f?.profile, inVr: f?.inVr, error: f?.error };
      if (f?.profile) {
        const [vat, isir] = await Promise.all([cz.checkCzVat(f.profile), cz.checkCzIsir(f.profile)]);
        result.czVat = vat;
        result.czIsir = isir;
      }
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "firmapi") {
      const { firmapiCompany } = await import("@/lib/sources/firmapi");
      const { getFirmapiKey } = await import("@/lib/access");
      result.keyConfigured = Boolean(await getFirmapiKey());
      result.firmapi = await firmapiCompany(ico, "debtor_status,execution_authorizations,insolvency,erased_vat,tax").then((r) => ({ status: r.status, url: r.url, error: r.error, data: r.data }), (e) => ({ error: (e as Error).message }));
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    if (source === "exek") {
      const { getExekApi, setExekApi } = await import("@/lib/sources/exek");
      result.learnedApi = await getExekApi();
      if (process.env.BROWSER_DISABLED !== "1") {
        const { exekFlow } = await import("@/lib/browser/flows");
        const r = await Promise.race([exekFlow(ico, { diag: true }), new Promise<null>((res) => setTimeout(() => res(null), 70000))]);
        result.browserFlow = r ? { ...r, actions: r.actions?.slice(0, 40), pages: undefined } : { error: "časový limit 70 s" };
        if (r?.apiTemplate) {
          await setExekApi(r.apiTemplate);
          result.learnedApi = r.apiTemplate;
        }
      }
    }
    if (source === "fs") result.fsKeyConfigured = Boolean(process.env.FS_API_KEY);
    if (["fs", "cre"].includes(source)) {
      result.ms = Date.now() - t0;
      return NextResponse.json(result);
    }
    try {
      // profil z RPO (meno, DIČ) – závislé zdroje ho potrebujú
      const profile: Record<string, unknown> = { ico };
      if (source !== "rpo") {
        const r = await runOne(ico, "rpo", {});
        if (r) Object.assign(profile, r.profile);
        if (["fs-debtors", "fs-vat", "fs-ids", "fs-dppo"].includes(source)) {
          const z = await runOne(ico, "ruz", profile as any).catch(() => null);
          if (z?.profile?.dic) profile.dic = z.profile.dic;
        }
      }
      const r = await runOne(ico, source, profile as any);
      if (!r) return NextResponse.json({ ...result, error: `Neznámy zdroj: ${source}` }, { status: 400 });
      const c = r.check;
      const data = c.data ? JSON.parse(JSON.stringify(c.data)) : undefined;
      result.check = { id: c.id, status: c.status, summary: c.summary, findings: c.findings, verifyUrl: c.verifyUrl, durationMs: c.durationMs, data: data && JSON.stringify(data).length > 6000 ? { truncated: JSON.stringify(data).slice(0, 6000) } : data };
      result.profile = { name: r.profile.name, dic: r.profile.dic, icDph: r.profile.icDph, established: r.profile.established, legalForm: r.profile.legalForm, statutory: r.profile.statutory?.length };
    } catch (e) {
      result.check = { error: (e as Error).message };
    }
    result.ms = Date.now() - t0;
    return NextResponse.json(result);
  }
  const out: Record<string, unknown> = {
    ovIndex: await ovMeta().catch(() => null),
    ovConfigured: Boolean(await getOvAccess().catch(() => null)),
    proxy: await accessStatus().then((a) => a.proxy).catch(() => null),
    fsKeyConfigured: Boolean(process.env.FS_API_KEY),
    sessionSecretConfigured: (process.env.SESSION_SECRET || "").length >= 32,
  };
  try {
    await kv().set("diag:ping", Date.now(), 60);
    out.database = "ok";
  } catch (e) {
    out.database = (e as Error).message;
  }
  await Promise.all(
    Object.entries(TARGETS).map(async ([k, url]) => {
      const t0 = Date.now();
      try {
        const r = await fetchWithTimeout(url, {
          timeoutMs: 12000,
          headers: k.startsWith("fs") && process.env.FS_API_KEY ? { key: process.env.FS_API_KEY } : {},
        });
        // pri detaile zoznamu FS vrátime aj telo – ukáže presný tvar odpovede (prehľadávateľné stĺpce)
        out[k] = k === "fs-list-detail" ? { status: r.status, ms: Date.now() - t0, body: (await r.text()).slice(0, 1500) } : { status: r.status, ms: Date.now() - t0 };
      } catch (e) {
        out[k] = { error: (e as Error).message, ms: Date.now() - t0 };
      }
    }),
  );
  // Skutočné preverenie testovacieho IČO – ukáže presný výsledok a chybu každého zdroja
  const ico = new URL(req.url).searchParams.get("ico") || "47244895";
  try {
    const r = await scan(ico);
    out.scan = r.checks.map((c) => ({ id: c.id, status: c.status, ms: c.durationMs, summary: c.summary.slice(0, 300), ...(c.backup ? { backup: c.backup.source || "obozretne", reason: c.backup.reason } : {}) }));
    const news = r.checks.find((c) => c.id === "news")?.data as any;
    if (news) out.news = { query: news.query, variants: news.variants, sources: news.sources, articles: news.articles, rejected: news.rejected };
  } catch (e) {
    out.scan = `chyba: ${(e as Error).message}`;
  }
  try {
    const a = await aiStatus();
    out.ai = { configured: a.configured, provider: a.provider, model: a.model || a.defaults[a.provider], origin: a.origin };
    const cfg = await getAiConfig();
    if (cfg) {
      const t0 = Date.now();
      out.aiPing = await pingLlm(cfg).then((r) => ({ ok: true, reply: r, ms: Date.now() - t0 })).catch((e) => ({ ok: false, error: (e as Error).message }));
    }
  } catch (e) {
    out.ai = (e as Error).message;
  }
  return NextResponse.json(out);
});
