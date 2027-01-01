"use client";

import { useEffect, useRef, useState } from "react";
import Header, { useMe } from "../../../components/Header";
import { withOrg } from "../../../components/org";
import { L } from "./help";
import { NOO_FORMS, TRAINING_KIND, type NooReport, type ProgramSettings, type Training } from "@/lib/aml/program";
import type { FirmData } from "@/lib/aml/firm";
import type { Suggestion } from "@/lib/suggest";
import { SECTORS, SECTOR_KEYS, programGaps } from "@/lib/aml/sectors";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "–");
/** Suma ani odkaz na paragraf sa nezalomí do dvoch riadkov. */
const nb = (t: string) => t.replace(/(\d) (?=\d{3}|€)/g, "$1\u00a0").replace(/§ (?=\d)/g, "§\u00a0").replace(/(ods\.|písm\.) /g, "$1\u00a0");
const RISK: Record<string, string> = { low: "nízke", medium: "stredné", high: "vysoké" };
const EXEC: Record<string, string> = { yes: "vykonaný", no: "nevykonaný", ongoing: "prebieha" };

/**
 * Program vlastnej činnosti (§ 20), odborná príprava zamestnancov a interné hlásenia neobvyklých obchodných operácií.
 * Interné hlásenia vidí len oznamovateľ a určená osoba / zástupca.
 */
export default function AmlProgramPage() {
  const me = useMe();
  const [data, setData] = useState<{ program: ProgramSettings; trainings: Training[]; training: { last?: string; due: boolean; dueDate?: string }; noo: { items: NooReport[]; designated: boolean; total: number } } | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [p, setP] = useState<ProgramSettings>({});
  const [tr, setTr] = useState({ date: new Date().toISOString().slice(0, 10), kind: "annual", lecturer: "", place: "", topics: "Osnova podľa programu (Príloha 4), body 1 – 9", durationMin: "90", participants: "" });
  const [noo, setNoo] = useState({ client: "", clientId: "", deal: "", forms: [] as number[], suspicion: "", executed: "ongoing", attachments: "", recordId: "" });
  const [dec, setDec] = useState<Record<string, { verdict: string; reason: string; delayed: string; fsjSentAt: string; fsjRef: string; nextSteps: string }>>({});

  const load = () =>
    fetch(withOrg("/api/aml/program"))
      .then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); setData(j); setP(j.program || {}); })
      .catch((e) => setErr(e.message));
  useEffect(() => { if (me) load(); }, [me]);
  // údaje firmy z registra: pri nevyplnenom programe sa doplnia samé (len prázdne polia), inak po výbere firmy, zadaní IČO alebo tlačidlom
  const [reg, setReg] = useState<{ busy?: boolean; note?: string; warn?: boolean }>({});
  const [sugs, setSugs] = useState<Suggestion[]>([]);
  const [typed, setTyped] = useState("");
  const regSeq = useRef(0);
  const autoDone = useRef(false);
  async function fillFromRegister(ico: string, mode: "empty" | "refresh" | "replace") {
    const seq = ++regSeq.current;
    setReg({ busy: true });
    const j: { firm?: FirmData; reason?: string } = await fetch(withOrg(`/api/aml/program?register=1${ico ? `&ico=${encodeURIComponent(ico)}` : ""}`)).then((x) => x.json()).catch(() => ({ reason: "Register teraz neodpovedá – údaje vyplňte ručne." }));
    if (seq !== regSeq.current) return; // medzitým používateľ vybral inú firmu
    const f = j.firm;
    if (!f) return setReg({ note: `${j.reason || "Údaje sa nepodarilo načítať."}${mode === "empty" ? "" : " Ostatné polia ostali nezmenené, skontrolujte ich."}`, warn: mode !== "empty" });
    setP((x) => {
      // iné IČO v rozpísanom programe sa pri automatickom doplnení nemieša s údajmi z registra
      if (mode === "empty" && x.ico && x.ico.replace(/\D/g, "").padStart(8, "0") !== f.ico) return x;
      const v = (cur: string | undefined, next: string | undefined) => (mode === "replace" ? next || "" : mode === "refresh" ? next || cur : cur || next);
      return { ...x, orgName: v(x.orgName, f.name), ico: v(x.ico, f.ico), address: v(x.address, f.address), statutory: v(x.statutory, f.statutory) };
    });
    setReg({
      note: `Údaje sú doplnené z Registra právnických osôb${f.by === "name" ? ` podľa obchodného mena (${f.name}, IČO ${f.ico})` : ""} – skontrolujte ich a program uložte.${f.statutory ? "" : " Štatutárny orgán register neuvádza, doplňte ho ručne."}${f.terminated ? " Pozor: firma je v registri zaniknutá." : ""}`,
      warn: Boolean(f.terminated),
    });
  }
  useEffect(() => {
    if (!data || autoDone.current) return;
    autoDone.current = true;
    if (!data.program.updatedAt) void fillFromRegister("", "empty");
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const q = typed.trim();
    if (q.length < 2) return setSugs([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) => r.json()).then((j) => setSugs(j.items || [])).catch(() => {}), 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [typed]);
  const pick = (ico: string) => { setTyped(""); setSugs([]); void fillFromRegister(ico, "replace"); };

  // rozpracované AML overenie v tejto karte – návrat bez straty údajov (obnoví ho stránka AML)
  const [amlDraft, setAmlDraft] = useState("");
  useEffect(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem("obozretne:amlDraft") || "null");
      if (d?.sc && Date.now() - d.savedAt < 12 * 3600e3) setAmlDraft(d.sc.profile?.name || d.sc.input?.name || "1");
    } catch {
      /* */
    }
  }, []);

  async function post(body: Record<string, unknown>, ok: string) {
    setErr(""); setMsg("");
    const x = await fetch(withOrg("/api/aml/program"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await x.json().catch(() => ({}));
    if (!x.ok) { setErr(j.error || `Chyba ${x.status}`); return false; }
    setMsg(ok); await load(); return true;
  }
  // štatutári z registra („meno, funkcia; …“) ako ponuka pri určenej osobe, zástupcovi a schválení
  const bodies = (p.statutory || "").split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.lastIndexOf(", "); return i > 0 ? { name: x.slice(0, i), role: x.slice(i + 2), full: x } : { name: x, role: "", full: x }; });
  const setDesignatedName = (v: string) => setP((x) => {
    const b = bodies.find((y) => y.name === v);
    return { ...x, designated: { ...(x.designated || { name: "" }), name: v, ...(b?.role && !x.designated?.role ? { role: b.role } : {}) } };
  });
  const setPerson = (k: "designated" | "deputy", f: "name" | "email" | "role", v: string) => setP((x) => ({ ...x, [k]: { ...(x[k] || { name: "" }), [f]: v } }));
  const field = (label: string, k: keyof ProgramSettings, type = "text", ph = "", list?: string) => (
    <div className="field"><L t={label} /><input type={type} value={(p[k] as string) || ""} placeholder={ph} list={list} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></div>
  );

  if (!me || (!data && !err)) return (<><Header me={me} active="aml" /><main className="wrap"><p className="hint">Načítavam…</p></main></>);
  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml-prog">
        <div className="no-print aml-doc-actions">
          <a href="/app/aml" className="btn ghost">{amlDraft ? `← Späť na rozpracované AML overenie${amlDraft !== "1" ? ` (${amlDraft})` : ""}` : "← AML overenie"}</a>
        </div>
        <h1 style={{ margin: "8px 0 4px" }}>Program, školenia a hlásenia</h1>
        <p className="hint" style={{ marginTop: 0 }}>Povinnosti povinnej osoby podľa § 20 zákona č. 297/2008 Z. z. Text programu vychádza zo šablóny, ktorú pred použitím posúdi advokát.</p>
        {me && !me.addons?.program ? (
          <div className="fsj-box">
            <h3>Doplnok za poplatok</h3>
            <p>
              Program vlastnej činnosti podľa šablóny, určená osoba, evidencia školení a interné hlásenia neobvyklých operácií sú doplnok k balíku.
              Aktivujeme ho po dohode – <a href="/objednat?balik=aml">napíšte nám</a>.
            </p>
          </div>
        ) : err && <div className="err">{err}</div>}
        {msg && <div className="ok-msg">{msg}</div>}

        {data && (
          <>
            <section className="card">
              <h2>1. Program vlastnej činnosti</h2>
              <p className="hint">{data.program.updatedAt ? `Naposledy upravil ${data.program.updatedBy} ${d(data.program.updatedAt)}.` : "Program zatiaľ nie je vyplnený."} {data.program.reviewDate && data.program.reviewDate < new Date().toISOString().slice(0, 10) ? "Termín revízie hodnotenia rizík uplynul." : ""}</p>
              <div className="aml-grid">
                <div className="field">
                  <L t="Obchodné meno povinnej osoby" htmlFor="pvc-name" />
                  <div style={{ position: "relative" }}>
                    <input id="pvc-name" value={p.orgName || ""} placeholder={me.orgName || ""} autoComplete="off" onChange={(e) => { setP({ ...p, orgName: e.target.value }); setTyped(e.target.value); }} onBlur={() => setTimeout(() => setTyped(""), 150)} />
                    {typed && sugs.length > 0 && (
                      <ul className="suggest" role="listbox">
                        {sugs.map((x) => (
                          <li key={x.ico}>
                            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x.ico)}>
                              <span className={`sg-dot${x.terminated ? " off" : ""}`} />
                              <span className="sg-main"><span className="sg-name">{x.name}</span><span className="sg-meta">IČO {x.ico}</span></span>
                              <span className="sg-town">{x.town || ""}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <div className="field">
                  <L t="IČO" htmlFor="pvc-ico" />
                  <input id="pvc-ico" value={p.ico || ""} inputMode="numeric" onChange={(e) => { const v = e.target.value; setP({ ...p, ico: v }); if (v.replace(/\s/g, "").match(/^\d{8}$/)) pick(v.replace(/\s/g, "")); }} />
                </div>
                {field("Sídlo", "address")}
                {field("Štatutárny orgán (zodpovedá za program)", "statutory")}
              </div>
              <p className="hint" role="status" style={{ marginTop: 0, ...(reg.warn ? { color: "var(--warn)" } : {}) }}>
                {reg.busy ? "Načítavam údaje firmy z registra…" : reg.note || "Stačí zadať IČO alebo vybrať firmu podľa názvu – sídlo a štatutárny orgán sa doplnia z registra."}{" "}
                {!reg.busy && <button type="button" className="linkbtn" onClick={() => fillFromRegister((p.ico || "").replace(/\D/g, ""), "refresh")}>Načítať z registra</button>}
              </p>
              <div className="field"><L t="Odvetvie – podľa neho program doplní typické neobvyklé operácie a rizikové faktory" />
                <div className="noo-forms">{SECTOR_KEYS.map((k) => (
                  <label key={k} className="check-row"><input type="checkbox" checked={(p.sectors || []).includes(k)} onChange={(e) => setP({ ...p, sectors: e.target.checked ? [...(p.sectors || []), k] : (p.sectors || []).filter((x) => x !== k) })} /><span>{nb(SECTORS[k].label)} <span className="src">{nb(SECTORS[k].ref)}</span></span></label>
                ))}</div>
              </div>
              <datalist id="pvc-bodies">{bodies.map((b) => <option key={b.full} value={b.name}>{b.role}</option>)}</datalist>
              <datalist id="pvc-approvers">{bodies.map((b) => <option key={b.full} value={b.full} />)}</datalist>
              <div className="field"><L t="Činnosť, pri ktorej je firma povinnou osobou (§ 5)" /><textarea value={p.activity || ""} onChange={(e) => setP({ ...p, activity: e.target.value })} placeholder="napr. poskytovanie právnych služieb pri prevodoch nehnuteľností a obchodných podielov" /></div>
              <div className="aml-grid">
                <div className="field"><L t="Určená osoba – meno" /><input value={p.designated?.name || ""} list="pvc-bodies" autoComplete="off" placeholder={bodies[0] ? `napr. ${bodies[0].name}` : "konateľ alebo vedúci zamestnanec"} onChange={(e) => setDesignatedName(e.target.value)} /></div>
                <div className="field"><L t="Určená osoba – e-mail (prihlásenie)" /><input type="email" value={p.designated?.email || ""} onChange={(e) => setPerson("designated", "email", e.target.value)} /></div>
                <div className="field"><L t="Určená osoba – funkcia a kontakt" /><input value={p.designated?.role || ""} onChange={(e) => setPerson("designated", "role", e.target.value)} /></div>
                <div className="field"><L t="Zástupca – meno" /><input value={p.deputy?.name || ""} list="pvc-bodies" autoComplete="off" onChange={(e) => setPerson("deputy", "name", e.target.value)} /></div>
                <div className="field"><L t="Zástupca – e-mail" /><input type="email" value={p.deputy?.email || ""} onChange={(e) => setPerson("deputy", "email", e.target.value)} /></div>
                <div className="field"><L t="Lektor odbornej prípravy" /><input value={p.trainer || ""} onChange={(e) => setP({ ...p, trainer: e.target.value })} /></div>
              </div>
              <div className="aml-grid">
                <div className="field"><L t="Celkové riziko činnosti (hodnotenie rizík § 20a)" />
                  <select value={p.riskLevel || ""} onChange={(e) => setP({ ...p, riskLevel: (e.target.value || undefined) as ProgramSettings["riskLevel"] })}>
                    <option value="">– nevyplnené –</option><option value="low">nízke</option><option value="medium">stredné</option><option value="high">vysoké</option>
                  </select>
                </div>
                {field("Ďalšia revízia hodnotenia rizík", "reviewDate", "date")}
                {field("Verzia programu", "version", "text", "1.0")}
                {field("Účinnosť od", "effectiveFrom", "date")}
                {field("Schválil (meno, funkcia)", "approvedBy", "text", bodies[0] ? `napr. ${bodies[0].full}` : "", "pvc-approvers")}
                {field("Dátum schválenia", "approvedAt", "date")}
              </div>
              <div className="field"><L t="Odôvodnenie hodnotenia rizík" /><textarea value={p.riskNote || ""} onChange={(e) => setP({ ...p, riskNote: e.target.value })} /></div>
              <div className="aml-grid">
                {field("Registrácia v goAML (§ 21 ods. 2) – dátum", "goamlRegistered", "date")}
                {field("Posledná kontrola plnenia programu", "lastControl", "date")}
              </div>
              <div className="field"><L t="Vlastné príklady neobvyklých operácií (každý na nový riadok, nepovinné)" /><textarea value={p.customNoo || ""} onChange={(e) => setP({ ...p, customNoo: e.target.value })} placeholder="napr. klient platí faktúry za služby z účtu inej firmy" /></div>
              <div className="field"><L t="Vlastné rizikové faktory (každý na nový riadok, nepovinné)" /><textarea value={p.customRisks || ""} onChange={(e) => setP({ ...p, customRisks: e.target.value })} placeholder="napr. väčšina klientov je zo zahraničia" /></div>
              <div className="field"><L t="Miesto a spôsob uchovávania údajov" /><input value={p.storage || ""} placeholder="aplikácia Obozretne (záznamy AML s prílohami a odtlačkom); listinné doklady v sídle" onChange={(e) => setP({ ...p, storage: e.target.value })} /></div>
              {(() => { const g = programGaps(p); return g.length ? <p className="hint" style={{ color: "var(--warn)" }}>Na doplnenie: {g.join(", ")}.</p> : <p className="hint">Program má vyplnené všetky údaje – po uložení ho vytlačte a dajte schváliť štatutárovi.</p>; })()}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn" onClick={() => post({ action: "program", program: p }, "Program je uložený.")}>Uložiť program</button>
                <a className="btn ghost" href="/app/aml/program/pvc">Vytlačiť program vlastnej činnosti</a>
              </div>
            </section>

            <section className="card">
              <h2>2. Odborná príprava zamestnancov</h2>
              <p className={data.training.due ? "err" : "hint"}>
                {data.training.last ? `Posledná odborná príprava ${d(data.training.last)}; ďalšia najneskôr ${d(data.training.dueDate)}.` : "Zatiaľ nie je zaznamenaná žiadna odborná príprava."}
                {data.training.due ? " Ročná odborná príprava je po termíne – naplánujte ju." : ""} Zamestnanci v styku s klientmi ju absolvujú pred zaradením na prácu a najmenej raz za kalendárny rok.
              </p>
              {data.trainings.length > 0 && (
                <table className="mini"><thead><tr><th>Dátum</th><th>Druh</th><th>Lektor</th><th>Účastníci</th><th /></tr></thead><tbody>
                  {data.trainings.map((t) => <tr key={t.id}><td>{d(t.date)}</td><td>{TRAINING_KIND[t.kind]}</td><td>{t.lecturer}</td><td>{t.participants.length}</td><td><a href={`/app/aml/program/skolenie/${t.id}`}>Záznam na tlač</a></td></tr>)}
                </tbody></table>
              )}
              <h3 style={{ marginTop: 16 }}>Zapísať odbornú prípravu</h3>
              <div className="aml-grid">
                <div className="field"><L t="Dátum" /><input type="date" value={tr.date} onChange={(e) => setTr({ ...tr, date: e.target.value })} /></div>
                <div className="field"><L t="Druh" /><select value={tr.kind} onChange={(e) => setTr({ ...tr, kind: e.target.value })}>{Object.entries(TRAINING_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="field"><L t="Lektor" /><input value={tr.lecturer} placeholder={p.trainer || ""} onChange={(e) => setTr({ ...tr, lecturer: e.target.value })} /></div>
                <div className="field"><L t="Miesto konania" /><input value={tr.place} placeholder={p.address ? `sídlo – ${p.address}` : "sídlo firmy / online"} onChange={(e) => setTr({ ...tr, place: e.target.value })} /></div>
                <div className="field"><L t="Trvanie (min)" /><input type="number" value={tr.durationMin} onChange={(e) => setTr({ ...tr, durationMin: e.target.value })} /></div>
              </div>
              <div className="field"><L t="Obsah" /><input value={tr.topics} onChange={(e) => setTr({ ...tr, topics: e.target.value })} /></div>
              <div className="field"><L t="Účastníci – jeden na riadok: meno; funkcia; výsledok testu" /><textarea value={tr.participants} placeholder={"Mária Nováková; asistentka; 90 %\nPeter Malý; advokátsky koncipient; 85 %"} onChange={(e) => setTr({ ...tr, participants: e.target.value })} /></div>
              <button className="btn" onClick={async () => {
                const participants = tr.participants.split("\n").map((l) => l.split(";").map((x) => x.trim())).filter((x) => x[0]).map(([name, role, result]) => ({ name, role, result }));
                if (await post({ action: "training", training: { ...tr, lecturer: tr.lecturer || p.trainer, place: tr.place || (p.address ? `sídlo – ${p.address}` : ""), participants } }, "Odborná príprava je zapísaná.")) setTr((x) => ({ ...x, participants: "" }));
              }}>Zapísať</button>
            </section>

            <section className="card">
              <h2>3. Interné hlásenia neobvyklých obchodných operácií</h2>
              <p className="hint">
                {data.program.designated ? <>Hlásenie dostane určená osoba <b>{data.program.designated.name}</b>{data.program.deputy ? <> (zástupca {data.program.deputy.name})</> : null}. </> : <><b>Najprv v programe nastavte určenú osobu</b> – inak hlásenie nikto neposúdi. </>}
                Hlásenia vidí len oznamovateľ a určená osoba. Klienta ani tretie osoby o hlásení neinformujte (§ 18).
                {data.noo.designated ? ` Ste určená osoba – vidíte všetky hlásenia (${data.noo.total}).` : ""}
              </p>
              {data.noo.items.length > 0 && (
                <table className="mini"><thead><tr><th>Číslo</th><th>Podané</th><th>Klient</th><th>Oznamovateľ</th><th>Stav</th><th /></tr></thead><tbody>
                  {data.noo.items.map((r) => (
                    <tr key={r.id}>
                      <td>{r.id}</td><td>{d(r.createdAt)}</td><td>{r.client}</td><td>{r.reporter.name}</td>
                      <td>{r.decision ? (r.decision.verdict === "report" ? `nahlásiť FSJ (${d(r.decision.at)})` : `nenahlásiť (${d(r.decision.at)})`) : "čaká na určenú osobu"}</td>
                      <td><a href={`/app/aml/program/noo/${r.id}`}>Detail / tlač</a></td>
                    </tr>
                  ))}
                </tbody></table>
              )}
              {data.noo.designated && data.noo.items.filter((r) => !r.decision).map((r) => {
                const v = dec[r.id] || { verdict: "", reason: "", delayed: "", fsjSentAt: "", fsjRef: "", nextSteps: "" };
                const set = (k: keyof typeof v, val: string) => setDec((x) => ({ ...x, [r.id]: { ...v, [k]: val } }));
                return (
                  <div key={r.id} className="card inner">
                    <h3>Rozhodnutie k {r.id} – {r.client}</h3>
                    <p className="hint">{r.deal} · {EXEC[r.executed]} · {r.forms.map((i) => NOO_FORMS[i]).join("; ")}{r.suspicion ? ` · ${r.suspicion}` : ""}</p>
                    <div className="aml-grid">
                      <div className="field"><L t="Rozhodnutie" /><select value={v.verdict} onChange={(e) => set("verdict", e.target.value)}><option value="">– vyberte –</option><option value="report">nahlásiť FSJ</option><option value="no_report">nenahlásiť</option></select></div>
                      <div className="field"><L t="Zdržanie operácie (od – do)" /><input value={v.delayed} onChange={(e) => set("delayed", e.target.value)} /></div>
                      <div className="field"><L t="Odoslané FSJ dňa" /><input type="date" value={v.fsjSentAt} onChange={(e) => set("fsjSentAt", e.target.value)} /></div>
                      <div className="field"><L t="Číslo podania" /><input value={v.fsjRef} onChange={(e) => set("fsjRef", e.target.value)} /></div>
                    </div>
                    <div className="field"><L t="Odôvodnenie" /><textarea value={v.reason} onChange={(e) => set("reason", e.target.value)} /></div>
                    <div className="field"><L t="Ďalšie kroky" /><input value={v.nextSteps} placeholder="napr. ukončenie vzťahu, zvýšená starostlivosť" onChange={(e) => set("nextSteps", e.target.value)} /></div>
                    <button className="btn" onClick={() => post({ action: "decide", id: r.id, decision: v }, "Rozhodnutie je zapísané.")}>Zapísať rozhodnutie</button>
                  </div>
                );
              })}
              <h3 style={{ marginTop: 16 }}>Podať interné hlásenie</h3>
              <div className="aml-grid">
                <div className="field"><L t="Klient (meno / obchodné meno)" /><input value={noo.client} onChange={(e) => setNoo({ ...noo, client: e.target.value })} /></div>
                <div className="field"><L t="IČO alebo dátum narodenia" /><input value={noo.clientId} onChange={(e) => setNoo({ ...noo, clientId: e.target.value })} /></div>
                <div className="field"><L t="Obchod bol" /><select value={noo.executed} onChange={(e) => setNoo({ ...noo, executed: e.target.value })}>{Object.entries(EXEC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="field"><L t="Číslo záznamu AML (nepovinné)" /><input value={noo.recordId} placeholder="AML-…" onChange={(e) => setNoo({ ...noo, recordId: e.target.value })} /></div>
              </div>
              <div className="field"><L t="Obchod (predmet, hodnota, mena, spôsob platby, dátum)" /><textarea value={noo.deal} onChange={(e) => setNoo({ ...noo, deal: e.target.value })} /></div>
              <div className="field"><L t="Čo vzbudilo podozrenie" />
                <div className="noo-forms">{NOO_FORMS.map((f, i) => (
                  <label key={i} className="check-row"><input type="checkbox" checked={noo.forms.includes(i)} onChange={(e) => setNoo({ ...noo, forms: e.target.checked ? [...noo.forms, i] : noo.forms.filter((x) => x !== i) })} /><span>{f}</span></label>
                ))}</div>
                <textarea value={noo.suspicion} placeholder="Okolnosti, ktoré vzbudili podozrenie" onChange={(e) => setNoo({ ...noo, suspicion: e.target.value })} />
              </div>
              <div className="field"><L t="Prílohy (doklady, záznam AML, protokol preverenia)" /><input value={noo.attachments} onChange={(e) => setNoo({ ...noo, attachments: e.target.value })} /></div>
              <button className="btn" onClick={async () => { if (await post({ action: "noo", noo }, "Hlásenie je podané určenej osobe.")) setNoo({ client: "", clientId: "", deal: "", forms: [], suspicion: "", executed: "ongoing", attachments: "", recordId: "" }); }}>Podať hlásenie určenej osobe</button>
              <div className="fsj-box">
                <h3>Kto a kam hlási Finančnej spravodajskej jednotke (FSJ)</h3>
                <ol>
                  <li>
                    <b>Zamestnanec</b> podozrivý obchod nahlási tu – <b>určenej osobe</b> vo vašej firme. Sám FSJ nekontaktuje a klientovi nič nehovorí.
                  </li>
                  <li>
                    <b>Určená osoba</b> rozhodne, či ide o neobvyklú obchodnú operáciu. Ak áno, podá hlásenie <b>bez zbytočného odkladu</b> – hneď,
                    ako ju zistí, nie súhrnne za štvrťrok. Rozhodnutie (aj „nehlásiť“ s odôvodnením) zapíše vyššie.
                  </li>
                  <li>
                    <b>Kam:</b> elektronicky cez informačný systém <b>goAML</b> Finančnej spravodajskej jednotky (Národná kriminálna agentúra, Prezídium Policajného
                    zboru) – <a href="https://www.minv.sk/?IS_goAML" target="_blank" rel="noreferrer">minv.sk › IS goAML ↗</a>. Firma musí byť v goAML
                    <b> zaregistrovaná</b> (do 30 dní odo dňa, keď sa stala povinnou osobou) – registráciu nenechávajte na chvíľu, keď treba hlásiť.
                  </li>
                  <li>
                    <b>Kontakt FSJ:</b> Pribinova 2, 812 72 Bratislava · tel. 09610 51402 · <a href="mailto:sjfpsek@minv.sk">sjfpsek@minv.sk</a>.
                  </li>
                </ol>
                <p>
                  <b>Kým FSJ nedostane hlásenie, obchod nevykonajte</b> (odloženie neobvyklej operácie, § 16) – ak to nie je možné alebo by to zmarilo
                  vyšetrenie, nahláste ho hneď po vykonaní. <b>Klientovi ani nikomu mimo firmy nesmiete povedať</b>, že ste ho nahlásili alebo
                  že sa to zvažuje (§ 18). V hlásení FSJ sa neuvádza meno zamestnanca, ktorý podozrenie zistil.
                </p>
              </div>
            </section>
            <p className="hint">Celkové riziko činnosti: {p.riskLevel ? RISK[p.riskLevel] : "nevyplnené"}.</p>
          </>
        )}
      </main>
    </>
  );
}
