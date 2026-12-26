"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Header, { useMe } from "../../components/Header";
import { selectedOrg, withOrg } from "../../components/org";
import { useWarm, WarmBadge } from "../../components/useWarm";
import { ACTING_LABEL, BUSINESS_LABEL, COUNTRY_LABEL, FATF_AS_OF, FATF_BLACK, FATF_GREY, FUNDS_LABEL, HIGH_RISK_AS_OF, HIGH_RISK_COUNTRIES, ID_METHOD_LABEL, evaluateRisk, highRiskCountry, type ActingRole, type AmlAnswers, type BusinessType, type CountryRisk, type FundsType, type IdMethod, type ScreeningSummary } from "@/lib/aml/risk";

type Article = { title: string; link: string; source?: string; date?: string; snippet?: string; categories: string[]; about: string };
type Match = { subject: string; roles: string[]; strength: "strong" | "possible"; score?: number; type: string; list: string; name: string; dob?: string[]; citizenship?: string[]; positions?: string[]; pepType?: string; listedOn?: string };
type Check = { status: string; summary: string; data?: { matches?: Match[] } };
type Screening = {
  id: string;
  at: string;
  input: { type: "PO" | "FO"; name?: string; dob?: string; nationality?: string; address?: string; idDocument?: string };
  profile?: { ico: string; name?: string; address?: string; legalForm?: string; established?: string; statutory?: { name: string; role: string; entity?: boolean }[]; owners?: { name: string; role: string; entity?: boolean; country?: string }[] };
  kuv: string[];
  subjects: { name: string; kind: "P" | "E"; roles: string[] }[];
  sanctions: Check;
  pep: Check;
  ownership?: { direct: { name: string; share?: number; entity?: boolean; country?: string }[]; indirect: { via: string; name: string; share?: number; effective?: number; entity?: boolean }[]; kuvProposal: { name: string; share?: number; basis: string }[]; unresolved: string[] };
  media?: { articles: Article[]; counts: Record<string, number>; queried: string[]; failed: number; queries: number };
};
type Row = { id: string; at: string; name: string; ico?: string; type: string; level: string; nextReview?: string; by: string; partner?: { scanId: string; seq: number; score: number; verdict: string } };
/** zapečatený protokol preverenia partnera z archívu firmy (na spoločný protokol) */
type Sealed = { scanId: string; seq: number; sealedAt: string; ico: string; company?: string; verdict: string; score: number; stored: boolean };
const VERDICT_SHORT: Record<string, string> = { recommended: "Odporúčame", caution: "S výhradou", not_recommended: "Neodporúčame" };
const sealedKey = (x: { scanId: string; seq: number }) => `${x.scanId}#${x.seq}`;
type Sug = { ico: string; name: string; town?: string; address?: string; terminated?: string };

const LEVEL_CLASS: Record<string, string> = { forbidden: "s-critical", pending: "s-manual", high: "s-critical", medium: "s-warning", low: "s-ok" };
const LEVEL_SHORT: Record<string, string> = { forbidden: "zákaz", pending: "nedokončené", high: "vysoké riziko", medium: "stredné riziko", low: "nízke riziko" };
const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");

const EMPTY: AmlAnswers = { purpose: "", businessType: "standard", value: undefined, cash: false, country: "sk", faceToFace: true, pepDeclared: "no", sourceOfFunds: "", kuvVerified: false, kuvNote: "", relation: "business", idMethod: "physical", ownBehalf: "yes", acting: { role: "statutory" } };

export default function AmlPage() {
  const me = useMe();
  const [type, setType] = useState<"PO" | "FO">("PO");
  const [ico, setIco] = useState("");
  const [fo, setFo] = useState({ name: "", dob: "", nationality: "slovenská", address: "", idDocument: "" });
  // splnomocnenec / zástupca známy pred preverením – preverí sa v sankciách a PEP spolu s ostatnými osobami
  const [proxyIn, setProxyIn] = useState({ on: false, name: "", dob: "", role: "proxy" as ActingRole });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sc, setSc] = useState<Screening | null>(null);
  const [res, setRes] = useState<Record<string, "cleared" | "confirmed">>({});
  const [ans, setAns] = useState<AmlAnswers>(EMPTY);
  const [author, setAuthor] = useState("");
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  // návrhy firiem (rovnaké ako pri preverení partnera)
  const [sugs, setSugs] = useState<Sug[]>([]);
  const [sugOpen, setSugOpen] = useState(false);
  const skip = useRef("");
  // spoločný protokol: zapečatené preverenia partnera k tomu istému IČO a zvolené na pripojenie („scanId#seq“ alebo "")
  const [sealed, setSealed] = useState<Sealed[]>([]);
  const [partnerKey, setPartnerKey] = useState("");
  const wanted = useRef("");

  useEffect(() => {
    if (me) setAuthor((a) => a || me.name || "");
  }, [me]);
  useEffect(() => {
    if (!me || (me.role === "admin" && !selectedOrg())) return;
    fetch(withOrg("/api/aml/records")).then((r) => r.json()).then((j) => Array.isArray(j) && setRows(j)).catch(() => {});
  }, [me]);
  // príchod z preverenia partnera: /app/aml?ico=…&scan=…&seq=… → AML preverenie toho istého IČO a pripojenie protokolu
  useEffect(() => {
    if (!me || (me.role === "admin" && !selectedOrg())) return;
    const q = new URLSearchParams(location.search);
    const i = (q.get("ico") || "").replace(/\D/g, "");
    if (!i) return;
    if (q.get("scan") && q.get("seq")) wanted.current = `${q.get("scan")}#${q.get("seq")}`;
    setType("PO");
    setIco(i);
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

  async function screen(icoValue = ico) {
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
      const body = type === "PO" ? { type, ico: icoValue.replace(/\s/g, ""), acting } : { type, ...fo, acting };
      const r = await fetch(withOrg("/api/aml/screen"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setSc(j);
      const st0 = (j.profile?.statutory || []).find((x: any) => !x.entity);
      setAns((a) => ({
        ...a,
        kuvVerified: false,
        country: type === "FO" && fo.nationality && !/sloven/i.test(fo.nationality) ? "eu" : "sk",
        acting: acting
          ? { role: acting.role, name: acting.name, dob: acting.dob }
          : type === "PO"
            ? { role: "statutory", name: st0?.name || "", authority: st0 ? "výpis z obchodného registra (oprávnenie konať za spoločnosť)" : "" }
            : { role: "client", name: fo.name, dob: fo.dob, idDocument: fo.idDocument },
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
  const highRisk = Boolean(risk?.factors.some((f) => f.level === "high"));
  const setActing = (patch: Partial<NonNullable<AmlAnswers["acting"]>>) => setAns((a) => ({ ...a, acting: { ...(a.acting || { role: "statutory" }), ...patch } as AmlAnswers["acting"] }));

  async function save() {
    if (!sc) return;
    setSaving(true);
    setErr("");
    try {
      const r = await fetch(withOrg("/api/aml/records"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ screenId: sc.id, answers: ans, resolutions: res, author, partner: partnerKey ? { scanId: partnerKey.split("#")[0], seq: Number(partnerKey.split("#")[1]) } : null }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      location.href = `/app/aml/zaznam/${j.id}`;
    } catch (e) {
      setErr((e as Error).message);
      setSaving(false);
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
          <h1>AML preverenie klienta</h1>
          <p>
            Starostlivosť vo vzťahu ku klientovi podľa zákona č. 297/2008 Z. z. (§ 10 – § 12): identifikácia, koneční užívatelia výhod,
            sankčné zoznamy EÚ, OSN, USA a UK, politicky exponované osoby, účel obchodu a hodnotenie rizika. Výsledkom je záznam
            s odtlačkom SHA-256 na uchovanie 5 rokov (§ 19).
          </p>
        </section>
        {me?.role === "admin" && !selectedOrg() && <div className="err">Ako správca platformy najprv v hornej lište zvoľte firmu, v mene ktorej preverujete.</div>}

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
            </form>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); screen(); }}>
              <div className="aml-grid">
                <div className="field"><label>Meno a priezvisko *</label><input required value={fo.name} onChange={(e) => setFo({ ...fo, name: e.target.value })} placeholder="Ján Novák" /></div>
                <div className="field"><label>Dátum narodenia (spresní porovnanie)</label><input type="date" value={fo.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setFo({ ...fo, dob: e.target.value })} /></div>
                <div className="field"><label>Štátna príslušnosť</label><input value={fo.nationality} onChange={(e) => setFo({ ...fo, nationality: e.target.value })} /></div>
                <div className="field"><label>Adresa trvalého pobytu</label><input value={fo.address} onChange={(e) => setFo({ ...fo, address: e.target.value })} /></div>
                <div className="field"><label>Doklad totožnosti (druh a číslo)</label><input value={fo.idDocument} onChange={(e) => setFo({ ...fo, idDocument: e.target.value })} placeholder="OP EA123456" /></div>
              </div>
              <button className="btn" disabled={busy}>{busy ? "Preverujem…" : "Preveriť sankcie a PEP"}</button>
            </form>
          )}
          <label className="check-row" style={{ marginTop: 10 }}>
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
            <div className="card">
              <h2>2. Identifikácia a koneční užívatelia výhod</h2>
              {sc.profile ? (
                <>
                  <p className="aml-id"><b>{sc.profile.name}</b> · IČO {sc.profile.ico}{sc.profile.legalForm ? ` · ${sc.profile.legalForm}` : ""}{sc.profile.address ? ` · ${sc.profile.address}` : ""}{sc.profile.established ? ` · vznik ${d(sc.profile.established)}` : ""}</p>
                  <table className="mini">
                    <tbody>
                      <tr><th>Štatutári</th><td>{(sc.profile.statutory || []).map((p) => `${p.name} (${p.role})`).join("; ") || "–"}</td></tr>
                      <tr><th>Spoločníci</th><td>{(sc.ownership?.direct || sc.profile.owners || []).map((p: any) => `${p.name}${typeof p.share === "number" ? ` ${p.share} %` : ""}${p.entity ? " (právnická osoba)" : ""}${p.country && !/sloven/i.test(String(p.country)) ? `, ${p.country}` : ""}`).join("; ") || "–"}</td></tr>
                      {(sc.ownership?.indirect.length || 0) > 0 && <tr><th>Nepriamo</th><td>{sc.ownership!.indirect.map((x) => `${x.name}${typeof x.share === "number" ? ` ${x.share} %` : ""} v ${x.via}${typeof x.effective === "number" ? ` → ${x.effective} % nepriamo` : ""}`).join("; ")}</td></tr>}
                      {sc.ownership && <tr><th>Návrh KUV z registra</th><td>{sc.ownership.kuvProposal.map((k) => `${k.name}${typeof k.share === "number" ? ` (${k.share} %)` : ""} – ${k.basis}`).join("; ") || "–"}</td></tr>}
                      {(sc.ownership?.unresolved.length || 0) > 0 && <tr><th>Treba dohľadať</th><td className="f-warning">{sc.ownership!.unresolved.join("; ")}</td></tr>}
                      <tr><th>KUV podľa RPVS</th><td>{sc.kuv.join("; ") || "subjekt nie je v RPVS – KUV zistite z vyhlásenia klienta a dokladov (spoločníci, vrcholový manažment)"}</td></tr>
                    </tbody>
                  </table>
                </>
              ) : (
                <p className="aml-id"><b>{sc.input.name}</b>{sc.input.dob ? ` · nar. ${d(sc.input.dob)}` : ""}{sc.input.nationality ? ` · ${sc.input.nationality}` : ""}{sc.input.address ? ` · ${sc.input.address}` : ""}{sc.input.idDocument ? ` · ${sc.input.idDocument}` : ""}</p>
              )}
              <label className="check-row big" style={{ marginTop: 10 }}>
                <input type="checkbox" checked={ans.kuvVerified} onChange={(e) => set("kuvVerified", e.target.checked)} />
                <span>{sc.profile ? "Koneční užívatelia výhod sú zistení a overení (vyhlásenie klienta porovnané s registrom / dokladmi)" : "Klient je konečným užívateľom výhod (koná sám za seba a pre seba)"}</span>
              </label>
              <div className="field" style={{ marginTop: 8 }}><label>KUV – mená a spôsob overenia (do záznamu)</label><input value={ans.kuvNote} onChange={(e) => set("kuvNote", e.target.value)} placeholder="napr. Ján Novák, 100 % podiel – výpis z OR a vyhlásenie klienta z 21. 12. 2026" /></div>
              {highRiskOwners.length > 0 && <p className="err" style={{ marginTop: 8 }}>Spoločník z vysokorizikovej tretej krajiny podľa zoznamu EÚ: {highRiskOwners.join(", ")} – zvýšená starostlivosť.</p>}

              <h3 className="aml-sub">Osoba, ktorá za klienta koná</h3>
              <div className="aml-grid">
                <div className="field"><label>Kto koná</label>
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
                {ans.acting?.role !== "client" && (
                  <div className="field" style={{ gridColumn: "1 / -1" }}><label>Oprávnenie konať za klienta {ans.acting?.role === "statutory" ? "" : "*"}</label>
                    <input value={ans.acting?.authority || ""} onChange={(e) => setActing({ authority: e.target.value })} placeholder={ans.acting?.role === "proxy" ? "plná moc zo dňa …, rozsah …" : ans.acting?.role === "legal_rep" ? "rozhodnutie súdu / rodný list …" : "výpis z obchodného registra"} />
                  </div>
                )}
              </div>
              {ans.acting?.role && ans.acting.role !== "client" && ans.acting.name && !sc.subjects.some((x) => x.name.toLowerCase() === ans.acting!.name!.trim().toLowerCase()) && (
                <p className="hint">Táto osoba nebola v sankciách a PEP preverená – zaškrtnite v kroku 1 „Za klienta koná splnomocnenec“ a spustite preverenie znova.</p>
              )}

              <div className="aml-grid" style={{ marginTop: 8 }}>
                <div className="field"><label>Spôsob overenia totožnosti (§ 8 zákona č. 297/2008 Z. z.)</label>
                  <select value={ans.idMethod || "physical"} onChange={(e) => set("idMethod", e.target.value as IdMethod)}>{Object.entries(ID_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </div>
                <div className="field"><label>Koná klient vo vlastnom mene a na vlastný účet?</label>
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
                <label>Čestné vyhlásenie klienta o PEP</label>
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
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Účel a zamýšľaná povaha obchodného vzťahu *</label><textarea rows={2} value={ans.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="napr. vedenie účtovníctva od 1/2027, mesačná odmena, platby prevodom z účtu klienta" /></div>
                <div className="field"><label>Druh vzťahu</label><select value={ans.relation || "business"} onChange={(e) => set("relation", e.target.value as "business" | "occasional")}><option value="business">obchodný vzťah (trvalejší)</option><option value="occasional">príležitostný obchod (jednorazový)</option></select></div>
                <div className="field"><label>Predmet obchodu</label><select value={ans.businessType} onChange={(e) => set("businessType", e.target.value as BusinessType)}>{Object.entries(BUSINESS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="field"><label>Predpokladaná hodnota / ročný objem (€)</label><input type="number" min={0} value={ans.value ?? ""} onChange={(e) => set("value", e.target.value === "" ? undefined : Number(e.target.value))} /></div>
                <div className="field"><label>Krajina sídla / pobytu klienta</label><select value={ans.country} onChange={(e) => set("country", e.target.value as CountryRisk)}>{Object.entries(COUNTRY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              </div>
              <h3 className="aml-sub">Pôvod finančných prostriedkov alebo majetku {highRisk ? "*" : "(pri zvýšenej starostlivosti povinný)"}</h3>
              <div className="aml-grid">
                <div className="field"><label>Druh pôvodu</label>
                  <select value={ans.fundsType || ""} onChange={(e) => set("fundsType", (e.target.value || undefined) as FundsType | undefined)}><option value="">– nevyplnené –</option>{Object.entries(FUNDS_LABEL).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                </div>
                <div className="field"><label>Podporný doklad {highRisk && ans.fundsType ? "*" : ""}</label><input value={ans.fundsEvidence || ""} onChange={(e) => set("fundsEvidence", e.target.value)} placeholder={ans.fundsType ? FUNDS_LABEL[ans.fundsType].evidence : "napr. účtovná závierka, kúpna zmluva"} /></div>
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
                {(highRisk || risk.level === "high") && (
                  <div className="aml-grid" style={{ marginTop: 10 }}>
                    <div className="field"><label>Súhlas štatutárneho orgánu so vznikom / pokračovaním vzťahu (§ 12) – kto *</label><input value={ans.approval?.name || ""} onChange={(e) => set("approval", { ...(ans.approval || {}), name: e.target.value })} placeholder="meno a funkcia" /></div>
                    <div className="field"><label>Dátum súhlasu</label><input type="date" value={ans.approval?.date || ""} onChange={(e) => set("approval", { ...(ans.approval || {}), date: e.target.value })} /></div>
                  </div>
                )}
                {sc.profile && (
                  <div className="aml-joint">
                    <b>Spoločný protokol (kompletné preverenie)</b>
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
                <div className="aml-save">
                  <div className="field" style={{ margin: 0, flex: "1 1 260px" }}><label>Vypracoval (meno povereného zamestnanca)</label><input value={author} onChange={(e) => setAuthor(e.target.value)} /></div>
                  <button className="btn" disabled={saving || !author.trim()} onClick={save}>{saving ? "Ukladám…" : partnerKey ? "Uložiť spoločný protokol" : "Uložiť záznam a vytlačiť"}</button>
                </div>
              </div>
            )}
          </>
        )}

        <div className="card">
          <h2>Záznamy AML</h2>
          {rows.length ? (
            <table className="mini">
              <thead><tr><th>Dátum</th><th>Klient</th><th>Riziko</th><th>Ďalšie preverenie</th><th>Vypracoval</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{d(r.at)}</td>
                    <td><a href={`/app/aml/zaznam/${r.id}`}>{r.name}</a>{r.ico ? ` · ${r.ico}` : ""}{r.partner ? <span className="pill s-info" style={{ marginLeft: 6 }} title={`spolu s preverením partnera (skóre ${r.partner.score})`}>+ partner</span> : null}</td>
                    <td><span className={`pill ${LEVEL_CLASS[r.level] || ""}`}>{LEVEL_SHORT[r.level] || r.level}</span></td>
                    <td className={r.nextReview && r.nextReview < new Date().toISOString().slice(0, 10) ? "f-critical" : ""}>{d(r.nextReview)}</td>
                    <td>{r.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="hint">Zatiaľ žiadne záznamy.</p>
          )}
        </div>
      </main>
    </>
  );
}
