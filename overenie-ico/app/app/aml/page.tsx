"use client";

import Help from "../../components/Help";
import { FO_CONFIRM, FO_PURPOSES, foPurposeLabel } from "@/lib/aml/purpose";
import { useEffect, useMemo, useRef, useState } from "react";
import Header, { useMe } from "../../components/Header";
import { selectedOrg, withOrg } from "../../components/org";
import { useWarm, WarmBadge } from "../../components/useWarm";
import DocUpload, { FileList, useFilesEnabled } from "../../components/DocUpload";
import IntakePanel from "../../components/IntakePanel";
import { INTAKE_ENABLED } from "@/lib/aml/intake-flag";
import RetentionPanel from "../../components/RetentionPanel";
import UsageBar from "../../components/UsageBar";
import AmlRecordList from "../../components/AmlRecordList";
import OneOffPanel from "../../components/OneOffPanel";
import DraftsPanel, { deleteDraftRemote, loadDraftRemote, saveDraftRemote } from "../../components/DraftsPanel";
import { DOC_STATUS_LABEL, missingDocs, requiredDocs, type DocStatus } from "@/lib/aml/docs";
import { ACTING_LABEL, BUSINESS_LABEL, COUNTRY_LABEL, FATF_AS_OF, FATF_BLACK, FATF_GREY, FUNDS_LABEL, HIGH_RISK_AS_OF, HIGH_RISK_COUNTRIES, ID_METHOD_LABEL, evaluateRisk, highRiskCountry, type ActingRole, type AmlAnswers, type BusinessType, type CountryRisk, type FundsType, type IdMethod, type ScreeningSummary } from "@/lib/aml/risk";
import { parseBirthNumber } from "@/lib/aml/rc";

type Article = { title: string; link: string; source?: string; date?: string; snippet?: string; categories: string[]; about: string };
type Match = { subject: string; roles: string[]; strength: "strong" | "possible"; score?: number; type: string; list: string; name: string; dob?: string[]; citizenship?: string[]; positions?: string[]; pepType?: string; listedOn?: string };
type Check = { status: string; summary: string; data?: { matches?: Match[] } };
type Screening = {
  id: string;
  at: string;
  input: { type: "PO" | "FO"; name?: string; dob?: string; nationality?: string; address?: string; idDocument?: string; purpose?: string };
  profile?: { ico: string; name?: string; address?: string; legalForm?: string; established?: string; statutory?: { name: string; role: string; entity?: boolean }[]; owners?: { name: string; role: string; entity?: boolean; country?: string }[] };
  kuv: string[];
  subjects: { name: string; kind: "P" | "E"; roles: string[] }[];
  sanctions: Check;
  pep: Check;
  ownership?: { direct: { name: string; share?: number; entity?: boolean; country?: string }[]; indirect: { via: string; name: string; share?: number; effective?: number; entity?: boolean }[]; kuvProposal: { name: string; share?: number; basis: string }[]; unresolved: string[] };
  media?: { articles: Article[]; counts: Record<string, number>; queried: string[]; failed: number; queries: number };
};
/** zapečatený protokol preverenia partnera z archívu firmy (na spoločný protokol) */
type Sealed = { scanId: string; seq: number; sealedAt: string; ico: string; company?: string; verdict: string; score: number; stored: boolean };
const VERDICT_SHORT: Record<string, string> = { recommended: "Bez rizikových zistení", caution: "S výhradou", not_recommended: "Rizikové zistenia" };
const sealedKey = (x: { scanId: string; seq: number }) => `${x.scanId}#${x.seq}`;
type Sug = { ico: string; name: string; town?: string; address?: string; terminated?: string };

const LEVEL_CLASS: Record<string, string> = { forbidden: "s-critical", pending: "s-manual", high: "s-critical", medium: "s-warning", low: "s-ok" };
const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");

const EMPTY: AmlAnswers = { purpose: "", businessType: "standard", value: undefined, cash: false, country: "sk", faceToFace: true, pepDeclared: "no", sourceOfFunds: "", kuvVerified: false, kuvNote: "", relation: "business", idMethod: "physical", ownBehalf: "yes", acting: { role: "statutory" } };

/** Rozpracované AML overenie v tejto karte (sessionStorage) – po návrate z preverenia partnera sa obnoví namiesto nového preverenia. */
const AML_DRAFT_KEY = "obozretne:amlDraft";
/** Rozpracované preverenie partnera (zapisuje /app) – na odkaz „Späť na preverenie partnera“. */
const SCAN_DRAFT_KEY = "obozretne:scanDraft";
const DRAFT_MAX_AGE = 12 * 3600e3;
function readDraft<T extends { savedAt: number }>(key: string): T | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) || "null") as T | null;
    return d && Date.now() - d.savedAt < DRAFT_MAX_AGE ? d : null;
  } catch {
    return null;
  }
}
type AmlDraft = { savedAt: number; ico: string; sc: Screening; res: Record<string, "cleared" | "confirmed">; ans: AmlAnswers; author: string; proxyIn: { on: boolean; name: string; dob: string; role: ActingRole }; type?: "PO" | "FO"; fo?: { name: string; dob: string; nationality: string; address: string; idDocument: string; purpose?: string; confirmFo?: boolean }; partnerKey?: string; draftId?: string | null };

export default function AmlPage() {
  const me = useMe();
  const [type, setType] = useState<"PO" | "FO">("PO");
  const [ico, setIco] = useState("");
  const [cz, setCz] = useState(false);
  const [fo, setFo] = useState<{ name: string; dob: string; nationality: string; address: string; idDocument: string; purpose?: string; confirmFo?: boolean; birthNumber?: string; noBirthNumber?: boolean }>({ name: "", dob: "", nationality: "slovenská", address: "", idDocument: "", purpose: "", confirmFo: false, birthNumber: "", noBirthNumber: false });
  const rcState = (v?: string) => (v?.trim() ? parseBirthNumber(v) : null);
  // splnomocnenec / zástupca známy pred preverením – preverí sa v sankciách a PEP spolu s ostatnými osobami
  const [proxyIn, setProxyIn] = useState({ on: false, name: "", dob: "", role: "proxy" as ActingRole });
  const typeState = type;
  const foState = fo;
  const proxyState = proxyIn;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sc, setSc] = useState<Screening | null>(null);
  const [res, setRes] = useState<Record<string, "cleared" | "confirmed">>({});
  const [ans, setAns] = useState<AmlAnswers>(EMPTY);
  const [author, setAuthor] = useState("");
  const [saving, setSaving] = useState(false);
  // návrhy firiem (rovnaké ako pri preverení partnera)
  const [sugs, setSugs] = useState<Sug[]>([]);
  const [sugOpen, setSugOpen] = useState(false);
  const skip = useRef("");
  // spoločný protokol: zapečatené preverenia partnera k tomu istému IČO a zvolené na pripojenie („scanId#seq“ alebo "")
  const [sealed, setSealed] = useState<Sealed[]>([]);
  const [partnerKey, setPartnerKey] = useState("");
  const wanted = useRef("");
  // aktualizácia existujúceho záznamu (priebežné monitorovanie): predchádzajúci záznam a jeho odpovede
  const [prev, setPrev] = useState<any>(null);
  const prevRef = useRef<any>(null);
  // dotazník klienta vopred: predvyplnenie preverenia a odpovedí
  const intakeRef = useRef<{ token: string; answers: Partial<AmlAnswers>; label: string } | null>(null);
  const [intakeInfo, setIntakeInfo] = useState<{ token: string; label: string } | null>(null);
  const filesOn = useFilesEnabled();
  const [backTo, setBackTo] = useState<{ ico: string; name?: string } | null>(null);
  const [amlRestored, setAmlRestored] = useState(false);
  const [amlDraftId, setAmlDraftId] = useState<string | null>(null);
  const keepAnsRef = useRef<AmlAnswers | null>(null);
  const [draftMsg, setDraftMsg] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);
  // priebežné uloženie rozpracovaného AML overenia (len pri príchode z preverenia partnera – nie pri aktualizácii či dotazníku)
  useEffect(() => {
    if (!sc || prev || intakeInfo) return;
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(AML_DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), ico: sc.profile?.ico || "", sc, res, ans, author, proxyIn, type, fo, partnerKey, draftId: amlDraftId } satisfies AmlDraft));
      } catch {
        /* */
      }
    }, 300);
    return () => clearTimeout(t);
  }, [sc, res, ans, author, proxyIn, prev, intakeInfo, type, fo, partnerKey, amlDraftId]);

  useEffect(() => {
    if (me) setAuthor((a) => a || me.name || "");
  }, [me]);
  // príchod z preverenia partnera: /app/aml?ico=…&scan=…&seq=… → AML overenie toho istého IČO a pripojenie protokolu
  useEffect(() => {
    if (!me || (me.role === "admin" && !selectedOrg())) return;
    const q = new URLSearchParams(location.search);
    const did = q.get("draft");
    if (did) {
      loadDraftRemote<AmlDraft>(did)
        .then(({ data }) => {
          setAmlDraftId(did);
          setType(data.type || "PO");
          if (data.fo) setFo(data.fo);
          setIco(data.ico || "");
          setProxyIn(data.proxyIn);
          if (data.author) setAuthor(data.author);
          if (data.partnerKey) wanted.current = data.partnerKey;
          skip.current = data.ico || "";
          // výsledok preverenia v zoznamoch platí 24 h (na serveri) – starší koncept sa v sankciách a PEP preverí znova, odpovede ostanú
          if (Date.now() - data.savedAt < 20 * 3600e3) {
            setSc(data.sc);
            setRes(data.res || {});
            setAns({ ...EMPTY, ...data.ans });
            setDraftMsg("Pokračujete v uloženom koncepte – odpovede ostali zachované.");
          } else {
            keepAnsRef.current = { ...EMPTY, ...data.ans };
            setDraftMsg("Pokračujete v uloženom koncepte. Sankčné zoznamy a PEP sa preverili znova (koncept je starší ako 24 h) – odpovede ostali, možné zhody posúďte nanovo.");
            screen(data.ico || "", { type: data.type || "PO", fo: data.fo, proxy: data.proxyIn });
          }
          history.replaceState(null, "", "/app/aml");
        })
        .catch((e) => setErr(`Koncept sa nepodarilo otvoriť: ${(e as Error).message}`));
      return;
    }
    const itk = INTAKE_ENABLED ? q.get("intake") : null;
    if (itk) {
      fetch(withOrg(`/api/aml/intake/${encodeURIComponent(itk)}`))
        .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`); return j; })
        .then((it) => {
          if (!it.prefill) throw new Error("dotazník ešte nie je vyplnený");
          const a = it.submitted.answer;
          const lbl = `${a.clientType === "PO" ? a.company || `IČO ${a.ico}` : a.name} · vyplnené ${d(it.submitted.at)} (${a.signerName})`;
          intakeRef.current = { token: it.token, answers: it.prefill.answers, label: lbl };
          setIntakeInfo({ token: it.token, label: lbl });
          const inp = it.prefill.input;
          const act = it.prefill.answers.acting;
          const px = act && (act.role === "proxy" || act.role === "legal_rep") && act.name ? { on: true, name: act.name, dob: act.dob || "", role: act.role as ActingRole } : { on: false, name: "", dob: "", role: "proxy" as ActingRole };
          setProxyIn(px);
          if (inp.type === "PO") {
            setType("PO");
            setIco(inp.ico);
            screen(inp.ico, { type: "PO", proxy: px });
          } else {
            // klient vyplnil dotazník sám – nový obchodný vzťah
            const f2 = { name: inp.name, dob: inp.dob, nationality: inp.nationality || "", address: inp.address || "", idDocument: inp.idDocument || "", purpose: "new", confirmFo: true };
            setType("FO");
            setFo(f2);
            screen("", { type: "FO", fo: f2, proxy: px });
          }
        })
        .catch((e) => setErr(`Dotazník klienta sa nepodarilo načítať: ${(e as Error).message}`));
      return;
    }
    const upd = q.get("update");
    if (upd) {
      fetch(withOrg(`/api/aml/records/${encodeURIComponent(upd)}`))
        .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`); return j; })
        .then((rec) => {
          prevRef.current = rec;
          setPrev(rec);
          const inp = rec.screening.input;
          const act = rec.answers?.acting;
          const px = act && (act.role === "proxy" || act.role === "legal_rep") && act.name ? { on: true, name: act.name, dob: act.dob || "", role: act.role as ActingRole } : { on: false, name: "", dob: "", role: "proxy" as ActingRole };
          setProxyIn(px);
          if (inp.type === "PO") {
            setType("PO");
            setIco(rec.screening.profile?.ico || inp.ico || "");
            screen(rec.screening.profile?.ico || inp.ico || "", { type: "PO", proxy: px });
          } else {
            // aktualizácia existujúceho záznamu – existujúci klient
            const f2 = { name: inp.name || "", dob: inp.dob || "", nationality: inp.nationality || "", address: inp.address || "", idDocument: inp.idDocument || "", purpose: inp.purpose || "existing", confirmFo: true };
            setType("FO");
            setFo(f2);
            screen("", { type: "FO", fo: f2, proxy: px });
          }
        })
        .catch((e) => setErr(`Predchádzajúci záznam sa nepodarilo načítať: ${(e as Error).message}`));
      return;
    }
    const i = (q.get("ico") || "").replace(/\D/g, "");
    if (!i) {
      // návrat z Programu vlastnej činnosti alebo inej sekcie: rozpracované AML overenie z tejto karty
      const ad = readDraft<AmlDraft>(AML_DRAFT_KEY);
      if (ad?.sc) restoreLocal(ad);
      return;
    }
    if (q.get("scan") && q.get("seq")) wanted.current = `${q.get("scan")}#${q.get("seq")}`;
    const sd = readDraft<{ savedAt: number; report: { ico: string; profile?: { name?: string } } }>(SCAN_DRAFT_KEY);
    if (sd?.report?.ico === i) setBackTo({ ico: i, name: sd.report.profile?.name });
    setType("PO");
    setIco(i);
    // návrat z preverenia partnera: rozpracované AML overenie toho istého IČO sa obnoví (odpovede ostanú)
    const ad = readDraft<AmlDraft>(AML_DRAFT_KEY);
    if (ad?.ico === i && ad.sc) {
      restoreLocal(ad);
      return;
    }
    screen(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);
  useEffect(() => {
    const i = sc?.profile?.ico;
    setSealed([]);
    setPartnerKey("");
    if (!i) return;
    fetch(withOrg("/api/protocol/archive?limit=500"))
      .then((r) => r.json())
      .then((list: Sealed[]) => {
        if (!Array.isArray(list)) return;
        const mine = list.filter((x) => x.ico === i && x.stored);
        setSealed(mine);
        const want = mine.find((x) => sealedKey(x) === wanted.current);
        // inak najnovší protokol za posledných 30 dní
        const recent = mine.find((x) => Date.now() - +new Date(x.sealedAt) < 30 * 864e5);
        setPartnerKey(want ? sealedKey(want) : recent ? sealedKey(recent) : "");
        wanted.current = "";
      })
      .catch(() => {});
  }, [sc]);
  useEffect(() => {
    const q = ico.trim();
    if (type !== "PO" || !q || q === skip.current || (/^\d+$/.test(q) ? q.length < 6 : q.length < 2)) return setSugs([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((j) => { setSugs(j.items || []); setSugOpen(true); })
        .catch(() => {});
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [ico, type]);

  const warmer = useWarm("/api/aml/screen?warm=1", Boolean(me) && !(me?.role === "admin" && !selectedOrg()));

  async function screen(icoValue = ico, over?: { type?: "PO" | "FO"; fo?: typeof fo; proxy?: typeof proxyIn }) {
    const type = over?.type ?? typeState;
    const fo = over?.fo ?? foState;
    const proxyIn = over?.proxy ?? proxyState;
    skip.current = icoValue.trim();
    setSugOpen(false);
    setErr("");
    setBusy(true);
    setSc(null);
    setRes({});
    setAns(EMPTY);
    try {
      await warmer.ready();
      const acting = proxyIn.on && proxyIn.name.trim() ? { name: proxyIn.name.trim(), dob: proxyIn.dob || undefined, role: proxyIn.role } : undefined;
      const body = type === "PO" ? { type, ico: icoValue.replace(/\s/g, ""), country: cz ? "CZ" : undefined, acting } : { type, ...fo, acting };
      const r = await fetch(withOrg("/api/aml/screen"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setSc(j);
      const st0 = (j.profile?.statutory || []).find((x: any) => !x.entity);
      // aktualizácia: odpovede z predchádzajúceho záznamu (zamestnanec ich potvrdí alebo opraví); súhlas a odmietnutie sa nepreberajú
      if (keepAnsRef.current) {
        setAns(keepAnsRef.current);
        keepAnsRef.current = null;
        return;
      }
      const pr = prevRef.current;
      if (pr?.answers) {
        const { approval: _a, refusal: _r, ...keep } = pr.answers;
        void _a; void _r;
        setAns({ ...EMPTY, ...keep });
        setAuthor((x) => x || pr.author || "");
        return;
      }
      const ik = intakeRef.current;
      if (ik) {
        setAns({ ...EMPTY, ...ik.answers, kuvVerified: false, country: type === "FO" && fo.nationality && !/sloven/i.test(fo.nationality) ? "eu" : "sk", acting: { ...(EMPTY.acting as NonNullable<AmlAnswers["acting"]>), ...ik.answers.acting } as AmlAnswers["acting"] });
        return;
      }
      setAns((a) => ({
        ...a,
        kuvVerified: false,
        country: type === "FO" && fo.nationality && !/sloven/i.test(fo.nationality) ? "eu" : "sk",
        acting: acting
          ? { role: acting.role, name: acting.name, dob: acting.dob }
          : type === "PO"
            ? { role: "statutory", name: st0?.name || "", authority: st0 ? "výpis z obchodného registra (oprávnenie konať za spoločnosť)" : "" }
            : { role: "client", name: fo.name, dob: fo.dob, idDocument: fo.idDocument, birthNumber: rcState(fo.birthNumber)?.normalized, noBirthNumber: fo.noBirthNumber || undefined },
      }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sanctionMatches = (sc?.sanctions.data?.matches || []).map((m, i) => ({ ...m, key: `sanctions:${i}` }));
  const pepMatches = (sc?.pep.data?.matches || []).map((m, i) => ({ ...m, key: `pep:${i}` }));

  // spoločníci z vysokorizikových krajín (rovnako ako highRiskOwnersOf na serveri)
  const highRiskOwners = useMemo(() => {
    if (!sc) return [] as string[];
    const cs = [...((sc.ownership?.direct || sc.profile?.owners || []) as any[]).map((o) => o.country), ...((sc.ownership?.indirect || []) as any[]).map((o) => o.country)];
    return [...new Set(cs.map((c) => highRiskCountry(c)).filter(Boolean) as string[])];
  }, [sc]);
  // rovnaký výpočet ako na serveri (lib/aml/record.ts summarize) – náhľad pred uložením
  const summary: ScreeningSummary | null = useMemo(() => {
    if (!sc) return null;
    const sm = sanctionMatches.filter((m) => m.type === "SANCTION" || m.type === "CRIMINAL");
    const possible = sm.filter((m) => m.strength !== "strong");
    const est = sc.profile?.established ? +new Date(sc.profile.established) : NaN;
    return {
      sanctionStrong: sm.filter((m) => m.strength === "strong").length,
      sanctionPossible: possible.length,
      sanctionCleared: possible.filter((m) => res[m.key] === "cleared").length,
      sanctionConfirmed: possible.filter((m) => res[m.key] === "confirmed").length,
      pepMatches: pepMatches.length,
      pepConfirmed: pepMatches.filter((m) => res[m.key] === "confirmed").length,
      incomplete: sc.sanctions.status === "error" || sc.sanctions.status === "info" || /Nenačítané|neprebehla/.test(sc.sanctions.summary),
      complexOwnership: (sc.profile?.owners || []).some((o) => o.entity || (o.country && !/slovensk|^sk$|703/i.test(String(o.country)))),
      youngCompany: Number.isFinite(est) && Date.now() - est < 365 * 864e5,
      mediaHits: sc.media?.articles.length || 0,
      mediaCleared: (sc.media?.articles || []).filter((_, i) => res[`media:${i}`] === "cleared").length,
      mediaConfirmed: (sc.media?.articles || []).filter((_, i) => res[`media:${i}`] === "confirmed").length,
      highRiskOwners,
      clientType: sc.input.type,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sc, res]);
  const risk = summary ? evaluateRisk(ans, summary) : null;
  const reqDocs = sc && summary ? requiredDocs({ clientType: sc.input.type, answers: ans, summary, resolutions: res }) : [];
  const docsMissing = missingDocs(reqDocs, ans.docs);
  const setDoc = (key: string, patch: { status?: DocStatus; note?: string; files?: any[] }) =>
    setAns((a) => ({ ...a, docs: { ...(a.docs || {}), [key]: { ...({ status: "missing" } as const), ...(a.docs || {})[key], ...patch } as NonNullable<AmlAnswers["docs"]>[string] } }));
  // aktualizácia: čo sa zmenilo oproti predchádzajúcemu záznamu
  const changes = useMemo(() => {
    if (!prev || !sc) return [] as { label: string; before: string; after: string }[];
    const ps = prev.screening;
    const join = (xs: string[]) => xs.filter(Boolean).sort().join("; ") || "–";
    const items: [string, string, string][] = [
      ["Názov", ps.profile?.name || ps.input.name || "", sc.profile?.name || sc.input.name || ""],
      ["Sídlo / adresa", ps.profile?.address || ps.input.address || "", sc.profile?.address || sc.input.address || ""],
      ["Štatutári", join((ps.profile?.statutory || []).map((x: any) => x.name)), join((sc.profile?.statutory || []).map((x) => x.name))],
      ["Spoločníci", join((ps.ownership?.direct || ps.profile?.owners || []).map((x: any) => `${x.name}${typeof x.share === "number" ? ` ${x.share} %` : ""}`)), join(((sc.ownership?.direct || sc.profile?.owners || []) as any[]).map((x) => `${x.name}${typeof x.share === "number" ? ` ${x.share} %` : ""}`))],
      ["KUV podľa RPVS", join(ps.kuv || []), join(sc.kuv || [])],
      ["Zhody so sankčnými zoznamami", String((ps.sanctions?.data?.matches || []).length), String((sc.sanctions.data?.matches || []).length)],
      ["Zhody so zoznamom PEP", String((ps.pep?.data?.matches || []).length), String((sc.pep.data?.matches || []).length)],
      ["Negatívne správy v médiách", String(ps.media?.articles?.length ?? "–"), String(sc.media?.articles.length ?? "–")],
    ];
    return items.map(([label, before, after]) => ({ label, before: before || "–", after: after || "–" }));
  }, [prev, sc]);
  const highRisk = Boolean(risk?.factors.some((f) => f.level === "high"));
  const setActing = (patch: Partial<NonNullable<AmlAnswers["acting"]>>) => setAns((a) => ({ ...a, acting: { ...(a.acting || { role: "statutory" }), ...patch } as AmlAnswers["acting"] }));

  async function save() {
    if (!sc) return;
    setSaving(true);
    setErr("");
    try {
      const r = await fetch(withOrg("/api/aml/records"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ screenId: sc.id, answers: ans, resolutions: res, author, partner: partnerKey ? { scanId: partnerKey.split("#")[0], seq: Number(partnerKey.split("#")[1]) } : null, previousId: prev?.id || null, intakeToken: intakeRef.current?.token || null }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      try {
        sessionStorage.removeItem(AML_DRAFT_KEY);
      } catch {
        /* */
      }
      if (amlDraftId) await deleteDraftRemote(amlDraftId); // záznam je uložený → koncept netreba
      location.href = `/app/aml/zaznam/${j.id}`;
    } catch (e) {
      setErr((e as Error).message);
      setSaving(false);
    }
  }

  function restoreLocal(ad: AmlDraft) {
    skip.current = ad.ico || "";
    if (ad.type) setType(ad.type);
    if (ad.fo) setFo(ad.fo);
    setIco(ad.ico || "");
    setProxyIn(ad.proxyIn);
    if (ad.partnerKey) wanted.current = ad.partnerKey;
    setSc(ad.sc);
    setRes(ad.res || {});
    setAns({ ...EMPTY, ...ad.ans });
    if (ad.author) setAuthor(ad.author);
    setAmlDraftId(ad.draftId || null);
    setAmlRestored(true);
  }

  /** „Zavrieť“ – zahodí rozpracované AML overenie v tejto karte (uložený koncept na serveri ostáva). */
  function closeLocal() {
    try {
      sessionStorage.removeItem(AML_DRAFT_KEY);
    } catch {
      /* */
    }
    setSc(null);
    setRes({});
    setAns(EMPTY);
    setIco("");
    setAmlDraftId(null);
    setAmlRestored(false);
    setDraftMsg("");
    history.replaceState(null, "", "/app/aml");
  }

  /** „Uložiť koncept“ – rozpracované AML overenie na server (pokračovať neskôr, na inom počítači alebo kolegom). */
  async function saveConcept() {
    if (!sc) return;
    setDraftBusy(true);
    setDraftMsg("");
    try {
      const data: AmlDraft = { savedAt: Date.now(), ico: sc.profile?.ico || "", sc, res, ans, author, proxyIn, type, fo, partnerKey };
      const h = await saveDraftRemote({ id: amlDraftId, kind: "aml", ico: sc.profile?.ico, name: sc.profile?.name || sc.input.name || fo.name, data });
      setAmlDraftId(h.id);
      setDraftMsg(`Koncept uložený ${new Date(h.updatedAt).toLocaleTimeString("sk-SK", { hour: "2-digit", minute: "2-digit" })} – nájdete ho na úvode AML overenia v časti „Rozpracované koncepty“.`);
    } catch (e) {
      setDraftMsg(`Koncept sa nepodarilo uložiť: ${(e as Error).message}`);
    } finally {
      setDraftBusy(false);
    }
  }

  const set = <K extends keyof AmlAnswers>(k: K, v: AmlAnswers[K]) => setAns((a) => ({ ...a, [k]: v }));
  const toggleRes = (key: string, v: "cleared" | "confirmed") =>
    setRes((s) => {
      const n = { ...s };
      if (n[key] === v) delete n[key];
      else n[key] = v;
      return n;
    });
  const resolveButtons = (key: string, kind: "sanction" | "pep" | "media" = "sanction") => (
    <span className="aml-res">
      <button type="button" className={`mbtn ${res[key] === "cleared" ? "on-clean" : ""}`} onClick={() => toggleRes(key, "cleared")}>
        {kind === "media" ? "Netýka sa klienta" : kind === "pep" ? "Iná osoba" : "Menovec – iná osoba"}
      </button>
      <button type="button" className={`mbtn ${res[key] === "confirmed" ? "on-found" : ""}`} onClick={() => toggleRes(key, "confirmed")}>
        {kind === "media" ? "Týka sa klienta" : "Potvrdené – tá istá osoba"}
      </button>
    </span>
  );
  const pct = (m: Match) => (typeof m.score === "number" ? ` · zhoda mena ${Math.round(m.score * 100)} %` : "");

  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml">
        <section className="hero" style={{ paddingBottom: 0 }}>
          {backTo && (
            <a className="back-link" href={`/app?ico=${backTo.ico}&resume=1`}>
              ← Späť na preverenie partnera{backTo.name ? ` ${backTo.name}` : ""} (zadané údaje ostanú)
            </a>
          )}
          <h1>AML overenie klienta</h1>
          <p className="hint no-print" style={{ marginTop: 4 }}><a href="/navod-aml-overenie.pdf" target="_blank" rel="noreferrer">Návod krok za krokom (PDF)</a> – čo vyplniť, čo je povinné a čo robiť pri zhode.</p>
          {me && <UsageBar kind="aml" isAdmin={me.role === "admin"} />}
          <p>
            Starostlivosť vo vzťahu ku klientovi podľa zákona č. 297/2008 Z. z. (§ 10 – § 12): identifikácia, koneční užívatelia výhod,
            sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby, účel obchodu a hodnotenie rizika. Výsledkom je záznam
            s odtlačkom SHA-256 na uchovanie 5 rokov (§ 19).
          </p>
          <p style={{ marginTop: 6 }}>
            <a href="/app/aml/dotaznik">Dotazník pre klienta na tlač →</a>{" · "}
            {me?.addons?.program ? (
              <a href="/app/aml/program">Program vlastnej činnosti, školenia a interné hlásenia →</a>
            ) : (
              <span className="addon-lock">
                Program vlastnej činnosti, školenia a interné hlásenia – <b>doplnok za poplatok</b>.{" "}
                <a href="/objednat?balik=aml">Mám záujem →</a>
              </span>
            )}
          </p>
        </section>
        {me?.role === "admin" && !selectedOrg() && <div className="err">Ako správca platformy najprv v hornej lište zvoľte firmu, v mene ktorej preverujete.</div>}

        {me?.oneOff && !sc && !busy && <OneOffPanel compact part="aml" />}
        {me && !(me.role === "admin" && !selectedOrg()) && !intakeInfo && !prev && !sc && !busy && (
          <DraftsPanel kind="aml" canEdit={me.orgRole !== "citatel"} hrefFor={(h) => `/app/aml?draft=${h.id}`} />
        )}

        {me && !(me.role === "admin" && !selectedOrg()) && !intakeInfo && !prev && INTAKE_ENABLED && <IntakePanel canCreate={me.orgRole !== "citatel"} />}

        {me && !(me.role === "admin" && !selectedOrg()) && !intakeInfo && !prev && <RetentionPanel canEdit={me.orgRole !== "citatel"} />}

        {amlRestored && sc && (
          <div className="okmsg">
            Pokračujete v rozpracovanom AML overení{sc.profile?.name ? <> <b>{sc.profile.name}</b></> : null} – odpovede, ktoré ste zadali, ostali zachované.{" "}
            <button type="button" className="linkbtn" onClick={closeLocal}>Zavrieť a začať nové</button>
          </div>
        )}
        {intakeInfo && <div className="okmsg">Predvyplnené z dotazníka klienta: <b>{intakeInfo.label}</b>. Údaje skontrolujte – dotazník sa po uložení pripojí k záznamu.</div>}

        <div className="card">
          <h2>1. Klient</h2>
          <div className="aml-type">
            <label className="check-row"><input type="radio" checked={type === "PO"} onChange={() => { setType("PO"); setSc(null); }} /><span>Právnická osoba / podnikateľ (IČO)</span></label>
            <label className="check-row"><input type="radio" checked={type === "FO"} onChange={() => { setType("FO"); setSc(null); }} /><span>Fyzická osoba</span></label>
          </div>
          {type === "PO" ? (
            <form className="search" onSubmit={(e) => { e.preventDefault(); screen(); }}>
              <div className="search-box">
                <input placeholder="IČO alebo názov firmy" value={ico} onChange={(e) => { skip.current = ""; setIco(e.target.value); }} onBlur={() => setTimeout(() => setSugOpen(false), 150)} autoComplete="off" aria-label="IČO alebo názov firmy" />
                {sugOpen && sugs.length > 0 && (
                  <ul className="suggest" role="listbox">
                    {sugs.map((s) => (
                      <li key={s.ico}>
                        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { skip.current = s.ico; setIco(s.ico); setSugOpen(false); screen(s.ico); }}>
                          <span className={`sg-dot${s.terminated ? " off" : ""}`} />
                          <span className="sg-main"><span className="sg-name">{s.name}</span><span className="sg-meta">IČO {s.ico}</span></span>
                          <span className="sg-town">{s.town || ""}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <button className="btn" disabled={busy}>{busy ? "Preverujem…" : "Preveriť"}</button>
              <label className="check-row cz-row" title="Obchodný register ČR cez ARES (MF ČR). Ak slovenský register IČO nepozná, ARES sa skúsi aj bez zaškrtnutia.">
                <input type="checkbox" checked={cz} onChange={(e) => setCz(e.target.checked)} /><span>česká firma (ARES)</span>
              </label>
            </form>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); screen(); }}>
              <div className="aml-grid">
                <div className="aml-sub">Totožnosť</div>
                <div className="field"><label>Meno a priezvisko *<Help title="Meno a priezvisko">Celé meno klienta presne podľa dokladu totožnosti. <b>Povinné.</b></Help></label><input required value={fo.name} onChange={(e) => setFo({ ...fo, name: e.target.value })} placeholder="Ján Novák" /></div>
                <div className="field"><label>Rodné číslo<Help title="Rodné číslo">Zákon (§ 7 ods. 1 písm. a) žiada pri fyzickej osobe rodné číslo. Ak ho klient nemá pridelené (cudzinec), zaškrtnite „nepridelené“ – stačí dátum narodenia. Z rodného čísla sa dátum narodenia doplní sám.</Help></label>
                  <input value={fo.birthNumber || ""} disabled={fo.noBirthNumber} onChange={(e) => { const v = e.target.value; const r = rcState(v); setFo({ ...fo, birthNumber: v, ...(r?.valid && r.dob ? { dob: r.dob } : {}) }); }} placeholder="855215/1234" inputMode="numeric" />
                  {rcState(fo.birthNumber) && !rcState(fo.birthNumber)!.valid && <small className="err">{rcState(fo.birthNumber)!.error}</small>}
                  <label className="rc-none"><input type="checkbox" checked={Boolean(fo.noBirthNumber)} onChange={(e) => setFo({ ...fo, noBirthNumber: e.target.checked, ...(e.target.checked ? { birthNumber: "" } : {}) })} /><span>rodné číslo nebolo pridelené</span></label>
                </div>
                <div className="field"><label>Dátum narodenia (spresní porovnanie)<Help title="Dátum narodenia (spresní porovnanie)">Odlíši klienta od menovcov v sankčných zoznamoch a zozname politicky exponovaných osôb. Odporúčame vyplniť.</Help></label><input type="date" value={fo.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setFo({ ...fo, dob: e.target.value })} /></div>
                <div className="field"><label>Štátna príslušnosť<Help title="Štátna príslušnosť">Podľa dokladu totožnosti. Krajiny so zvýšeným rizikom (zoznamy FATF a EÚ) vyžadujú dôkladnejšiu starostlivosť.</Help></label><input value={fo.nationality} onChange={(e) => setFo({ ...fo, nationality: e.target.value })} /></div>
                <div className="aml-sub">Doklad a adresa</div>
                <div className="field"><label>Doklad totožnosti (druh a číslo)<Help title="Doklad totožnosti (druh a číslo)">Druh a číslo dokladu, ktorý ste videli, napr. „OP EA123456“. Patrí do identifikácie klienta.</Help></label><input value={fo.idDocument} onChange={(e) => setFo({ ...fo, idDocument: e.target.value })} placeholder="OP EA123456" /></div>

                <div className="field"><label>Adresa trvalého pobytu<Help title="Adresa trvalého pobytu">Z dokladu totožnosti. Patrí do identifikácie klienta podľa § 7 zákona č. 297/2008 Z. z.</Help></label><input value={fo.address} onChange={(e) => setFo({ ...fo, address: e.target.value })} /></div>
                <div className="aml-sub">Účel overenia</div>
                <div className="field"><label>Dôvod overenia *<Help title="Dôvod overenia">Vzťah osoby k vašej firme. Fyzickú osobu môžete overiť len v súvislosti s obchodným vzťahom alebo obchodom – nie na súkromné účely (zakazujú to obchodné podmienky). Dôvod sa zapíše do záznamu a do protokolu činností. <b>Povinné.</b></Help></label><select required value={fo.purpose || ""} onChange={(e) => setFo({ ...fo, purpose: e.target.value })}><option value="">Vyberte…</option>{FO_PURPOSES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></div>
              </div>
              <div className="aml-actions">
                <label className="check-row"><input type="checkbox" required checked={Boolean(fo.confirmFo)} onChange={(e) => setFo({ ...fo, confirmFo: e.target.checked })} /><span>{FO_CONFIRM}</span></label>
                <button className="btn" disabled={busy}>{busy ? "Preverujem…" : "Preveriť sankcie a PEP"}</button>
              </div>
            </form>
          )}
          <label className="check-row aml-proxy">
            <input type="checkbox" checked={proxyIn.on} onChange={(e) => setProxyIn({ ...proxyIn, on: e.target.checked })} />
            <span>Za klienta koná splnomocnenec alebo zákonný zástupca (preverí sa aj v sankciách a PEP)</span>
          </label>
          {proxyIn.on && (
            <div className="aml-grid" style={{ marginTop: 6 }}>
              <div className="field"><label>Meno a priezvisko zástupcu</label><input value={proxyIn.name} onChange={(e) => setProxyIn({ ...proxyIn, name: e.target.value })} placeholder="Peter Horváth" /></div>
              <div className="field"><label>Dátum narodenia</label><input type="date" value={proxyIn.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setProxyIn({ ...proxyIn, dob: e.target.value })} /></div>
              <div className="field"><label>Vzťah ku klientovi</label><select value={proxyIn.role} onChange={(e) => setProxyIn({ ...proxyIn, role: e.target.value as ActingRole })}><option value="proxy">{ACTING_LABEL.proxy}</option><option value="legal_rep">{ACTING_LABEL.legal_rep}</option></select></div>
            </div>
          )}
          <WarmBadge state={warmer.state} />
          {err && <div className="err">{err}</div>}
        </div>

        {sc && (
          <>
            {prev && (
              <div className="card aml-update">
                <h2>Aktualizácia záznamu z {d(prev.createdAt)} (verzia {prev.version || 1} → {(prev.version || 1) + 1})</h2>
                <p className="hint" style={{ marginTop: 0 }}>Odpovede sú predvyplnené z predchádzajúceho záznamu – skontrolujte ich. Doklady treba doplniť len pri tom, čo sa zmenilo.</p>
                <table className="mini">
                  <thead><tr><th>Údaj</th><th>Predtým ({d(prev.screening.at)})</th><th>Teraz</th></tr></thead>
                  <tbody>
                    {changes.map((c) => (
                      <tr key={c.label} className={c.before !== c.after ? "chg" : ""}>
                        <th>{c.label}</th><td>{c.before}</td><td>{c.before !== c.after ? <b>{c.after}</b> : <span className="hint" style={{ margin: 0 }}>bez zmeny</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="card">
              <h2>2. Identifikácia a koneční užívatelia výhod</h2>
              {sc.profile ? (
                <>
                  <p className="aml-id"><b>{sc.profile.name}</b> · IČO {sc.profile.ico}{sc.profile.legalForm ? ` · ${sc.profile.legalForm}` : ""}{sc.profile.address ? ` · ${sc.profile.address}` : ""}{sc.profile.established ? ` · vznik ${d(sc.profile.established)}` : ""}</p>
                  <table className="mini">
                    <tbody>
                      <tr><th>Štatutári</th><td>{(sc.profile.statutory || []).map((p) => `${p.name} (${p.role})`).join("; ") || "–"}</td></tr>
                      <tr><th>Spoločníci</th><td>{(sc.ownership?.direct || sc.profile.owners || []).map((p: any) => `${p.name}${typeof p.share === "number" ? ` ${p.share} %` : ""}${p.entity ? " (právnická osoba)" : ""}${p.country && !/sloven/i.test(String(p.country)) ? `, ${p.country}` : ""}`).join("; ") || "–"}</td></tr>
                      {(sc.ownership?.indirect.length || 0) > 0 && <tr><th>Nepriamo</th><td>{sc.ownership!.indirect.map((x: any) => `${x.name}${typeof x.share === "number" ? ` ${x.share} %` : ""} v ${x.via}${typeof x.effective === "number" ? ` → ${x.effective} % nepriamo` : ""}${x.source === "ARES" ? " (ARES, OR ČR)" : ""}`).join("; ")}</td></tr>}
                      {sc.ownership && <tr><th>Návrh KUV z registra</th><td>{sc.ownership.kuvProposal.map((k) => `${k.name}${typeof k.share === "number" ? ` (${k.share} %)` : ""} – ${k.basis}`).join("; ") || "–"}</td></tr>}
                      {(sc.ownership?.unresolved.length || 0) > 0 && <tr><th>Treba dohľadať</th><td className="f-warning">{sc.ownership!.unresolved.join("; ")}</td></tr>}
                      <tr><th>KUV podľa RPVS</th><td>{sc.kuv.join("; ") || "subjekt nie je v RPVS – KUV zistite z vyhlásenia klienta a dokladov (spoločníci, vrcholový manažment)"}</td></tr>
                    </tbody>
                  </table>
                </>
              ) : (
                <p className="aml-id"><b>{sc.input.name}</b>{sc.input.dob ? ` · nar. ${d(sc.input.dob)}` : ""}{sc.input.nationality ? ` · ${sc.input.nationality}` : ""}{sc.input.address ? ` · ${sc.input.address}` : ""}{sc.input.idDocument ? ` · ${sc.input.idDocument}` : ""}{sc.input.purpose ? ` · dôvod: ${foPurposeLabel(sc.input.purpose)}` : ""}</p>
              )}
              <label className="check-row big" style={{ marginTop: 10 }}>
                <input type="checkbox" checked={ans.kuvVerified} onChange={(e) => set("kuvVerified", e.target.checked)} />
                <span>{sc.profile ? "Koneční užívatelia výhod sú zistení a overení (vyhlásenie klienta porovnané s registrom / dokladmi)" : "Klient je konečným užívateľom výhod (koná sám za seba a pre seba)"}</span>
              </label>
              <div className="field" style={{ marginTop: 8 }}><label>KUV – mená a spôsob overenia (do záznamu)<Help title="KUV – mená a spôsob overenia (do záznamu)"><b>Konečný užívateľ výhod</b> je človek, ktorý firmu reálne vlastní alebo ovláda (spravidla viac ako 25 %). Aplikácia ich načíta z registra; sem napíšte, ako ste ich overili – napr. výpis z registra partnerov verejného sektora alebo vyhlásenie klienta.</Help></label><input value={ans.kuvNote} onChange={(e) => set("kuvNote", e.target.value)} placeholder="napr. Ján Novák, 100 % podiel – výpis z OR a vyhlásenie klienta z 21. 12. 2026" /></div>
              {highRiskOwners.length > 0 && <p className="err" style={{ marginTop: 8 }}>Spoločník z vysokorizikovej tretej krajiny podľa zoznamu EÚ: {highRiskOwners.join(", ")} – zvýšená starostlivosť.</p>}

              <h3 className="aml-sub">Osoba, ktorá za klienta koná</h3>
              <div className="aml-grid">
                <div className="field"><label>Kto koná<Help title="Kto koná">Osoba, ktorá je pri obchode prítomná alebo podpisuje – štatutár firmy alebo splnomocnenec. Jej totožnosť treba overiť rovnako ako totožnosť klienta.</Help></label>
                  <select value={ans.acting?.role || "statutory"} onChange={(e) => setActing({ role: e.target.value as ActingRole })}>
                    {(sc.profile ? (["statutory", "proxy", "legal_rep"] as ActingRole[]) : (["client", "proxy", "legal_rep"] as ActingRole[])).map((r) => <option key={r} value={r}>{ACTING_LABEL[r]}</option>)}
                  </select>
                </div>
                {ans.acting?.role !== "client" && (
                  <div className="field"><label>Meno a priezvisko *</label>
                    <input list="aml-statutory" value={ans.acting?.name || ""} onChange={(e) => setActing({ name: e.target.value })} placeholder={ans.acting?.role === "statutory" ? "vyberte štatutára" : "meno zástupcu"} />
                    <datalist id="aml-statutory">{(sc.profile?.statutory || []).filter((x) => !x.entity).map((x) => <option key={x.name} value={x.name}>{x.role}</option>)}</datalist>
                  </div>
                )}
                {ans.acting?.role !== "client" && <div className="field"><label>Dátum narodenia</label><input type="date" value={ans.acting?.dob || ""} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setActing({ dob: e.target.value })} /></div>}
                {ans.acting?.role !== "client" && <div className="field"><label>Doklad totožnosti (druh a číslo)</label><input value={ans.acting?.idDocument || ""} onChange={(e) => setActing({ idDocument: e.target.value })} placeholder="OP EA123456" /></div>}
                <div className="field"><label>Doklad platný do<Help title="Doklad platný do">Platnosť dokladu totožnosti. Neplatný doklad na overenie totožnosti nestačí.</Help></label><input type="date" value={ans.acting?.idValidUntil || ""} onChange={(e) => setActing({ idValidUntil: e.target.value })} /></div>
                <div className="field"><label>Rodné číslo {ans.acting?.role === "client" ? "klienta" : "osoby, ktorá koná"} *<Help title="Rodné číslo">Patrí do identifikácie fyzickej osoby (§ 7 ods. 1 písm. a). Ak nebolo pridelené, zaškrtnite to – stačí dátum narodenia.</Help></label>
                  <input value={ans.acting?.birthNumber || ""} disabled={ans.acting?.noBirthNumber} onChange={(e) => { const v = e.target.value; const r = rcState(v); setActing({ birthNumber: v, ...(r?.valid && r.dob && ans.acting?.role !== "client" ? { dob: r.dob } : {}) }); }} placeholder="855215/1234" inputMode="numeric" />
                  {rcState(ans.acting?.birthNumber) && !rcState(ans.acting?.birthNumber)!.valid && <small className="err">{rcState(ans.acting?.birthNumber)!.error}</small>}
                  <label className="rc-none"><input type="checkbox" checked={Boolean(ans.acting?.noBirthNumber)} onChange={(e) => setActing({ noBirthNumber: e.target.checked || undefined, ...(e.target.checked ? { birthNumber: "" } : {}) })} /><span>nebolo pridelené</span></label>
                </div>
                {ans.acting?.role !== "client" && (
                  <div className="field"><label>Oprávnenie konať za klienta {ans.acting?.role === "statutory" ? "" : "*"}</label>
                    <input value={ans.acting?.authority || ""} onChange={(e) => setActing({ authority: e.target.value })} placeholder={ans.acting?.role === "proxy" ? "plná moc zo dňa …, rozsah …" : ans.acting?.role === "legal_rep" ? "rozhodnutie súdu / rodný list …" : "výpis z obchodného registra"} />
                  </div>
                )}
              </div>
              {ans.acting?.role && ans.acting.role !== "client" && ans.acting.name && !sc.subjects.some((x) => x.name.toLowerCase() === ans.acting!.name!.trim().toLowerCase()) && (
                <p className="hint">Táto osoba nebola v sankciách a PEP preverená – zaškrtnite v kroku 1 „Za klienta koná splnomocnenec“ a spustite preverenie znova.</p>
              )}

              {sc.profile ? (
                <div className="field" style={{ marginTop: 8 }}><label>Skutočné miesto výkonu podnikateľskej činnosti<Help title="Skutočné miesto výkonu činnosti">Vyplňte, len ak firma reálne podniká inde ako na adrese sídla (§ 7 ods. 1 písm. b). Pri virtuálnom sídle je to bežné.</Help></label>
                  <input value={ans.realAddress || ""} onChange={(e) => set("realAddress", e.target.value)} placeholder="len ak je iné ako sídlo" />
                </div>
              ) : (
                <>
                  <label className="check-row" style={{ marginTop: 10 }}><input type="checkbox" checked={Boolean(ans.entrepreneur?.on)} onChange={(e) => set("entrepreneur", { ...(ans.entrepreneur || {}), on: e.target.checked })} /><span>Klient je podnikateľ (živnostník) a obchod súvisí s jeho podnikaním</span></label>
                  {ans.entrepreneur?.on && (
                    <div className="aml-grid" style={{ marginTop: 6 }}>
                      <div className="field"><label>IČO *</label><input value={ans.entrepreneur.ico || ""} onChange={(e) => set("entrepreneur", { ...ans.entrepreneur!, ico: e.target.value })} inputMode="numeric" /></div>
                      <div className="field"><label>Miesto podnikania *</label><input value={ans.entrepreneur.address || ""} onChange={(e) => set("entrepreneur", { ...ans.entrepreneur!, address: e.target.value })} /></div>
                      <div className="field"><label>Skutočné miesto výkonu činnosti</label><input value={ans.entrepreneur.realAddress || ""} onChange={(e) => set("entrepreneur", { ...ans.entrepreneur!, realAddress: e.target.value })} placeholder="len ak je iné ako miesto podnikania" /></div>
                      <div className="field"><label>Register a číslo zápisu</label><input value={ans.entrepreneur.register || ""} onChange={(e) => set("entrepreneur", { ...ans.entrepreneur!, register: e.target.value })} placeholder="živnostenský register, OÚ …, č. …" /></div>
                    </div>
                  )}
                </>
              )}
              <div className="aml-grid" style={{ marginTop: 8 }}>
                <div className="field"><label>Spôsob overenia totožnosti (§ 8 zákona č. 297/2008 Z. z.)<Help title="Spôsob overenia totožnosti (§ 8 zákona č. 297/2008 Z. z.)">Ako ste totožnosť overili: osobne s dokladom, na diaľku (napr. videohovor so zachytením dokladu) alebo prostredníctvom inej povinnej osoby.</Help></label>
                  <select value={ans.idMethod || "physical"} onChange={(e) => set("idMethod", e.target.value as IdMethod)}>{Object.entries(ID_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </div>
                <div className="field"><label>Koná klient vo vlastnom mene a na vlastný účet?<Help title="Koná klient vo vlastnom mene a na vlastný účet?">Ak klient koná za niekoho iného (napr. ako sprostredkovateľ), treba identifikovať aj osobu, v ktorej mene koná.</Help></label>
                  <select value={ans.ownBehalf || "yes"} onChange={(e) => set("ownBehalf", e.target.value as "yes" | "no")}><option value="yes">áno – koná vo vlastnom mene</option><option value="no">nie – koná v mene alebo na účet inej osoby</option></select>
                </div>
                {ans.ownBehalf === "no" && <div className="field" style={{ gridColumn: "1 / -1" }}><label>V mene koho koná (meno / názov, IČO alebo dátum narodenia) *</label><input value={ans.onBehalfOf || ""} onChange={(e) => set("onBehalfOf", e.target.value)} /></div>}
              </div>
              {ans.idMethod === "remote" && <p className="hint">Samotná kópia dokladu poslaná e-mailom nestačí – použite kvalifikovaný elektronický podpis, eID alebo prvú platbu z účtu klienta v banke v EÚ.</p>}
            </div>

            <div className="aml-counters">
              <div className={["info", "error"].includes(sc.sanctions.status) ? "warn" : sanctionMatches.length ? "bad" : "ok"}><b>{["info", "error"].includes(sc.sanctions.status) ? "–" : sanctionMatches.length}</b><span>sankcie</span></div>
              <div className={["info", "error"].includes(sc.pep.status) ? "warn" : pepMatches.length ? "warn" : "ok"}><b>{["info", "error"].includes(sc.pep.status) ? "–" : pepMatches.length}</b><span>PEP</span></div>
              <div className={(sc.media?.articles.length || 0) ? "warn" : "ok"}><b>{sc.media ? sc.media.articles.length : "–"}</b><span>médiá</span></div>
              <div className={sc.kuv.length || !sc.profile ? "ok" : "warn"}><b>{sc.profile ? sc.kuv.length || "–" : "–"}</b><span>KUV z RPVS</span></div>
            </div>

            <div className="card">
              <h2>3. Sankčné zoznamy</h2>
              <p className={`aml-status s-${sc.sanctions.status}`}>{sc.sanctions.summary}</p>
              {sanctionMatches.length > 0 && (
                <ul className="aml-matches">
                  {sanctionMatches.map((m) => (
                    <li key={m.key}>
                      <div><b>{m.subject}</b> ({m.roles.join(", ")}) ↔ „{m.name}“ – {m.list}{m.dob?.length ? `, nar. ${m.dob[0]}` : ""}{m.citizenship?.length ? `, ${m.citizenship.join(", ")}` : ""}{m.listedOn ? `, zaradený ${m.listedOn}` : ""}<span className="aml-pct">{pct(m)}{m.strength === "strong" ? " · dátum narodenia sedí" : " · bez porovnania dátumu narodenia"}</span></div>
                      {m.strength === "strong" ? <span className="pill s-critical">zhoda</span> : resolveButtons(m.key)}
                    </li>
                  ))}
                </ul>
              )}
              <p className="hint">Porovnávané mená: {sc.subjects.map((s) => s.name).join(", ")}.</p>
            </div>

            <div className="card">
              <h2>4. Politicky exponované osoby</h2>
              <p className={`aml-status s-${sc.pep.status}`}>{sc.pep.summary}</p>
              {pepMatches.length > 0 && (
                <ul className="aml-matches">
                  {pepMatches.map((m) => (
                    <li key={m.key}>
                      <div><b>{m.subject}</b> ↔ „{m.name}“{m.positions?.length ? ` – ${m.positions.slice(0, 2).join("; ")}` : ""}{m.dob?.length ? `, nar. ${m.dob[0]}` : ""}{m.citizenship?.length ? `, ${m.citizenship.join(", ")}` : ""}<span className="aml-pct">{pct(m)}{m.strength === "strong" ? " · dátum narodenia sedí" : ""}</span></div>
                      {resolveButtons(m.key, "pep")}
                    </li>
                  ))}
                </ul>
              )}
              <div className="field" style={{ marginTop: 10 }}>
                <label>Čestné vyhlásenie klienta o PEP<Help title="Čestné vyhlásenie klienta o PEP">Klient vyhlási, či je <b>politicky exponovaná osoba</b> (napr. poslanec, sudca, riaditeľ štátnej firmy) alebo jej blízky. Aplikácia to kontroluje aj v zoznamoch; vyhlásenie je doplnkový doklad.</Help></label>
                <select value={ans.pepDeclared} onChange={(e) => set("pepDeclared", e.target.value as AmlAnswers["pepDeclared"])}>
                  <option value="no">nie je politicky exponovanou osobou</option>
                  <option value="pep">je politicky exponovanou osobou</option>
                  <option value="family">je rodinným príslušníkom PEP</option>
                  <option value="associate">je osobou známou ako blízka osoba PEP</option>
                </select>
              </div>
            </div>

            <div className="card">
              <h2>5. Negatívne správy v médiách</h2>
              {!sc.media ? (
                <p className="aml-status">Médiá sa nepodarilo prehľadať – overte vo vyhľadávači (meno a „podvod“, „korupcia“, „obvinený“).</p>
              ) : (
                <>
                  <p className="aml-status">
                    {sc.media.articles.length
                      ? `Nájdené správy s výrazmi trestnej činnosti (${sc.media.articles.length}) – posúďte, či sa týkajú klienta (možní menovci).`
                      : "Bez negatívnych správ v Google News a Bing News (slovensky aj anglicky) za posledných 10 rokov."}{" "}
                    Prehľadané: {sc.media.queried.join(", ")}{sc.media.failed ? ` (${sc.media.failed} z ${sc.media.queries} dopytov bez odpovede)` : ""}.
                  </p>
                  {Object.keys(sc.media.counts).length > 0 && (
                    <div className="aml-cats">{Object.entries(sc.media.counts).sort((a, b) => b[1] - a[1]).map(([c, n]) => <span key={c} className="pill s-warning">{c} {n}</span>)}</div>
                  )}
                  {sc.media.articles.length > 0 && (
                    <ul className="aml-matches">
                      {sc.media.articles.map((a, i) => (
                        <li key={i}>
                          <div className="aml-art">
                            <a href={a.link} target="_blank" rel="noreferrer">{a.title}</a>
                            <span className="aml-pct">{[a.date ? d(a.date) : "", a.source, a.about, a.categories.join(", ")].filter(Boolean).join(" · ")}</span>
                          </div>
                          {resolveButtons(`media:${i}`, "media")}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>

            <div className="card">
              <h2>6. Obchodný vzťah</h2>
              <div className="aml-grid">
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Účel a zamýšľaná povaha obchodného vzťahu *<Help title="Účel a zamýšľaná povaha obchodného vzťahu">Prečo klient vašu službu potrebuje, napr. „vedenie účtovníctva s.r.o. v stavebníctve“. <b>Povinné</b> – § 10 ods. 1 písm. c) zákona č. 297/2008 Z. z.</Help></label><textarea rows={2} value={ans.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="napr. vedenie účtovníctva od 1/2027, mesačná odmena, platby prevodom z účtu klienta" /></div>
                <div className="field"><label>Druh vzťahu<Help title="Druh vzťahu">Jednorazový obchod alebo trvalý vzťah. Pri trvalom vzťahu treba starostlivosť pravidelne opakovať.</Help></label><select value={ans.relation || "business"} onChange={(e) => set("relation", e.target.value as "business" | "occasional")}><option value="business">obchodný vzťah (trvalejší)</option><option value="occasional">príležitostný obchod (jednorazový)</option></select></div>
                <div className="field"><label>Predmet obchodu</label><select value={ans.businessType} onChange={(e) => set("businessType", e.target.value as BusinessType)}>{Object.entries(BUSINESS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="field"><label>Predpokladaná hodnota / ročný objem (€)<Help title="Predpokladaná hodnota / ročný objem (€)">Približný objem obchodov za rok. Vysoké sumy alebo platby v hotovosti zvyšujú riziko. Nepovinné.</Help></label><input type="number" min={0} value={ans.value ?? ""} onChange={(e) => set("value", e.target.value === "" ? undefined : Number(e.target.value))} /></div>
                <div className="field"><label>Krajina sídla / pobytu klienta<Help title="Krajina sídla / pobytu klienta">Kde klient sídli alebo býva. Rizikové krajiny vyžadujú zosilnenú starostlivosť.</Help></label><select value={ans.country} onChange={(e) => set("country", e.target.value as CountryRisk)}>{Object.entries(COUNTRY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              </div>
              <h3 className="aml-sub">Pôvod finančných prostriedkov alebo majetku {highRisk ? "*" : "(pri zvýšenej starostlivosti povinný)"}</h3>
              <div className="aml-grid">
                <div className="field"><label>Druh pôvodu<Help title="Druh pôvodu">Z čoho pochádzajú peniaze klienta – podnikanie, mzda, dedičstvo, pôžička. Pri vyššom riziku si vyžiadajte doklad.</Help></label>
                  <select value={ans.fundsType || ""} onChange={(e) => set("fundsType", (e.target.value || undefined) as FundsType | undefined)}><option value="">– nevyplnené –</option>{Object.entries(FUNDS_LABEL).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                </div>
                <div className="field"><label>Podporný doklad {highRisk && ans.fundsType ? "*" : ""}<Help title="Podporný doklad">Napr. daňové priznanie, zmluva alebo výpis z účtu, ktorý dokladá pôvod peňazí. Pri vysokom riziku <b>povinné</b>, inak nepovinné.</Help></label><input value={ans.fundsEvidence || ""} onChange={(e) => set("fundsEvidence", e.target.value)} placeholder={ans.fundsType ? FUNDS_LABEL[ans.fundsType].evidence : "napr. účtovná závierka, kúpna zmluva"} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Popis (napr. pri pôžičke: kto požičal a či výška zodpovedá jeho pomerom)</label><input value={ans.sourceOfFunds} onChange={(e) => set("sourceOfFunds", e.target.value)} placeholder="napr. príjmy z podnikania za roky 2024 – 2025" /></div>
              </div>
              {ans.fundsType === "loan" && <p className="hint">Zmluva o pôžičke vysvetľuje právny dôvod, nie pôvod peňazí – posúďte aj, či výška zodpovedá známym pomerom veriteľa.</p>}
              <label className="check-row"><input type="checkbox" checked={Boolean(ans.fundsVerified)} onChange={(e) => set("fundsVerified", e.target.checked)} /><span>Podporný doklad o pôvode prostriedkov som videl(a) a založil(a) do spisu klienta</span></label>
              <label className="check-row"><input type="checkbox" checked={ans.cash} onChange={(e) => set("cash", e.target.checked)} /><span>Platba v hotovosti 10 000 € a viac</span></label>
              {ans.country === "high" || ans.country === "third" ? (
                <p className="hint">
                  Vysokorizikové tretie krajiny podľa zoznamu EÚ (stav k {HIGH_RISK_AS_OF}): {HIGH_RISK_COUNTRIES.join(", ")}. FATF k {FATF_AS_OF} – výzva na opatrenia: {FATF_BLACK.join(", ")}; zvýšené monitorovanie: {FATF_GREY.join(", ")}.
                </p>
              ) : null}
            </div>

            {risk && (
              <div className={`card aml-risk lvl-${risk.level}`}>
                <h2>7. Hodnotenie rizika</h2>
                <div className="aml-risk-head"><span className={`pill ${LEVEL_CLASS[risk.level]}`}>{risk.label}</span>{risk.nextReview && <span className="hint" style={{ margin: 0 }}>ďalšie preverenie najneskôr {d(risk.nextReview)}</span>}</div>
                <p><b>{risk.decision}</b> {risk.care}</p>
                {risk.factors.length > 0 && <ul>{risk.factors.map((f, i) => <li key={i} className={`f-${f.level}`}>{f.text}</li>)}</ul>}
                {risk.missing.length > 0 && <p className="err">Doplňte: {risk.missing.join(", ")}.</p>}
                {risk.level === "low" && (
                  <div style={{ marginTop: 10 }}>
                    <label className="check-row"><input type="checkbox" checked={Boolean(ans.simplified?.on)} onChange={(e) => set("simplified", { ...(ans.simplified || {}), on: e.target.checked })} /><span>Uplatniť zjednodušenú starostlivosť (§ 11) – len pri preukázateľne nízkom riziku</span></label>
                    {ans.simplified?.on && <div className="field" style={{ marginTop: 6 }}><label>Odôvodnenie nízkeho rizika *<Help title="Odôvodnenie nízkeho rizika">Ak uplatňujete zjednodušenú starostlivosť, napíšte, prečo je riziko nízke – napr. dlhoročný klient s transparentnou štruktúrou. <b>Povinné</b> pri nízkom riziku.</Help></label><input value={ans.simplified?.reason || ""} onChange={(e) => set("simplified", { on: true, reason: e.target.value })} placeholder="napr. orgán verejnej moci, kótovaná spoločnosť, nízka hodnota a overený pôvod" /></div>}
                  </div>
                )}

                <h3 className="aml-sub">Doklady do spisu klienta {docsMissing.length ? <span className="pill s-warning" style={{ marginLeft: 6 }}>chýba {docsMissing.length}</span> : reqDocs.length ? <span className="pill s-ok" style={{ marginLeft: 6 }}>kompletné</span> : null}</h3>
                <p className="hint" style={{ marginTop: 0 }}>Zoznam sa mení podľa odpovedí vyššie. Nahrajte doklad (PDF, obrázok alebo súbor s el. podpisom do 25 MB – uloží sa súkromne s odtlačkom SHA-256), alebo označte, že ho máte v spise; pri „netreba“ uveďte dôvod.{filesOn === false ? " Úložisko príloh zatiaľ nie je nastavené – nahrávanie je vypnuté." : ""}</p>
                <ul className="aml-docs">
                  {reqDocs.map((dc) => {
                    const st = ans.docs?.[dc.key];
                    return (
                      <li key={dc.key} className={missingDocs([dc], ans.docs).length ? "miss" : ""}>
                        <div>
                          <b>{dc.label}</b>{dc.required ? "" : " (odporúčané)"}
                          <span className="aml-pct">{dc.why}{dc.generated ? " · vytvorí aplikácia po uložení záznamu" : ""}</span>
                        </div>
                        <select value={st?.status || ""} onChange={(e) => setDoc(dc.key, { status: (e.target.value || "missing") as DocStatus })} aria-label={`Stav: ${dc.label}`}>
                          <option value="">– zvoľte –</option>
                          {(["uploaded", "on_file", "missing", "not_needed"] as DocStatus[]).filter((k) => k !== "uploaded" || st?.files?.length).map((k) => <option key={k} value={k}>{DOC_STATUS_LABEL[k]}</option>)}
                        </select>
                        {(st?.status === "not_needed" || st?.status === "on_file") && <input className="aml-doc-note" value={st?.note || ""} onChange={(e) => setDoc(dc.key, { note: e.target.value })} placeholder={st?.status === "not_needed" ? "dôvod *" : "kde je uložený (voliteľné)"} />}
                        <DocUpload scope={sc.id} docKey={dc.key} enabled={filesOn} onUploaded={(f) => setDoc(dc.key, { status: "uploaded", files: [...(ans.docs?.[dc.key]?.files || []), f] } as any)} />
                        {st?.files?.length ? <div className="aml-doc-files"><FileList files={st.files} /></div> : null}
                      </li>
                    );
                  })}
                </ul>

                <details className="aml-refuse" open={Boolean(ans.refusal)}>
                  <summary>Starostlivosť nemožno vykonať (§ 15)</summary>
                  <label className="check-row" style={{ marginTop: 8 }}><input type="checkbox" checked={Boolean(ans.refusal)} onChange={(e) => set("refusal", e.target.checked ? { reason: "" } : undefined)} /><span>Klient neposkytol potrebné údaje alebo doklady – obchodný vzťah neuzatvoriť / ukončiť</span></label>
                  {ans.refusal && (
                    <div className="aml-grid" style={{ marginTop: 6 }}>
                      <div className="field" style={{ gridColumn: "1 / -1" }}><label>Dôvod *</label><input value={ans.refusal.reason} onChange={(e) => set("refusal", { ...ans.refusal!, reason: e.target.value })} placeholder="napr. odmietol predložiť doklad o pôvode prostriedkov" /></div>
                      <label className="check-row" style={{ gridColumn: "1 / -1" }}><input type="checkbox" checked={Boolean(ans.refusal.unusualAssessed)} onChange={(e) => set("refusal", { ...ans.refusal!, unusualAssessed: e.target.checked })} /><span>Posúdil(a) som, či nejde o neobvyklú obchodnú operáciu (§ 4)</span></label>
                      {ans.refusal.unusualAssessed && <div className="field" style={{ gridColumn: "1 / -1" }}><label>Záver posúdenia (interne)</label><input value={ans.refusal.unusualNote || ""} onChange={(e) => set("refusal", { ...ans.refusal!, unusualNote: e.target.value })} placeholder="napr. nejde o NOO – klient len nechcel pokračovať; alebo: NOO nahlásená FSJ dňa …" /></div>}
                    </div>
                  )}
                </details>

                {(highRisk || risk.level === "high") && (
                  <div className="aml-grid" style={{ marginTop: 10 }}>
                    <div className="field"><label>Súhlas štatutárneho orgánu so vznikom / pokračovaním vzťahu (§ 12) – kto *<Help title="Súhlas štatutárneho orgánu so vznikom / pokračovaním vzťahu (§ 12) – kto">Pri zosilnenej starostlivosti (napr. klient je PEP alebo z rizikovej krajiny) musí vznik alebo pokračovanie vzťahu schváliť štatutár vašej firmy. Zapíšte kto a kedy.</Help></label><input value={ans.approval?.name || ""} onChange={(e) => set("approval", { ...(ans.approval || {}), name: e.target.value })} placeholder="meno a funkcia" /></div>
                    <div className="field"><label>Dátum súhlasu</label><input type="date" value={ans.approval?.date || ""} onChange={(e) => set("approval", { ...(ans.approval || {}), date: e.target.value })} /></div>
                  </div>
                )}
                {sc.profile && (
                  <div className="aml-joint">
                    <b>Spoločný protokol (Preverenie partnera + AML)</b>
                    {sealed.length ? (
                      <>
                        <select value={partnerKey} onChange={(e) => setPartnerKey(e.target.value)} aria-label="Pripojiť preverenie partnera">
                          <option value="">Nepripájať – len AML záznam</option>
                          {sealed.map((x) => (
                            <option key={sealedKey(x)} value={sealedKey(x)}>
                              Pripojiť preverenie partnera z {new Date(x.sealedAt).toLocaleString("sk-SK", { dateStyle: "short", timeStyle: "short" })} · skóre {x.score} – {VERDICT_SHORT[x.verdict] || x.verdict} (pečať #{x.seq})
                            </option>
                          ))}
                        </select>
                        <span className="hint" style={{ margin: 0 }}>Záznam AML a zapečatený protokol partnera sa vytlačia ako jeden dokument; odtlačok záznamu zahŕňa aj pečať partnera.</span>
                      </>
                    ) : (
                      <span className="hint" style={{ margin: 0 }}>
                        K tomuto IČO zatiaľ nie je zapečatený protokol partnera. Pre spoločný protokol <a href={`/app?ico=${sc.profile.ico}`}>preverte partnera</a>, uložte PDF protokol a pokračujte tlačidlom „Doplniť AML → spoločný protokol“.
                      </span>
                    )}
                  </div>
                )}
                <p className="hint save-hint">
                  Záznam uložte <b>vždy – aj pri vysokom riziku, zhode v zoznamoch alebo keď spoluprácu odmietate</b>. Zákon vyžaduje zdokumentovať
                  každé preverenie (aj odmietnutého klienta) a uchovať ho 5 rokov; uložený záznam je váš doklad. Povinné je len meno toho, kto preverenie vypracoval (*).
                </p>
                <div className="aml-save">
                  <div className="field" style={{ margin: 0, flex: "1 1 260px" }}><label>Vypracoval (meno povereného zamestnanca) *<Help title="Vypracoval (meno povereného zamestnanca)">Meno zamestnanca, ktorý overenie urobil. <b>Povinné</b> – záznam musí ukázať, kto a kedy starostlivosť vykonal. Uložiť môžete aj záznam s rizikovým výsledkom.</Help></label><input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="napr. Mária Nováková" aria-required="true" /></div>
                  {me?.orgRole !== "citatel" && (
                    <button className="btn ghost" disabled={draftBusy} title="Uloží rozpracované AML overenie so všetkými odpoveďami – dokončíte ho neskôr, aj na inom počítači alebo kolega" onClick={saveConcept}>{draftBusy ? "Ukladám koncept…" : amlDraftId ? "Uložiť zmeny v koncepte" : "Uložiť koncept"}</button>
                  )}
                  <button className="btn" disabled={saving || !author.trim()} title={!author.trim() ? "Najprv vyplňte, kto preverenie vypracoval" : undefined} onClick={save}>{saving ? "Ukladám…" : prev ? `Uložiť aktualizáciu (verzia ${(prev.version || 1) + 1})` : partnerKey ? "Uložiť spoločný protokol" : "Uložiť záznam a vytlačiť"}</button>
                </div>
                {!author.trim() && <p className="hint" style={{ marginTop: 6 }}>Tlačidlo sa sprístupní po vyplnení mena v poli „Vypracoval“.</p>}
                {draftMsg && <p className={draftMsg.startsWith("Koncept sa nepodarilo") ? "f-critical" : "hint"} style={{ marginTop: 6 }}>{draftMsg}</p>}
              </div>
            )}
          </>
        )}

        {me && !(me.role === "admin" && !selectedOrg()) && <AmlRecordList />}
      </main>
    </>
  );
}
