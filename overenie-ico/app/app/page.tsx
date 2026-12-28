"use client";

import { selectedOrg, withOrg } from "../components/org";
import { useEffect, useMemo, useRef, useState } from "react";
import { applyManual, computeVerdict, type ManualAnswers, type ManualNotes } from "@/lib/scoring";
import { CATEGORIES, type CategoryId, type CheckResult, type ScanReport } from "@/lib/types";
import Header, { useMe } from "../components/Header";
import ContactCard from "../components/ContactCard";
import KeyFacts from "../components/KeyFacts";
import SearchLogView from "../components/SearchLogView";
import PersonsTable from "../components/PersonsTable";
import OwnershipTree from "../components/OwnershipTree";
import SealQr from "../components/SealQr";
import { useWarm, WarmBadge } from "../components/useWarm";
import { ListsUpdated } from "../components/site/live";
import VerdictPanel from "../components/VerdictPanel";
import VerifyLink from "../components/VerifyLink";
import DealCard, { EMPTY_DEAL } from "../components/DealCard";
import IndicatorsCard from "../components/IndicatorsCard";
import { buildDealCheck, type BankAccountResult, type DealInput } from "@/lib/deal";
import type { Seal } from "@/lib/seal";
import { shortHash } from "@/lib/seal-shared";
import { retroLines } from "@/lib/retro";
import { DOMAIN } from "../components/site/SiteShell";
import { MANUAL } from "@/lib/sources/manual";
import { AUTO_ORDER, pendingCheck } from "@/lib/sources/meta";
import { AI_SPECS, aiCapable } from "@/lib/ai/specs";
import { keyFacts as computeKeyFacts } from "@/lib/keyfacts";
import type { CompanyProfile } from "@/lib/types";
import UsageBar from "../components/UsageBar";
import Help from "../components/Help";
import OneOffPanel from "../components/OneOffPanel";
import DraftsPanel, { deleteDraftRemote, loadDraftRemote, saveDraftRemote } from "../components/DraftsPanel";

const NON_PUBLIC = MANUAL.map((m) => m.id);
/** Registre, ktoré sa nikdy neskúšajú automaticky (platený výpis, zákaz automatizácie) */
const ALWAYS_MANUAL: string[] = []; // Dôvera ide cez FirmAPI (keď je kľúč); bez kľúča sa vráti ako manuálna hneď

const STATUS_LABEL: Record<CheckResult["status"], string> = {
  ok: "Bez záznamu",
  warning: "Upozornenie",
  critical: "Negatívny záznam",
  info: "Informácia",
  pending: "Overuje sa…",
  manual: "Overiť manuálne",
  error: "Zdroj nedostupný",
};

const SOURCES = [
  "Register právnických osôb / Obchodný register",
  "Register účtovných závierok",
  "Finančná správa – daňoví dlžníci, DPH, index spoľahlivosti",
  "Sociálna poisťovňa – dlžníci",
  "Register úpadcov (konkurz, reštrukturalizácia)",
  "Register partnerov verejného sektora",
  "Médiá a internet",
];

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleString("sk-SK", { dateStyle: "long", timeStyle: "medium" }) : "–");
const eur = (n?: number) => (n === undefined || n === null ? "–" : `${Math.round(n).toLocaleString("sk-SK")} €`);

function safeGet<T>(k: string, d: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
}
function safeSet(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* úložisko nedostupné */
  }
}

/**
 * Rozpracované preverenie v tejto karte prehliadača (sessionStorage) – po prechode do AML preverenia alebo inej sekcie sa dá
 * vrátiť späť so všetkými zadanými údajmi (manuálne overenia, poznámky, obchod, indikátory). Pečať sa neobnovuje – pri ďalšom
 * uložení sa vytvorí nová podľa aktuálneho obsahu.
 */
const SCAN_DRAFT_KEY = "obozretne:scanDraft";
const DRAFT_MAX_AGE = 12 * 3600e3;
type ScanDraft = {
  savedAt: number;
  report: ScanReport;
  answers: ManualAnswers;
  notes: ManualNotes;
  replies: Record<string, string>;
  note: string;
  deal: DealInput;
  bank: BankAccountResult | null;
  aiResults: Record<string, CheckResult>;
  profilePatch: Partial<CompanyProfile>;
  coop: "new" | "existing";
  coopDate: string;
  showManual: boolean;
  /** id konceptu uloženého na serveri („Uložiť koncept“), ak bol uložený */
  draftId?: string | null;
};
function readScanDraft(): ScanDraft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(SCAN_DRAFT_KEY) || "null") as ScanDraft | null;
    return d?.report?.ico && Date.now() - d.savedAt < DRAFT_MAX_AGE ? d : null;
  } catch {
    return null;
  }
}

/** Stiahne PDF zapečateného protokolu vytvorené na serveri. Vráti false, keď server PDF nevytvoril (napr. bez prehliadača). */
async function downloadProtocolPdf(scanId: string, seq: number): Promise<boolean> {
  try {
    const r = await fetch(withOrg(`/api/protocol/pdf?scanId=${encodeURIComponent(scanId)}&seq=${seq}`));
    if (!r.ok || !(r.headers.get("content-type") || "").includes("pdf")) return false;
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `protokol-${scanId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return true;
  } catch {
    return false;
  }
}

export default function Page() {
  const me = useMe();
  const [ico, setIco] = useState("");
  // návrhy firiem pri písaní IČO alebo názvu (Register právnických osôb)
  type Sug = { ico: string; name: string; town?: string; address?: string; established?: string; terminated?: string };
  const [sugs, setSugs] = useState<Sug[]>([]);
  const [sugNote, setSugNote] = useState("");
  const [sugOpen, setSugOpen] = useState(false);
  const [sugActive, setSugActive] = useState(-1);
  const [sugBusy, setSugBusy] = useState(false);
  const sugSkip = useRef("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [answers, setAnswers] = useState<ManualAnswers>({});
  const [notes, setNotes] = useState<ManualNotes>({});
  /** Odpovede partnera na odporúčané otázky (napr. dôvod chýbajúcej závierky) – do protokolu */
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [author, setAuthor] = useState("");
  const [note, setNote] = useState("");
  const [recent, setRecent] = useState<{ ico: string; name?: string }[]>([]);
  const [showManual, setShowManual] = useState(false);
  // Údaje o obchode a indikátory rizika (SKDP 03/2024) – zadáva poverený zamestnanec
  const [deal, setDeal] = useState<DealInput>(EMPTY_DEAL);
  const [bank, setBank] = useState<BankAccountResult | null>(null);
  // Pečať protokolu (odtlačok + čas zápisu na serveri) – vytvorí sa pri uložení PDF
  const [seal, setSeal] = useState<Seal | null>(null);
  // Druh spolupráce: nová, alebo existujúca od rozhodného dátumu (spätné preverenie – len Rozšírené)
  const [coop, setCoop] = useState<"new" | "existing">("new");
  const [coopDate, setCoopDate] = useState("");
  const [sealing, setSealing] = useState(false);
  const [sealErr, setSealErr] = useState("");
  const [contactSnap, setContactSnap] = useState<Record<string, unknown> | null>(null);
  // Výsledky AI záložného overenia (prepíšu pôvodnú kontrolu) a doplnenia profilu
  const [aiResults, setAiResults] = useState<Record<string, CheckResult>>({});
  const [profilePatch, setProfilePatch] = useState<Partial<CompanyProfile>>({});
  const [aiBusy, setAiBusy] = useState<Record<string, boolean>>({});
  const [aiErr, setAiErr] = useState<Record<string, string>>({});
  const [retrying, setRetrying] = useState<Record<string, boolean>>({});
  const [aiSince, setAiSince] = useState<Record<string, number>>({});
  const [scanSince, setScanSince] = useState<number | null>(null);
  /** Živý priebeh AI overenia (čo agent práve robí) – zobrazí sa počas čakania */
  const [aiLive, setAiLive] = useState<Record<string, { kind: string; text: string; at: number }[]>>({});
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!Object.values(aiBusy).some(Boolean) && !loading) return;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [aiBusy, loading]);
  const lawyer = me?.mode === "advokat";
  const autoRan = useRef(false);

  const [restored, setRestored] = useState<number | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftMsg, setDraftMsg] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);
  useEffect(() => {
    setRecent(safeGet("recent", []));
    setAuthor(safeGet("author", ""));
    const sp = new URLSearchParams(location.search);
    const q = sp.get("ico");
    // návrat z AML (?resume=1), tlačidlom Späť alebo z inej sekcie → rozpracované preverenie z tejto karty (to isté IČO alebo bez IČO
    // v adrese); nové preverenie spustí „Preveriť znova“ alebo „Zavrieť a začať nové preverenie“
    // koncept uložený na serveri (?draft=…) – zo zoznamu „Rozpracované koncepty“
    const did = sp.get("draft");
    if (did && !autoRan.current) {
      autoRan.current = true;
      loadDraftRemote<ScanDraft>(did)
        .then(({ data }) => {
          applyDraft({ ...data, draftId: did }, Date.now());
          history.replaceState(null, "", `/app?ico=${data.report.ico}`);
        })
        .catch((e) => setError(`Koncept sa nepodarilo otvoriť: ${(e as Error).message}`));
      return;
    }
    const dr = !autoRan.current ? readScanDraft() : null;
    if (dr && (!q || dr.report.ico === q.replace(/\D/g, ""))) {
      autoRan.current = true;
      applyDraft(dr, dr.savedAt);
      if (sp.get("resume")) history.replaceState(null, "", `/app?ico=${dr.report.ico}`);
      return;
    }
    if (q && !autoRan.current) {
      autoRan.current = true; // vo vývoji React spúšťa efekt dvakrát – preverenie (a jeho záznam) má bežať raz
      setIco(q);
      run(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyDraft(dr: ScanDraft, at: number) {
    setIco(dr.report.ico);
    setReport(dr.report);
    setAnswers(dr.answers || {});
    setNotes(dr.notes || {});
    setReplies(dr.replies || {});
    setNote(dr.note || "");
    setDeal(dr.deal || EMPTY_DEAL);
    setBank(dr.bank || null);
    setAiResults(dr.aiResults || {});
    setProfilePatch(dr.profilePatch || {});
    setCoop(dr.coop || "new");
    setCoopDate(dr.coopDate || "");
    setShowManual(false);
    setDraftId(dr.draftId || null);
    setRestored(at);
  }
  const snapshot = (): ScanDraft | null => (report ? { savedAt: Date.now(), report, answers, notes, replies, note, deal, bank, aiResults, profilePatch, coop, coopDate, showManual: false, draftId } : null);

  /** „Uložiť koncept“ – rozpracované preverenie na server (pokračovať neskôr, na inom počítači alebo kolegom). */
  async function saveConcept() {
    const d = snapshot();
    if (!d) return;
    setDraftBusy(true);
    setDraftMsg("");
    try {
      const h = await saveDraftRemote({ id: draftId, kind: "scan", ico: d.report.ico, name: d.report.profile?.name || profilePatch.name, data: { ...d, draftId: undefined } });
      setDraftId(h.id);
      setDraftMsg(`Koncept uložený ${new Date(h.updatedAt).toLocaleTimeString("sk-SK", { hour: "2-digit", minute: "2-digit" })} – nájdete ho na úvode preverenia v časti „Rozpracované koncepty“.`);
    } catch (e) {
      setDraftMsg(`Koncept sa nepodarilo uložiť: ${(e as Error).message}`);
    } finally {
      setDraftBusy(false);
    }
  }

  // priebežné uloženie rozpracovaného preverenia v karte (po dokončení preverenia; nie počas behu)
  useEffect(() => {
    if (!report || loading || report.notFound) return;
    const t = setTimeout(() => {
      const d = snapshot()!;
      try {
        sessionStorage.setItem(SCAN_DRAFT_KEY, JSON.stringify(d));
      } catch {
        /* plné alebo nedostupné úložisko */
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, loading, answers, notes, replies, note, deal, bank, aiResults, profilePatch, coop, coopDate, draftId]);

  function discardDraft() {
    try {
      sessionStorage.removeItem(SCAN_DRAFT_KEY);
    } catch {
      /* */
    }
    setRestored(null);
    setDraftId(null);
    setDraftMsg("");
    setReport(null);
    setAnswers({});
    setNotes({});
    setReplies({});
    setNote("");
    setDeal(EMPTY_DEAL);
    setBank(null);
    setAiResults({});
    setProfilePatch({});
    setSeal(null);
    setIco("");
    history.replaceState(null, "", "/app");
  }

  useEffect(() => {
    const q = ico.trim();
    if (!q || q === sugSkip.current) return;
    const digits = q.replace(/\s/g, "");
    const isNum = /^\d+$/.test(digits);
    if ((isNum && digits.length < 6) || (!isNum && q.length < 3)) {
      setSugs([]);
      setSugNote("");
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      if (sugSkip.current === q) return; // medzitým sa spustilo preverenie
      setSugBusy(true);
      try {
        const r = await fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const j = await r.json().catch(() => ({}));
        if (sugSkip.current === q) return;
        setSugs(j.items || []);
        setSugNote(!r.ok ? `Návrhy nie sú dostupné (${j.error || `chyba ${r.status}`}) – zadajte IČO.` : j.note || (j.items?.length ? "" : "Nič sa nenašlo – skúste celé slovo z názvu alebo IČO."));
        setSugActive(-1);
        setSugOpen(true);
      } catch (e) {
        if ((e as Error).name !== "AbortError") { setSugNote("Návrhy sa nepodarilo načítať – zadajte IČO."); setSugOpen(true); }
      } finally {
        setSugBusy(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [ico]);

  function pickSug(s: Sug) {
    sugSkip.current = s.ico;
    setIco(s.ico);
    setSugOpen(false);
    setSugs([]);
    run(s.ico);
  }

  // zobudenie servera hneď po otvorení (studený štart) – preverenie potom nečaká na načítanie zoznamov
  const warmer = useWarm("/api/check?warm=1", Boolean(me) && !(me?.role === "admin" && !selectedOrg()));

  const contactEmptyNow = () => {
    const cs = (contactSnap || {}) as Record<string, any>;
    return !cs.active && !cs.personName && !cs.phone && !cs.email && !cs.note;
  };
  const printHideIf = (empty: boolean) => (empty ? "print-hide" : "");
  // tlač: bez úvodnej vety o výpadku registra (zdroj a dátum zálohy sú v riadku nad tým)
  const shortBackup = (t: string) =>
    t.replace(/^Register pri preverení neodpovedal, zobrazený je posledný úspešný výsledok z [^:]+:\s*/, "")
      .replace(/^Register pri preverení neodpovedal, údaj je zo záložnej databázy FirmAPI\.sk[^.]*?\)?\.\s*(Údaje môžu byť staršie[^.]*\.\s*)?/, "");

  async function run(value = ico, fresh = false) {
    const v = value.replace(/\s/g, "");
    if (!/^\d{6,8}$/.test(v)) {
      // zadaný názov: jediný návrh = preveriť ho, inak vybrať zo zoznamu
      if (!/^\d+$/.test(v) && sugs.length === 1) return pickSug(sugs[0]);
      setError(/^\d+$/.test(v) ? "IČO musí mať 6 až 8 číslic." : "Vyberte firmu zo zoznamu návrhov alebo zadajte IČO.");
      if (sugs.length) setSugOpen(true);
      return;
    }
    sugSkip.current = value.trim();
    setSugOpen(false);
    setLoading(true);
    setScanSince(Date.now());
    setError(null);
    setReport(null);
    await warmer.ready();
    setRestored(null);
    setDraftId(null);
    setDraftMsg("");
    setAnswers({});
    setNotes({});
    setReplies({});
    setNote("");
    setAiResults({});
    setProfilePatch({});
    setAiBusy({});
    setAiErr({});
    setAiLive({});
    try {
      const asOf = lawyer && coop === "existing" && coopDate ? `&asOf=${coopDate}` : "";
      if (lawyer && coop === "existing" && !coopDate) {
        setError("Zadajte dátum začiatku existujúcej spolupráce, alebo zvoľte novú spoluprácu.");
        setLoading(false);
        return;
      }
      const r = await fetch(withOrg(`/api/check?ico=${v}&stream=1${asOf}${fresh ? "&fresh=1" : ""}`));
      if (r.status === 401) {
        location.href = `/login?next=${encodeURIComponent(`/app?ico=${v}`)}`;
        return;
      }
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || `Chyba ${r.status}`);
      }
      // Priebežné výsledky: karta sa doplní hneď, ako daný zdroj odpovie
      const ico8 = v.padStart(8, "0");
      const now = new Date().toISOString();
      let live: ScanReport = {
        scanId: "",
        ico: ico8,
        scannedAt: now,
        profile: { ico: ico8 },
        checks: AUTO_ORDER.map(pendingCheck),
        verdict: computeVerdict([]),
        keyFacts: [],
        appVersion: "",
      };
      setReport(live);
      history.replaceState(null, "", `?ico=${ico8}`);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let final: ScanReport | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "ping") continue;
          if (ev.type === "start") live = { ...live, scanId: ev.scanId || live.scanId, scannedAt: ev.scannedAt || live.scannedAt, scannedBy: ev.scannedBy, orgName: ev.orgName, ai: ev.ai };
          else if (ev.type === "check") {
            const i = live.checks.findIndex((c) => c.id === ev.check.id);
            const checksNext = i >= 0 ? live.checks.map((c, k) => (k === i ? ev.check : c)) : [...live.checks, ev.check];
            live = { ...live, checks: checksNext, profile: { ...live.profile, ...ev.profile } };
          } else if (ev.type === "done") final = ev.report;
          else if (ev.type === "error") throw new Error(ev.error);
          setReport(final || live);
        }
      }
      // spojenie sa prerušilo pred koncom: nedokončené zdroje → nedostupné (dajú sa skúsiť znova), verdikt z toho, čo prišlo
      const j: ScanReport = final || {
        ...live,
        incomplete: true,
        checks: live.checks.map((c) => (c.status === "pending" ? { ...c, status: "error" as const, summary: "Zdroj neodpovedal – spojenie so serverom sa prerušilo pred koncom preverenia. Skúste znova alebo overte v zdroji.", findings: [], verifyUrl: c.sourceUrl } : c)),
      };
      if (!final) j.verdict = computeVerdict(j.checks);
      setReport(j);
      setDeal(EMPTY_DEAL);
      setBank(null);
      setSeal(null);
      setSealErr("");
      if (!j.notFound) {
        setShowManual(true);
        autoAi(j);
      }
      const next = [{ ico: j.ico, name: j.profile?.name }, ...recent.filter((x) => x.ico !== j.ico)].slice(0, 8);
      setRecent(next);
      safeSet("recent", next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const baseChecks = useMemo(() => (report ? report.checks.map((c) => aiResults[c.id] || c) : []), [report, aiResults]);
  const profile = useMemo(() => (report ? ({ ...report.profile, ...profilePatch } as CompanyProfile) : null), [report, profilePatch]);
  const dealCheck = useMemo(() => (profile ? buildDealCheck(deal, profile, bank) : null), [deal, profile, bank]);
  const checks = useMemo(() => {
    const base = applyManual(baseChecks, answers, notes, replies);
    return dealCheck ? [...base, dealCheck] : base;
  }, [baseChecks, answers, notes, replies, dealCheck]);
  const facts = useMemo(() => (profile ? computeKeyFacts(profile, checks) : []), [profile, checks]);
  const pendingCount = checks.filter((c) => c.status === "pending").length;
  // po dokončení preverenia posunie stránku tak, aby bol panel výsledku celý viditeľný (raz na preverenie, len ak by bol pod okrajom okna)
  const resultRef = useRef<HTMLDivElement>(null);
  const scrolledFor = useRef<string>("");
  useEffect(() => {
    if (!report || report.notFound || pendingCount > 0 || scrolledFor.current === report.scanId) return;
    scrolledFor.current = report.scanId;
    const el = resultRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.bottom > window.innerHeight && window.scrollY < el.offsetTop) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [report, pendingCount]);
  // koliesko priebehu: všetky zdroje, ktoré server skúša sám (aj registre bez API – VšZP, Union, ÚVO, diskvalifikácie, OV, exekúcie);
  // mimo sú len tie vždy ručné (CRE, Dôvera) a karta obchodu
  const totalAuto = checks.filter((c) => !ALWAYS_MANUAL.includes(c.id) && c.id !== "deal").length || 1;
  const alwaysManualCount = checks.filter((c) => ALWAYS_MANUAL.includes(c.id)).length;
  // neverejné registre, ktoré sa podarilo overiť automaticky (dopyt servera, index Obchodného vestníka alebo AI), sa správajú ako bežné kontroly
  const nonPublic = useMemo(() => NON_PUBLIC.filter((id) => (baseChecks.find((c) => c.id === id)?.status ?? "manual") === "manual"), [baseChecks]);
  const verdict = useMemo(() => (report ? computeVerdict(checks, { ignore: lawyer ? [] : nonPublic }) : null), [report, checks, lawyer, nonPublic]);
  // Vo verzii Firma sa neverejné registre zobrazujú len ako odporúčané doplnkové overenia na konci
  const extra = useMemo(() => (lawyer ? [] : checks.filter((c) => nonPublic.includes(c.id))), [checks, lawyer, nonPublic]);
  const pendingManual = useMemo(
    () => (lawyer ? checks.filter((c) => (baseChecks.find((o) => o.id === c.id)?.status === "manual" || baseChecks.find((o) => o.id === c.id)?.status === "error")) : []),
    [checks, lawyer, baseChecks],
  );
  const openManual = pendingManual.filter((c) => !answers[c.id]).length;
  /** Počet všetkých kontrol registrov (bez karty údajov o obchode) – pre zápis „X/Y položiek“ */
  const totalChecks = checks.filter((c) => c.id !== "deal").length;
  const grouped = useMemo(() => {
    const g = new Map<CategoryId, CheckResult[]>();
    for (const c of checks) if (lawyer || !nonPublic.includes(c.id)) g.set(c.category, [...(g.get(c.category) || []), c]);
    return (Object.keys(CATEGORIES) as CategoryId[]).filter((k) => g.has(k)).map((k) => [k, g.get(k)!] as const);
  }, [checks, lawyer, nonPublic]);

  /** Znovu spustí jeden zdroj (po výpadku / časovom limite). */
  async function retryOne(id: string) {
    if (!report || !profile) return;
    setRetrying((s) => ({ ...s, [id]: true }));
    try {
      const r = await fetch("/api/check/one", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ico: report.ico, id, profile }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setAiResults((s) => ({ ...s, [id]: j.check })); // prepíše pôvodný výsledok (rovnaký mechanizmus ako AI)
      if (j.profile) setProfilePatch((s) => ({ ...s, ...j.profile }));
    } catch (e) {
      setAiErr((s) => ({ ...s, [id]: (e as Error).message }));
    } finally {
      setRetrying((s) => ({ ...s, [id]: false }));
    }
  }

  /** Pred tlačou zapečatí konečný obsah protokolu na serveri (odtlačok + čas) a potom otvorí tlač do PDF. */
  async function sealAndPrint() {
    if (!report || !profile || !verdict) return;
    const sealed = await doSeal();
    // protokol je uložený → koncept na serveri už netreba
    if (sealed && draftId) {
      void deleteDraftRemote(draftId);
      setDraftId(null);
      setDraftMsg("");
    }
    // PDF vytvorí server (rovnaké na Mac aj Windows); keď sa nepodarí, otvorí sa tlač prehliadača ako doteraz
    if (sealed && (await downloadProtocolPdf(sealed.scanId, sealed.seq))) return;
    setTimeout(() => window.print(), 450); // čas na vykreslenie QR kódu pečate
  }

  /** Spoločný protokol: zapečatí aktuálny stav preverenia partnera a otvorí AML preverenie toho istého IČO s pripojením pečate. */
  async function sealAndAml() {
    if (!report || !profile || !verdict) return;
    const s = await doSeal();
    try {
      sessionStorage.setItem(SCAN_DRAFT_KEY, JSON.stringify(snapshot()));
    } catch {
      /* */
    }
    if (s) location.href = `/app/aml?ico=${encodeURIComponent(report.ico)}&scan=${encodeURIComponent(s.scanId)}&seq=${s.seq}`;
  }

  async function doSeal(): Promise<{ scanId: string; seq: number } | null> {
    if (!report || !profile || !verdict) return null;
    let out: { scanId: string; seq: number } | null = null;
    setSealing(true);
    setSealErr("");
    try {
      const r = await fetch(withOrg("/api/protocol/seal"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scanId: report.scanId, ico: report.ico, scannedAt: report.scannedAt, asOf: report.asOf, profile, checks, verdict, keyFacts: facts, deal, contact: contactSnap, note, author, appVersion: report.appVersion }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setSeal(j);
      out = j;
    } catch (e) {
      setSeal(null);
      setSealErr(`Pečať sa nepodarilo zapísať (${(e as Error).message}) – protokol sa vytlačí bez odtlačku.`);
    } finally {
      setSealing(false);
    }
    return out;
  }

  const retryButton = (c: CheckResult) => {
    const cur = baseChecks.find((o) => o.id === c.id) || c;
    const retryable = AUTO_ORDER.includes(c.id) || NON_PUBLIC.includes(c.id) || c.id === "aml";
    // AML na požiadanie (spoplatnené volania): tlačidlo spustí preverenie mien
    if (c.id === "aml" && (c.data as any)?.onDemand)
      return (
        <button className="mbtn no-print" disabled={retrying[c.id]} onClick={() => retryOne(c.id)}>
          {retrying[c.id] ? "Preverujem sankcie a PEP…" : "Spustiť AML preverenie"}
        </button>
      );
    if (!retryable || (cur.status !== "error" && cur.status !== "manual")) return null;
    return (
      <button className="mbtn no-print" disabled={retrying[c.id]} onClick={() => retryOne(c.id)}>
        {retrying[c.id] ? "Skúšam znova…" : "Skúsiť znova"}
      </button>
    );
  };

  /** AI záložné overenie jedného zdroja. */
  async function runAi(check: CheckResult, rep: ScanReport, prof: CompanyProfile) {
    setAiBusy((s) => ({ ...s, [check.id]: true }));
    setAiSince((s) => ({ ...s, [check.id]: Date.now() }));
    setAiErr((s) => ({ ...s, [check.id]: "" }));
    try {
      setAiLive((s) => ({ ...s, [check.id]: [{ kind: "info", text: "Odosielam požiadavku na server…", at: Date.now() }] }));
      const r = await fetch("/api/ai/fallback?stream=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ico: rep.ico, check, profile: prof }),
      });
      if (!r.ok || !r.body) {
        const e = await r.json().catch(() => ({}));
        throw new Error(e.error || `Chyba ${r.status}`);
      }
      // NDJSON: kroky agenta prichádzajú priebežne, na konci výsledok
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let j: { check: CheckResult; profilePatch?: Partial<CompanyProfile> } | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "step") setAiLive((s) => ({ ...s, [check.id]: [...(s[check.id] || []), { kind: ev.kind, text: ev.text, at: ev.at }].slice(-40) }));
          else if (ev.type === "error") throw new Error(ev.error);
          else if (ev.type === "result") j = ev;
        }
      }
      if (!j) throw new Error("Spojenie so serverom sa prerušilo pred dokončením – skúste znova.");
      setAiResults((s) => ({ ...s, [check.id]: j!.check }));
      if (j.profilePatch) setProfilePatch((s) => ({ ...s, ...j!.profilePatch }));
      return j.profilePatch as Partial<CompanyProfile> | undefined;
    } catch (e) {
      setAiErr((s) => ({ ...s, [check.id]: (e as Error).message }));
    } finally {
      setAiBusy((s) => ({ ...s, [check.id]: false }));
      setAiLive((s) => {
        const n = { ...s };
        delete n[check.id];
        return n;
      });
    }
  }

  /** Živý priebeh AI agenta pod tlačidlom: posledné kroky, najnovší zvýraznený, s časom od začiatku. */
  const aiLiveBox = (c: CheckResult) => {
    const ev = aiLive[c.id];
    if (!aiBusy[c.id] || !ev?.length) return null;
    const t0 = aiSince[c.id] || ev[0].at;
    const shown = ev.slice(-8);
    return (
      <div className="ai-live no-print" aria-live="polite">
        <div className="ai-live-head">
          <span className="ai-live-dot" /> AI pracuje · {Math.round((Date.now() - t0) / 1000)} s · {(() => { const n = ev.filter((e) => e.kind === "act").length; return `${n} ${n === 1 ? "akcia" : n >= 2 && n <= 4 ? "akcie" : "akcií"}`; })()}
        </div>
        <ol>
          {shown.map((e, i) => (
            <li key={`${e.at}-${i}`} className={`k-${e.kind}${i === shown.length - 1 ? " now" : ""}`}>
              <span className="t">{Math.max(0, Math.round((e.at - t0) / 1000))} s</span> {e.text}
            </li>
          ))}
        </ol>
      </div>
    );
  };

  /** Po preverení: AI automaticky doplní zdroje, ktoré zlyhali (a pri zapnutej voľbe aj registre bez API). */
  async function autoAi(rep: ScanReport) {
    if (!rep.ai?.available || !rep.ai.auto) return;
    const failed = (c: CheckResult) => c.status === "error" || (c.status === "manual" && c.automated !== false) || (c.status === "manual" && c.id.startsWith("fs-"));
    let prof: CompanyProfile = rep.profile;
    const rpo = rep.checks.find((c) => c.id === "rpo");
    if (rpo && failed(rpo) && aiCapable("rpo")) prof = { ...prof, ...((await runAi(rpo, rep, prof)) || {}) };
    const todo = rep.checks.filter((c) => c.id !== "rpo" && aiCapable(c.id) && (failed(c) || (rep.ai!.noApiSources && NON_PUBLIC.includes(c.id))));
    // max. 3 súbežne
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(3, todo.length) }, async () => { while (i < todo.length) await runAi(todo[i++], rep, prof); }));
  }

  const aiButton = (c: CheckResult) => {
    if (!report?.ai?.available || !AI_SPECS[c.id]) return null;
    if (AI_SPECS[c.id].disabled) return <span className="src no-print" title={AI_SPECS[c.id].disabled}>AI: nedostupné</span>;
    const orig = report.checks.find((o) => o.id === c.id)!;
    const offer = orig.status === "manual" || orig.status === "error" || aiResults[c.id];
    if (!offer) return null;
    return (
      <button className="mbtn ai no-print" disabled={aiBusy[c.id]} onClick={() => profile && runAi(orig, report, profile)}>
        {aiBusy[c.id] ? `AI pracuje… ${Math.round((Date.now() - (aiSince[c.id] || Date.now())) / 1000)} s` : aiResults[c.id] ? "Overiť cez AI znova" : "Overiť cez AI"}
      </button>
    );
  };

  const aiBadge = (c: CheckResult) =>
    c.ai ? (
      <div className="ai-note">
        <span className={`pill ${c.status === "manual" ? "s-manual" : "s-ai"}`}>{c.status === "manual" ? "AI nevedela overiť" : "Overené AI"}</span>{" "}
        <span className="src">
          {c.ai.provider === "typesafe" ? "Jev (TypeSafe)" : c.ai.provider === "openai" ? "OpenAI" : "Claude"} · {c.ai.model} · {c.ai.provider === "typesafe" ? "server vyplnil formulár, Jev vyhodnotil výsledok" : c.ai.mode === "browser" ? `agent s prehliadačom (${c.ai.steps ?? 0} krokov)` : "webové vyhľadávanie"} · {new Date(c.ai.at).toLocaleTimeString("sk-SK")}
          {c.ai.rejected ? ` · ${c.ai.rejected}` : ""}
        </span>
        {c.ai.note && <div className="src">{c.ai.note}</div>}
        {c.status === "manual" && (
          <div className="src">
            {c.ai.mode === "browser"
              ? "Agent prešiel registrom, no výsledok nevedel potvrdiť (pozri zhrnutie a kroky). "
              : c.ai.evidence?.length
                ? "AI otvorila len tieto stránky – k výsledku vyhľadávania pre dané IČO sa nedostala, preto nič nepotvrdila. "
                : "AI sa k výsledku vyhľadávania nedostala a nič nepotvrdila. "}
            Výsledok označte manuálne.
          </div>
        )}
        {c.ai.trace && c.ai.trace.length > 0 && (
          <details className="ai-trace no-print" open={c.status === "manual"}>
            <summary>Kroky agenta v registri</summary>
            <ol>{c.ai.trace.map((t, i) => <li key={i}>{t}</li>)}</ol>
          </details>
        )}
        {c.ai.evidence?.length > 0 && (
          <ul className="evidence">
            {c.ai.evidence.map((e, i) => (
              <li key={i}><a className="verify" href={e.url} target="_blank" rel="noreferrer">{new URL(e.url).hostname}</a>{e.quote ? <> – „{e.quote}“</> : null}</li>
            ))}
          </ul>
        )}
      </div>
    ) : null;

  /** Manuálne overenie: výsledok + poznámka, čo poverený zamestnanec zistil (ide do protokolu); výsledok AI možno zahodiť. */
  const manualButtons = (c: CheckResult) => (
    <>
      <span className="src no-print">Výsledok manuálneho overenia:</span>
      {(["clean", "found"] as const).map((a) => (
        <button key={a} className={`mbtn ${answers[c.id] === a ? `on-${a}` : ""}`} onClick={() => setAnswers((s) => ({ ...s, [c.id]: s[c.id] === a ? undefined : a }))}>
          {a === "clean" ? "Bez záznamu" : "Záznam nájdený"}
        </button>
      ))}
      {aiResults[c.id] && !aiBusy[c.id] && (
        <button className="mbtn no-print" title="Odstráni výsledok AI; kontrola sa vráti na manuálne overenie" onClick={() => setAiResults((s) => { const n = { ...s }; delete n[c.id]; return n; })}>
          Zahodiť výsledok AI
        </button>
      )}
      {answers[c.id] && (
        <input
          className="manual-note no-print"
          value={notes[c.id] || ""}
          onChange={(e) => setNotes((s) => ({ ...s, [c.id]: e.target.value }))}
          placeholder={answers[c.id] === "found" ? "Čo ste zistili – napr. výška dlhu, dátum, číslo konania (do protokolu)" : "Poznámka k overeniu – napr. dátum a stav zoznamu (do protokolu)"}
          maxLength={600}
        />
      )}
    </>
  );

  const ruz = checks.find((c) => c.id === "ruz");
  const news = checks.find((c) => c.id === "news");
  const metrics = ((ruz?.data as any)?.metrics || []) as any[];
  const p = profile;

  // Číslované odkazy na zdroje pre tlač (namiesto dlhých adries pri každej kontrole)
  const refs = useMemo(() => {
    const list: { n: number; url: string; name: string }[] = [];
    const byUrl = new Map<string, number>();
    for (const [, items] of grouped)
      for (const c of items) {
        if (!c.verifyUrl || byUrl.has(c.verifyUrl)) continue;
        byUrl.set(c.verifyUrl, list.length + 1);
        list.push({ n: list.length + 1, url: c.verifyUrl, name: c.name });
      }
    return { list, byUrl };
  }, [grouped]);
  // poznámky k rozsahu zdrojov (čo zdroj nepokrýva) – malým pod protokolom, pri kontrole len číslo
  const srcNotes = useMemo(() => {
    const list: { n: number; text: string }[] = [];
    const byId = new Map<string, number>();
    for (const [, items] of grouped)
      for (const c of items) {
        if (!c.note) continue;
        const have = list.find((x) => x.text === c.note);
        if (have) { byId.set(c.id, have.n); continue; }
        list.push({ n: list.length + 1, text: c.note });
        byId.set(c.id, list.length);
      }
    return { list, byId };
  }, [grouped]);

  return (
    <>
      <Header me={me} active="check" />

      <main className="wrap">
        <section className={`hero no-print${report && !report.notFound ? " compact" : ""}`}>
          <div className="app-kicker"><span>Preverenie partnera · <a href="/navod-preverenie-partnera.pdf" target="_blank" rel="noreferrer">Návod (PDF)</a></span><ListsUpdated /></div>
          {me && <UsageBar kind="check" isAdmin={me.role === "admin"} />}
          <h1>Koho <span className="acc">preveríme?</span></h1>
          <p>
            {lawyer
              ? "Overí partnera vo verejných registroch, v závierkach a v médiách. Ak niektorý register práve neodpovedá, aplikácia ponúkne poverenému zamestnancovi manuálne overenie s odkazom priamo do registra. Výsledkom je hodnotenie rizika a protokol s časom preverenia."
              : "Zadajte IČO a do pol minúty uvidíte, čo o spoločnosti uvádzajú verejné registre: obchodný register, dane a DPH, poisťovne, konkurzy, závierky aj médiá. Výsledok si uložíte ako PDF."}
          </p>
          {restored && report && (
            <div className="okmsg restored-msg">
              Pokračujete v rozpracovanom preverení <b>{report.profile?.name || `IČO ${report.ico}`}</b> – zadané údaje ostali zachované
              (uložené {new Date(restored).toLocaleTimeString("sk-SK", { hour: "2-digit", minute: "2-digit" })}).{" "}
              <button type="button" className="linkbtn" onClick={discardDraft}>Zavrieť a začať nové preverenie</button>
            </div>
          )}
          {me?.role === "admin" && !selectedOrg() && (
            <div className="err" style={{ marginBottom: 12 }}>Ako správca platformy najprv v hornej lište zvoľte firmu, v mene ktorej preverujete – preverenie sa zapíše do jej databázy a protokolu.</div>
          )}
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              run();
            }}
          >
            <div className="search-box">
              <input
                placeholder="IČO alebo názov firmy, napr. 31322832 alebo Slovnaft"
                value={ico}
                onChange={(e) => {
                  sugSkip.current = "";
                  setIco(e.target.value);
                  setError(null);
                }}
                onFocus={() => { void warmer.warm(); if (sugs.length) setSugOpen(true); }}
                onBlur={() => setTimeout(() => setSugOpen(false), 150)}
                onKeyDown={(e) => {
                  if (!sugOpen || !sugs.length) return;
                  if (e.key === "ArrowDown") { e.preventDefault(); setSugActive((i) => Math.min(sugs.length - 1, i + 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setSugActive((i) => Math.max(-1, i - 1)); }
                  else if (e.key === "Escape") setSugOpen(false);
                  else if (e.key === "Enter" && sugActive >= 0) { e.preventDefault(); pickSug(sugs[sugActive]); }
                }}
                aria-label="IČO alebo názov firmy"
                aria-autocomplete="list"
                aria-expanded={sugOpen}
                role="combobox"
                autoComplete="off"
                autoFocus
              />
              {ico && (
                <button type="button" className="search-clear" aria-label="Vymazať" onClick={() => { setIco(""); setSugs([]); setSugNote(""); setSugOpen(false); setError(null); }}>
                  ×
                </button>
              )}
              {sugOpen && (sugs.length > 0 || sugNote || sugBusy) && (
                <ul className="suggest" role="listbox">
                  {sugs.map((s, i) => (
                    <li key={s.ico} role="option" aria-selected={i === sugActive}>
                      <button type="button" className={i === sugActive ? "on" : ""} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setSugActive(i)} onClick={() => pickSug(s)}>
                        <span className={`sg-dot${s.terminated ? " off" : ""}`} aria-hidden="true" />
                        <span className="sg-main">
                          <span className="sg-name">{s.name}{s.terminated && <span className="sg-gone"> · zaniknutá {new Date(s.terminated).getFullYear()}</span>}</span>
                          <span className="sg-meta">IČO {s.ico}</span>
                        </span>
                        <span className="sg-town">{s.town || (s.address ? s.address.split(",").pop()!.replace(/^\s*\d{3}\s?\d{2}\s*/, "").trim() : "")}</span>
                      </button>
                    </li>
                  ))}
                  {(sugNote || (sugBusy && !sugs.length)) && <li className="sg-note">{sugBusy && !sugs.length ? "Hľadám v registri…" : sugNote}</li>}
                </ul>
              )}
            </div>
            <button className="btn" disabled={loading}>{loading ? "Preverujem…" : "Preveriť"}</button>
          </form>
          <WarmBadge state={warmer.state} />
          <div className="hero-row">
          {lawyer && (
            <div className="coop">
              <label className="check-row"><input type="radio" name="coop" checked={coop === "new"} onChange={() => setCoop("new")} /><span>Nová spolupráca</span></label>
              <label className="check-row">
                <input type="radio" name="coop" checked={coop === "existing"} onChange={() => setCoop("existing")} />
                <span>Existujúca spolupráca od</span>
              </label>
              <input type="date" value={coopDate} max={new Date().toISOString().slice(0, 10)} min="1993-01-01" onChange={(e) => { setCoopDate(e.target.value); if (e.target.value) setCoop("existing"); }} aria-label="Rozhodný dátum začiatku spolupráce" disabled={coop !== "existing"} />
              <span className="hint coop-hint" style={{ margin: 0 }}>Pri existujúcej spolupráci protokol doplní, čo bolo k rozhodnému dátumu zistiteľné z registrov (spätné preverenie).</span>
            </div>
          )}
          {recent.length > 0 && (
            <div className="recent">
              {recent.map((r) => (
                <button key={r.ico} className="chip" onClick={() => { setIco(r.ico); run(r.ico); }} title={r.name}>
                  {r.ico}{r.name ? ` · ${r.name.slice(0, 28)}` : ""}
                </button>
              ))}
            </div>
          )}
          </div>
          {error && <div className="err">{error}</div>}
          {loading && !report && (
            <ul className="loading">
              {SOURCES.map((s) => <li key={s}>⏳ {s}</li>)}
              <li>Preverenie trvá zvyčajne 10–30 sekúnd.</li>
            </ul>
          )}
        </section>

        {me?.oneOff && !report && !loading && <OneOffPanel compact part="check" />}
        {me && !(me.role === "admin" && !selectedOrg()) && !report && !loading && (
          <DraftsPanel kind="scan" canEdit={me.orgRole !== "citatel"} hrefFor={(h) => `/app?draft=${h.id}`} />
        )}

        {report?.notFound && (
          <section className="card verdict not_recommended notfound" style={{ ["--s" as any]: 0 }}>
            <div className="score"><div><div><b>?</b><br /><span>IČO</span></div></div></div>
            <div>
              <p className="vlabel">IČO {report.ico} sa v registri nenašlo</p>
              <div className="vmeta">Stav k {fmtDate(report.scannedAt)} · č. {report.scanId}</div>
              <p style={{ margin: "10px 0 0" }}>
                Register právnických osôb (Štatistický úrad SR) neeviduje subjekt s týmto IČO. Bez identifikácie subjektu nie je možné pokračovať
                v ďalších kontrolách – dane, poisťovne, konkurzy ani médiá sa nepreverovali a preverenie sa nezapísalo do databázy preverených spoločností.
              </p>
              <ul className="reasons">
                <li>Skontrolujte IČO na faktúre alebo v zmluve – má 8 číslic (staršie 6), bez medzier.</li>
                <li>Ak ide o zahraničný subjekt, nemá slovenské IČO – overte ho v registri jeho štátu (napr. ARES v ČR, Handelsregister v DE) alebo cez VIES podľa IČ DPH.</li>
                <li>Ak partner tvrdí, že spoločnosť existuje, ale v registri nie je, je to samo osebe závažný signál – vyžiadajte výpis z obchodného registra.</li>
              </ul>
              <div className="toolbar no-print">
                <a className="btn ghost" href={`https://www.orsr.sk/hladaj_ico.asp?ICO=${report.ico}&SID=0`} target="_blank" rel="noreferrer">Overiť v ORSR ↗</a>
                <button className="btn ghost" title="Obíde uložené výsledky a položí všetky dopyty do registrov nanovo" onClick={() => run(report.ico, true)}>Preveriť znova</button>
              </div>
            </div>
          </section>
        )}

        {report && !report.notFound && verdict && p && (
          <>
            <div className="print-only print-head">
              <div className="ph-row">
                <div>
                  <div className="ph-label">Protokol o preverení obchodného partnera</div>
                  <h1>{p.name || "Neznámy subjekt"} <span className="ph-ico">· IČO {p.ico}</span></h1>
                </div>
                <span className="ph-word"><span className="o">o</span>bozretne<span className="d">.</span></span>
              </div>
              {report.asOf && <div className="ph-retro">Spätné preverenie vyhotovené {fmtDate(report.scannedAt)} k rozhodnému dátumu začiatku spolupráce {new Date(report.asOf).toLocaleDateString("sk-SK")}</div>}
              <div className="ph-meta">Číslo preverenia {report.scanId} · Stav k {fmtDate(report.scannedAt)}{report.orgName ? ` · Preverila ${report.orgName}` : ""}{report.scannedBy ? ` (${report.scannedBy})` : ""} · {lawyer ? "rozšírené overenie" : "štandardné overenie"}</div>
            </div>

            {pendingCount > 0 ? (
              <section className="card vpanel vprogress">
                <header className="vp-top">
                  <div className="vp-co">
                    <h2 className="vp-name">{p.name || `IČO ${p.ico}`}</h2>
                    <span className="vp-sub">{p.name ? <>IČO {p.ico}{p.address ? ` · ${p.address}` : ""}</> : "Hľadám subjekt v obchodnom registri…"}</span>
                  </div>
                  <div className="vp-pills">
                    <span className="vp-pill"><span className="vp-spin" aria-hidden /> Preverujem</span>
                    {scanSince ? <span className="vp-meta">{Math.round((Date.now() - scanSince) / 1000)} s</span> : null}
                  </div>
                </header>
                <div className="vp-body">
                  <div className="vp-score">
                    <div className="vp-score-top">
                      <span className="vp-eyebrow">Hotové zdroje</span>
                      <div className="vp-num">
                        <b>{totalAuto - pendingCount}</b>
                        <span>/{totalAuto}</span>
                      </div>
                      <div className="vp-scale" role="progressbar" aria-valuemin={0} aria-valuemax={totalAuto} aria-valuenow={totalAuto - pendingCount} aria-label="Priebeh preverenia">
                        <div className="vp-track"><i style={{ flex: 1 }} /></div>
                        <div className="vp-fill vp-fill-brand" style={{ width: `${Math.round(((totalAuto - pendingCount) / totalAuto) * 100)}%` }} />
                      </div>
                    </div>
                    <div className="vp-verdict">
                      <div className="vp-level">Preverujem…</div>
                      <p>Výsledky sa zobrazujú priebežne, ako jednotlivé registre odpovedajú. Preverenie trvá zvyčajne 10 – 30 sekúnd.</p>
                    </div>
                  </div>
                  <div className="vp-why">
                    <div className="vp-why-head">
                      <span className="vp-eyebrow">Čaká sa na</span>
                      <span className="vp-count">{pendingCount} {pendingCount === 1 ? "zdroj" : pendingCount < 5 ? "zdroje" : "zdrojov"}</span>
                    </div>
                    <ul className="vp-wait">
                      {checks.filter((c) => c.status === "pending").map((c) => <li key={c.id}>{c.name}</li>)}
                    </ul>
                    {alwaysManualCount ? <div className="vp-capnote">Mimo počtu: {alwaysManualCount} {alwaysManualCount === 1 ? "register" : "registre"} vždy na ručné overenie ({checks.filter((c) => ALWAYS_MANUAL.includes(c.id)).map((c) => c.name.replace(/^Dlžníci zdravotnej poisťovne /, "")).join(", ")}).</div> : null}
                    {scanSince && Date.now() - scanSince > 12000 ? <div className="vp-capnote">Niektoré registre dnes odpovedajú pomaly – po 25 s sa zdroj označí ako nedostupný a dá sa skúsiť znova.</div> : null}
                  </div>
                </div>
              </section>
            ) : (
            <div ref={resultRef} className="result-anchor">
            <VerdictPanel
              verdict={verdict}
              checks={checks}
              profile={p}
              scannedAt={report.scannedAt}
              scanId={report.scanId}
              asOf={report.asOf}
              incomplete={report.incomplete}
              ignore={lawyer ? [] : nonPublic}
              onOpenManual={lawyer ? () => setShowManual(true) : undefined}
              onRescan={() => run(report.ico, true)}
              saveHref="#ulozit-protokol"
              note={!lawyer ? <div className="hint">Hodnotenie vychádza z verejných registrov a zoznamov ku dňu a času preverenia.</div> : undefined}
            />
            </div>
            )}

            {Object.values(aiBusy).some(Boolean) && (
              <div className="ai-running no-print">AI dohľadáva údaje v zdrojoch, ktoré nie sú dostupné cez API ({Object.values(aiBusy).filter(Boolean).length})… Výsledok sa priebežne dopĺňa.</div>
            )}
            {me?.role === "admin" && typeof location !== "undefined" && new URLSearchParams(location.search).has("diag") && (() => {
              const done = checks.filter((c) => c.status !== "manual" && c.status !== "error");
              const failed = baseChecks.filter((c) => c.status === "error" || (c.status === "manual" && c.automated !== false));
              const noKey = baseChecks.filter((c) => c.status === "manual" && c.automated === false && c.id.startsWith("fs-"));
              const nonPub = baseChecks.filter((c) => NON_PUBLIC.includes(c.id) && c.status === "manual");
              return (
                <section className="card coverage">
                  <h2>Pokrytie overenia</h2>
                  <p style={{ margin: 0 }}>
                    <b>{done.length} z {checks.length}</b> zdrojov overených automaticky{Object.values(aiResults).some((c) => c.status !== "manual") ? " (vrátane AI)" : ""}.
                  </p>
                  <ul className="src" style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                    {noKey.length > 0 && <li>{noKey.length}× Finančná správa – chýba bezplatný kľúč <code>FS_API_KEY</code> (admin ho doplní vo Verceli).</li>}
                    {failed.length > 0 && <li>{failed.length}× zdroj neodpovedal alebo vrátil nejednoznačný výsledok: {failed.map((c) => c.name).join(", ")}.</li>}
                    {nonPub.length > 0 && <li>{nonPub.length}× register bez verejného prístupu ({nonPub.map((c) => c.name.replace(/^Dlžníci /, "")).join(", ")}){report.ai?.available ? " – AI overí tie, ktoré sa dajú." : " – s AI kľúčom by sa 5 z nich overilo automaticky."}</li>}
                  </ul>
                </section>
              );
            })()}
            <KeyFacts facts={facts} />

            {/* Identifikácia pod verdiktom a kľúčovými otázkami */}
            <section className="card">
              <h2>Identifikácia subjektu</h2>
              <p className="company-name">{p.name || "Neznámy subjekt"}</p>
              <dl className="profile kv">
                <div><dt>IČO</dt><dd>{p.ico}</dd></div>
                <div><dt>DIČ</dt><dd>{p.dic || "–"}</dd></div>
                <div><dt>IČ DPH</dt><dd>{p.icDph || "–"}</dd></div>
                <div><dt>Právna forma</dt><dd>{p.legalForm || "–"}</dd></div>
                <div><dt>Sídlo</dt><dd>{p.address || "–"}</dd></div>
                <div><dt>Deň vzniku</dt><dd>{p.established || "–"}{p.terminated ? ` · zánik ${p.terminated}` : ""}</dd></div>
                <div><dt>Registrácia</dt><dd>{[p.registrationOffice, p.registrationNumber].filter(Boolean).join(", ") || "–"}</dd></div>
                <div><dt>Hlavná činnosť</dt><dd>{p.mainActivity || "–"}</dd></div>
                <div><dt>Základné imanie</dt><dd>{eur(p.equity)}</dd></div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <dt>Štatutárny orgán</dt>
                  <dd>{p.statutory?.length ? p.statutory.map((s) => `${s.name} (${s.role}${s.since ? `, od ${s.since}` : ""})`).join("; ") : "–"}</dd>
                </div>
                <div style={{ gridColumn: "1 / -1" }} className="acting">
                  <dt>Kto za spoločnosť koná a podpisuje</dt>
                  <dd>
                    {p.acting ? <>{p.acting}<span className="src-note"> ({p.actingSource === "ORSR" ? "Obchodný register SR" : "Register právnických osôb"})</span></> : p.statutory?.length ? "Spôsob konania register neuvádza – overte vo výpise z obchodného registra." : "–"}
                    {p.procurators && p.procurators.length > 0 && <div>Prokúra: {p.procurators.map((x) => `${x.name}${x.since ? ` (od ${x.since})` : ""}`).join("; ")}{p.procuraActing ? ` – ${p.procuraActing}` : ""}</div>}
                    <div className="hint">Pri obchode si overte totožnosť osoby, ktorá rokuje a podpisuje, a jej oprávnenie konať za partnera (štatutár, prokurista alebo plná moc) – NSS SR 1Sfk/78/2023.</div>
                  </dd>
                </div>
                {p.owners && p.owners.length > 0 && (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <dt>Vlastníci (spoločníci) a návrh KUV</dt>
                    <dd>
                      <span className="print-only">{p.owners.map((o) => `${o.name}${typeof o.share === "number" ? ` ${o.share} %` : ""}${o.since ? ` (od ${o.since})` : ""}`).join("; ")}</span>
                      <span className="no-print"><OwnershipTree profile={p} /></span>
                    </dd>
                  </div>
                )}
                {p.activities && p.activities.length > 0 && (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <dt>Predmet podnikania ({p.activities.length})</dt>
                    <dd>
                      <ul className="print-only acts-print">{p.activities.map((a, i) => <li key={i}>{a}</li>)}</ul>
                      {p.activities.length === 1 ? (
                        <span className="no-print">{p.activities[0]}</span>
                      ) : (
                        <details className="acts no-print" open={p.activities.length <= 6}>
                          <summary>{p.activities.length <= 6 ? `${p.activities.length} predmety podnikania` : `${p.activities.slice(0, 3).join("; ")} …`}</summary>
                          <ul>{p.activities.map((a, i) => <li key={i}>{a}</li>)}</ul>
                        </details>
                      )}
                    </dd>
                  </div>
                )}
                {p.formerNames && p.formerNames.length > 0 && (
                  <div style={{ gridColumn: "1 / -1" }}><dt>Predchádzajúce názvy</dt><dd>{p.formerNames.join("; ")}</dd></div>
                )}
              </dl>
            </section>


            {report.asOf && (
              <section className="card retro">
                <h2>Stav k rozhodnému dátumu {new Date(report.asOf).toLocaleDateString("sk-SK")} – spätné preverenie</h2>
                <p className="hint" style={{ marginTop: 0 }}>
                  Spolupráca začala pred týmto preverením. Protokol je vyhotovený dnes ({new Date(report.scannedAt).toLocaleDateString("sk-SK")}); tu je uvedené, čo bolo z verejných registrov
                  zistiteľné k dátumu začiatku spolupráce, a výslovne aj to, čo k tomu dňu overiť nemožno. Verdikt a skóre vyššie vyjadrujú dnešný stav.
                </p>
                <dl className="facts">
                  {retroLines(report.asOf, p, checks).map((l, i) => (
                    <div key={i} className={`fact t-${l.tone}`}>
                      <span className="ficon" aria-hidden>{{ good: "✓", bad: "✕", warn: "!", neutral: "•", unknown: "?" }[l.tone]}</span>
                      <dt>{l.source}</dt>
                      <dd>{l.text}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {metrics.length > 0 && (
              <section className="card">
                <h2>Hospodárenie (Register účtovných závierok)</h2>
                <table className="fin-table" style={{ width: "100%", borderCollapse: "collapse", fontVariantNumeric: "tabular-nums" }}>
                  <thead>
                    <tr style={{ textAlign: "right", color: "var(--muted)", fontSize: 12 }}>
                      <th style={{ textAlign: "left" }}>Ukazovateľ</th>
                      {metrics.map((m) => <th key={m.period}>{m.period}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["Tržby / čistý obrat", "revenue"],
                      ["Výsledok hospodárenia", "profit"],
                      ["Vlastné imanie", "equity"],
                      ["Záväzky", "liabilities"],
                      ["Aktíva spolu", "totalAssets"],
                    ].map(([l, k]) => (
                      <tr key={k} style={{ borderTop: "1px solid var(--line)" }}>
                        <td style={{ padding: "6px 0" }}>{l}</td>
                        {metrics.map((m) => (
                          <td key={m.period} style={{ textAlign: "right", color: typeof m[k] === "number" && m[k] < 0 ? "var(--crit)" : undefined }}>{eur(m[k])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {grouped.map(([cat, items]) => (
              <section className="cat" key={cat}>
                <h3>{CATEGORIES[cat]} <span className="cat-count">{items.length}</span></h3>
                {items.map((c) => (
                  <article className={`check st-${c.status}${c.backup ? " bk" : ""}`} key={c.id}>
                    <div className="head">
                      <div className="name">
                        {c.name}
                        {c.verifyUrl && refs.byUrl.has(c.verifyUrl) && <sup className="pref">[{refs.byUrl.get(c.verifyUrl)}]</sup>}
                      </div>
                      <div className="src">{c.source} · {c.backup ? <><span className="no-print">automaticky</span><b className="bk-tag print-only">{c.backup.source === "firmapi" ? "záloha FirmAPI" : "záloha"} z {new Date(c.backup.at).toLocaleString("sk-SK", { dateStyle: "short", timeStyle: "short" })}</b></> : c.ai && c.status !== "manual" ? "AI vyhľadávanie" : c.automated ? "automaticky" : "manuálne"} · {new Date(c.checkedAt).toLocaleTimeString("sk-SK")}</div>
                    </div>
                    <span className={`pill s-${c.status}`}>{STATUS_LABEL[c.status]}</span>
                    {c.backup ? (
                      <>
                        <div className="sum no-print">{c.summary}{srcNotes.byId.has(c.id) && <sup className="pref note-ref">{srcNotes.byId.get(c.id)})</sup>}</div>
                        {/* tlač: bez dlhého dôvodu výpadku – zdroj a dátum zálohy sú v riadku nad tým */}
                        <div className="sum print-only">{shortBackup(c.summary)}{srcNotes.byId.has(c.id) && <sup className="pref note-ref">{srcNotes.byId.get(c.id)})</sup>}</div>
                      </>
                    ) : (
                      <div className="sum">{c.summary}{srcNotes.byId.has(c.id) && <sup className="pref note-ref">{srcNotes.byId.get(c.id)})</sup>}</div>
                    )}
                    <SearchLogView search={c.search} />
                    {c.id === "persons" && <PersonsTable persons={(c.data as any)?.persons} />}
                    {c.status === "manual" && (c.data as any)?.autoNote && <div className="src no-print">Automatický pokus: {String((c.data as any).autoNote)}</div>}
                    {Array.isArray((c.data as any)?.steps) && (c.data as any).steps.length > 0 && !c.ai && (
                      <details className="ai-trace">
                        <summary>Postup overenia v registri</summary>
                        <ol>{((c.data as any).steps as string[]).map((t, i) => <li key={i}>{t}</li>)}</ol>
                      </details>
                    )}
                    {c.findings.filter((f) => f.severity !== "info" || f.text).length > 0 && (
                      <ul>{c.findings.map((f, i) => <li key={i} className={`f-${f.severity}${/overenie zlyhalo – potrebné manuálne overenie|údaj zo zálohy k|údaj z platenej databázy/.test(f.text) ? " no-print" : ""}`}>{f.text}</li>)}</ul>
                    )}
                    {c.findings.filter((f) => f.ask).map((f, i) => (
                      <div key={`ask-${i}`} className="ask-box no-print">
                        <div><b>Otázka na partnera:</b> {f.ask}</div>
                        <input
                          className="manual-note"
                          value={replies[c.id] || ""}
                          onChange={(e) => setReplies((s) => ({ ...s, [c.id]: e.target.value }))}
                          placeholder="Dôvod uvedený partnerom, dátum a spôsob (e‑mail, telefón) – zapíše sa do protokolu"
                          maxLength={600}
                        />
                      </div>
                    ))}
                    {aiBadge(c)}
                    <div className="actions">
                      <VerifyLink check={c} ico={report.ico} name={report.profile?.name} />
                      {lawyer && (baseChecks.find((o) => o.id === c.id)?.status === "manual" || baseChecks.find((o) => o.id === c.id)?.status === "error") && manualButtons(c)}
                      {retryButton(c)}
                      {aiButton(c)}
                      {aiErr[c.id] && <span className="f-critical">{aiErr[c.id]}</span>}
                    </div>
                    {aiLiveBox(c)}
                  </article>
                ))}
              </section>
            ))}

            {extra.length > 0 && (
              <section className="card no-print">
                <details>
                  <summary style={{ cursor: "pointer", fontWeight: 600 }}>Ďalšie odporúčané overenia – neverejné registre ({extra.length})</summary>
                  <p className="hint">Tieto registre nemajú verejný prístup (spoplatnené alebo bez možnosti automatického overenia). Pri väčších obchodoch odporúčame overiť ich manuálne.</p>
                  <ul className="extra">
                    {extra.map((c) => (
                      <li key={c.id}>
                        <a href={c.verifyUrl} target="_blank" rel="noreferrer">{c.name} ↗</a>
                        <span className="src"> – {c.summary}</span> {aiButton(c)}
                        {aiErr[c.id] && <span className="f-critical"> {aiErr[c.id]}</span>}
                        {aiLiveBox(c)}
                      </li>
                    ))}
                  </ul>
                </details>
              </section>
            )}

            {news && ((news.data as any)?.articles?.length > 0 || (news.data as any)?.rejected?.length > 0 || (news.data as any)?.links) && (
              <section className="card news">
                <h2>Mediálne výstupy – relevantné, od najnovšieho</h2>
                {!((news.data as any)?.articles?.length) && <p className="src">Nenašli sa články, v ktorých by sa uvádzalo meno subjektu.</p>}
                <ul>
                  {((news.data as any)?.articles || []).slice(0, 20).map((a: any, i: number) => (
                    <li key={i}>
                      {a.about && a.about !== "firma" && <span className="pill s-info" style={{ marginRight: 6 }}>{a.about}</span>}
                      <a href={a.link} target="_blank" rel="noreferrer">{a.title || a.link}</a>
                      <span className="src"> · {[a.source || a.domain, a.date ? new Date(a.date).toLocaleDateString("sk-SK") : ""].filter(Boolean).join(" · ")}</span>
                      {a.negative?.length > 0 && <span className="neg">⚠ {a.negative.join(", ")}</span>}
                    </li>
                  ))}
                </ul>
                {((news.data as any)?.rejected || []).length > 0 && (
                  <details className="no-print" style={{ marginTop: 8 }}>
                    <summary className="src" style={{ cursor: "pointer" }}>Ďalšie nájdené výsledky, ktoré sa zrejme netýkajú subjektu ({(news.data as any).rejected.length})</summary>
                    <ul>
                      {((news.data as any).rejected as any[]).map((a, i) => (
                        <li key={i}>
                          <a href={a.link} target="_blank" rel="noreferrer">{a.title || a.link}</a>
                          <span className="src"> · {[a.source, a.date ? new Date(a.date).toLocaleDateString("sk-SK") : ""].filter(Boolean).join(" · ")} · vyradené: {a.reason}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="links no-print">
                  {Object.entries(((news.data as any)?.links || {}) as Record<string, string>).map(([k, u]) => (
                    <a key={k} className="chip" href={u} target="_blank" rel="noreferrer">
                      {{ google: "Google", googleNews: "Google Správy", googleNegative: "Google – negatívne výrazy" }[k] || k} ↗
                    </a>
                  ))}
                </div>
              </section>
            )}

            {/* Komunikácia a obchod až po výsledkoch z registrov – poverený zamestnanec ich vypĺňa, keď už vidí, s kým má do činenia */}
            {(() => {
              // tlač: prázdne časti (kontakt, obchod, poznámka) nahradí jedna veta – protokol ostane kratší
              const cs = (contactSnap || {}) as Record<string, any>;
              const contactEmpty = !cs.active && !cs.personName && !cs.phone && !cs.email && !cs.note;
              const dealEmpty = !deal.subject.trim() && !deal.iban.trim() && !deal.value.trim();
              const noteEmpty = !note.trim();
              return contactEmpty && dealEmpty && noteEmpty ? (
                <p className="print-only print-empty-line">Komunikácia s partnerom, údaje o obchode{!Object.values(deal.indicators || {}).some(Boolean) ? ", indikátory rizikovosti obchodu" : ""} ani poznámky povereného zamestnanca neboli zaznamenané.</p>
              ) : null;
            })()}
            <div className={printHideIf(contactEmptyNow())}><ContactCard ico={report.ico} profile={p} meEmail={me?.email} onChange={setContactSnap} /></div>

            <div className={printHideIf(!deal.subject.trim() && !deal.iban.trim() && !deal.value.trim())}><DealCard ico={report.ico} profile={p} deal={deal} onChange={setDeal} bank={bank} onBank={setBank} /></div>

            <section className={`card${printHideIf(!note.trim()) ? " print-hide" : ""}`}>
              <h2>{lawyer ? "Záver a poznámky povereného zamestnanca" : "Poznámky"}</h2>
              <textarea className="no-print" placeholder={lawyer ? "Doplňujúce zistenia, odporúčania pre klienta…" : "Vaše poznámky k partnerovi (vytlačia sa do protokolu)…"} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="print-only note-print">{note.trim() || "–"}</div>
            </section>

            {/* indikátory rizikovosti obchodu – úplne na záver, pred uložením protokolu */}
            <div className={printHideIf(!Object.values(deal.indicators || {}).some(Boolean))}><IndicatorsCard deal={deal} onChange={setDeal} /></div>

            <section className="card" id="ulozit-protokol">
              <div className="toolbar">
                <input
                  placeholder="Vypracoval (meno povereného zamestnanca) *"
                  aria-label="Vypracoval – meno povereného zamestnanca (povinné)"
                  value={author}
                  onChange={(e) => { setAuthor(e.target.value); safeSet("author", e.target.value); }}
                  className="no-print author-input"
                />
                <Help title="Vypracoval">Meno zamestnanca, ktorý preverenie urobil a posúdil. <b>Povinné</b> – protokol tak preukazuje, kto a kedy partnera preveril. Uložiť môžete aj protokol s rizikovými zisteniami; rozhodnutie o obchode je na vás.</Help>
                <button className="btn no-print" disabled={sealing} onClick={() => sealAndPrint()}>{sealing ? "Pečatím protokol…" : "Uložiť PDF protokol"}</button>
                <button className="btn ghost no-print" disabled={sealing} title="Zapečatí preverenie partnera a otvorí AML preverenie toho istého IČO – výsledok sa vytlačí ako jeden protokol" onClick={() => sealAndAml()}>Doplniť AML → spoločný protokol</button>
                {me?.orgRole !== "citatel" && (
                  <button className="btn ghost no-print" disabled={draftBusy} title="Uloží rozpracované preverenie so všetkými zadanými údajmi – dokončíte ho neskôr, aj na inom počítači alebo kolega" onClick={() => saveConcept()}>{draftBusy ? "Ukladám koncept…" : draftId ? "Uložiť zmeny v koncepte" : "Uložiť koncept"}</button>
                )}
                {draftMsg && <span className={`${draftMsg.startsWith("Koncept sa nepodarilo") ? "f-critical" : "src"} no-print draft-msg`}>{draftMsg}</span>}
                {seal && (
                  <span className="src no-print">
                    Pečať #{seal.seq} · {new Date(seal.sealedAt).toLocaleString("sk-SK", { dateStyle: "short", timeStyle: "medium" })} · {shortHash(seal.hash)} ·{" "}
                    kód {seal.code} · <a href={`/overit/${seal.scanId}/${seal.code}`} target="_blank" rel="noreferrer">overiť ↗</a>
                  </span>
                )}
                {sealErr && <span className="f-critical no-print">{sealErr}</span>}
                {me?.role === "admin" && <button className="btn ghost no-print" title="Strojovo čitateľné dáta preverenia (pre IT a ladenie)" onClick={() => {
                  const blob = new Blob([JSON.stringify({ ...report, profile, keyFacts: facts, checks, verdict, deal, bank, note, author }, null, 2)], { type: "application/json" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `${report.scanId}.json`;
                  a.click();
                }}>Stiahnuť dáta (JSON)</button>}
                <button className="btn ghost no-print" title="Obíde uložené výsledky a položí všetky dopyty do registrov nanovo" onClick={() => run(report.ico, true)}>Preveriť znova</button>
              </div>
              <p className="hint no-print save-hint">
                <b>*</b> Meno toho, kto preverenie vypracoval, sa uvedie v protokole. Protokol uložte <b>vždy – aj keď sú v ňom rizikové zistenia</b>:
                je to váš doklad, že ste partnera preverili ešte pred obchodom. O tom, či spoluprácu uzavriete, rozhodujete vy.
              </p>
              <div className="print-only sign">
                <div>Vypracoval (poverený zamestnanec): {author || me?.name || "………………………"}</div>
                <div>Dátum a podpis</div>
              </div>
              <div className="print-only seal-print">
                {seal ? (
                  <div className="seal-box">
                    <SealQr scanId={seal.scanId} code={seal.code} />
                    <div>
                    <b>Pečať protokolu #{seal.seq}:</b> odtlačok SHA-256 {shortHash(seal.hash)} zapísaný {new Date(seal.sealedAt).toLocaleString("sk-SK", { dateStyle: "long", timeStyle: "medium" })} ·
                    overovací kód <b>{seal.code}</b> · overenie: {DOMAIN}/overit/{seal.scanId}/{seal.code} · úplný odtlačok: <span className="mono">{seal.hash}</span>
                  </div>
                  </div>
                ) : (
                  <>Protokol bol vytlačený bez pečate (odtlačok sa nepodarilo zapísať). Čas preverenia je uvedený v hlavičke protokolu.</>
                )}
              </div>
            </section>

            {refs.list.length > 0 && (
              <section className="print-only refs">
                <h2>Odkazy na zdroje</h2>
                <ol>
                  {refs.list.map((r) => (
                    <li key={r.n}>{r.name}: <span className="url">{r.url}</span></li>
                  ))}
                </ol>
              </section>
            )}
            {srcNotes.list.length > 0 && (
              <div className="src-notes">
                <b>Poznámky k rozsahu zdrojov</b>
                {srcNotes.list.map((x) => <p key={x.n}><sup>{x.n})</sup> {x.text}</p>)}
              </div>
            )}
            <p className="disclaimer">
              Hodnotenie je automatizovaný súhrn záznamov dostupných vo verejných registroch k uvedenému času preverenia. Nie je
              záväzné, nie je odporúčaním ani stanoviskom prevádzkovateľa a nenahrádza právne posúdenie – o obchodnom vzťahu rozhoduje
              výlučne používateľ bez ohľadu na výsledok. Údaje v registroch môžu byť oneskorené{lawyer ? "; kontroly označené ako manuálne je potrebné overiť priamo v zdroji" : ""}.
              Zdroje: RPO (ŠÚ SR), RÚZ (MF SR), OpenData Finančnej správy SR, Sociálna poisťovňa, REPLIK a RPVS (MS SR), Google News.
              Námietky k údajom: obozretne.sk/oprava-udajov.
            </p>
            {lawyer && showManual && openManual > 0 && (
              <div className="modal-bg no-print" role="dialog" aria-modal="true" aria-labelledby="mtitle" onClick={(e) => e.target === e.currentTarget && setShowManual(false)}>
                <div className="modal">
                  <h2 id="mtitle">Overte manuálne – {openManual} z {totalChecks} {openManual === 1 ? "zdroja sa nepodarilo" : "zdrojov sa nepodarilo"} overiť automaticky</h2>
                  <p className="hint">Tieto registre sa nedajú overiť automaticky. Otvorte odkaz, skontrolujte subjekt a označte výsledok – verdikt sa hneď prepočíta a zapíše do protokolu.</p>
                  <ul className="mlist">
                    {pendingManual.map((c) => (
                      <li key={c.id} className={answers[c.id] ? "done" : ""}>
                        <div>
                          <b>{c.name}</b>
                          <div className="src">{(c.ai ? c : report.checks.find((o) => o.id === c.id) || c).summary}</div>
                        </div>
                        <div className="actions">
                          {c.verifyUrl && <a href={c.verifyUrl} target="_blank" rel="noreferrer">Otvoriť ↗</a>}
                          {manualButtons(c)}
                          {aiButton(c)}
                        </div>
                        {aiLiveBox(c)}
                        {aiBadge(c)}
                      </li>
                    ))}
                  </ul>
                  <div className="toolbar">
                    <button className="btn" onClick={() => setShowManual(false)}>{openManual ? "Dokončím neskôr" : "Hotovo"}</button>
                    {report.ai?.available && (
                      <button
                        className="btn ghost"
                        disabled={Object.values(aiBusy).some(Boolean)}
                        onClick={() => profile && pendingManual.filter((c) => aiCapable(c.id) && !answers[c.id]).forEach((c) => runAi(report.checks.find((o) => o.id === c.id)!, report, profile))}
                      >
                        Overiť všetko dostupné cez AI
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
