"use client";

import { useEffect, useState } from "react";
import FirmFields, { bodiesOf } from "../../components/FirmFields";
import Header, { useMe } from "../../components/Header";
import { usePrintGate } from "../../components/PrintGate";
import { selectedOrg, withOrg } from "../../components/org";
import { POLICY_CONFIRM_TEXT, POLICY_PRICE, REPEAT_MONTHS, policyDoc, policyGaps, type PolicySettings } from "@/lib/policy-text";
import { L } from "./help";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "–");

/**
 * Smernica o preverovaní obchodných partnerov: hore údaje firmy (predvyplnené z registra), pod nimi hotový text, ktorý sa vytlačí.
 * V Balíku Pro, Premium a na mieru v cene, inak doplnok za 49 € jednorazovo. Znenie: lib/policy-text.ts.
 */
export default function PolicyPage() {
  const me = useMe();
  const [p, setP] = useState<PolicySettings>({});
  const [amount, setAmount] = useState("");
  const [saved, setSaved] = useState<PolicySettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const needOrg = me?.role === "admin" && !selectedOrg();
  const open = Boolean(me?.addons?.policy) && !needOrg;
  const gate = usePrintGate({ endpoint: "/api/policy", text: POLICY_CONFIRM_TEXT, what: "Smernica", blocked: !saved?.updatedAt || dirty ? "Najprv smernicu uložte." : undefined });

  useEffect(() => {
    if (!open) return;
    fetch(withOrg("/api/policy"))
      .then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); const v: PolicySettings = j.policy || {}; setSaved(v); setP(v); setAmount(v.minAmount === undefined ? "" : String(v.minAmount)); gate.setConfirmed(Boolean(j.confirmed)); })
      .catch((e) => setErr(e.message));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (f: (x: PolicySettings) => PolicySettings) => { setP(f); setDirty(true); setMsg(""); };
  const text = (label: string, k: "checkers" | "deciders" | "responsible" | "city" | "version", ph = "", list?: string) => (
    <div className="field"><L t={label} htmlFor={`pol-${k}`} /><input id={`pol-${k}`} value={p[k] || ""} placeholder={ph} list={list} autoComplete="off" onChange={(e) => { const v = e.target.value; set((x) => ({ ...x, [k]: v })); }} /></div>
  );
  const date = (label: string, k: "effectiveFrom" | "signedAt") => (
    <div className="field"><L t={label} htmlFor={`pol-${k}`} /><input id={`pol-${k}`} type="date" value={p[k] || ""} onChange={(e) => { const v = e.target.value; set((x) => ({ ...x, [k]: v })); }} /></div>
  );
  async function save() {
    setErr(""); setMsg(""); setBusy(true);
    try {
      const x = await fetch(withOrg("/api/policy"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "save", policy: { ...p, minAmount: amount } }) });
      const j = await x.json().catch(() => ({}));
      if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`);
      setSaved(j); setP(j); setAmount(j.minAmount === undefined ? "" : String(j.minAmount)); setDirty(false); setMsg("Smernica je uložená. Skontrolujte text nižšie a vytlačte ho.");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const num = amount.replace(/[\s\u00a0]/g, "").replace(",", ".");
  const live: PolicySettings = { ...p, minAmount: num !== "" && Number.isFinite(Number(num)) ? Number(num) : undefined };
  const doc = policyDoc(live);
  const gaps = policyGaps(live);
  const names = bodiesOf(p.statutory);

  return (
    <>
      <Header me={me} active="check" />
      <main className={`wrap aml-doc pvc-doc pol-doc${open && gate.locked ? " pvc-locked" : ""}`}>
        <div className="no-print aml-doc-actions"><a href="/app" className="btn ghost">← Preverenie partnera</a></div>
        <div className="no-print">
          <h1 style={{ margin: "8px 0 4px" }}>Smernica o preverovaní partnerov</h1>
          <p className="hint" style={{ marginTop: 0 }}>Interné rozhodnutie a pravidlá, podľa ktorých firma preveruje dodávateľov aj odberateľov. Text je vzor; jeho posúdenie, prispôsobenie a použitie je na zvážení spoločnosti.</p>
          {needOrg && <div className="err">Ako správca platformy najprv v hornej lište zvoľte firmu.</div>}
          {me && !needOrg && !me.addons?.policy && (
            <div className="fsj-box">
              <h3>V cene Balíka Pro a Premium, inak {POLICY_PRICE}&nbsp;€ jednorazovo</h3>
              <p>Vyplníte niekoľko údajov, firmu a štatutárov doplníme z registra a hotovú smernicu vytlačíte na podpis – aj s prílohou pre zamestnancov. Cena je bez DPH.</p>
              <p style={{ marginBottom: 0 }}><a className="btn" href="/objednat?plan=smernica">Objednať smernicu</a></p>
            </div>
          )}
          {err && <div className="err">{err}</div>}
          {msg && <div className="ok-msg">{msg}</div>}
        </div>

        {open && saved && (
          <>
            <section className="card no-print">
              <h2>1. Údaje firmy</h2>
              {saved.updatedAt && <p className="hint">Naposledy upravil {saved.updatedBy} {d(saved.updatedAt)}.</p>}
              <FirmFields value={p} onChange={(f) => set((x) => ({ ...x, ...f(x) }))} endpoint="/api/policy" auto={!saved.updatedAt} noun="smernicu" placeholder={me?.orgName || ""} L={L}
                labels={{ name: "Obchodné meno", ico: "IČO", address: "Sídlo alebo miesto podnikania", statutory: "Kto smernicu podpisuje (meno, funkcia)" }}
                onFirm={(f, mode) => set((x) => ({ ...x, acting: f.acting || (mode === "replace" ? undefined : x.acting), ...(f.sole === undefined || (mode === "empty" && x.form) ? {} : { form: f.sole ? "sole" : "company" }) }))} />
              {p.acting && <p className="hint pol-acting"><b>Spôsob konania podľa obchodného registra:</b> {p.acting}</p>}
              <div className="aml-grid">
                <div className="field"><L t="Právna forma" htmlFor="pol-form" />
                  <select id="pol-form" value={p.form || "company"} onChange={(e) => { const v = e.target.value as "company" | "sole"; set((x) => ({ ...x, form: v })); }}>
                    <option value="company">spoločnosť (s.r.o., a.s. a iné)</option><option value="sole">živnostník alebo iný podnikateľ – fyzická osoba</option>
                  </select>
                </div>
                {p.form === "sole" && <label className="check-row pol-emp"><input type="checkbox" checked={Boolean(p.employees)} onChange={(e) => { const v = e.target.checked; set((x) => ({ ...x, employees: v })); }} /><span>Mám zamestnancov – pridať prílohu s podpismi</span></label>}
              </div>

              <h2 style={{ marginTop: 20 }}>2. Pravidlá</h2>
              <datalist id="pol-names">{names.map((b) => <option key={b.full} value={b.full} />)}</datalist>
              <div className="aml-grid">
                {text("Kto preveruje partnerov", "checkers", "napr. asistentka, nákupca", "pol-names")}
                {text("Kto rozhoduje o obchodoch", "deciders", names[0] ? `napr. ${names[0].full}` : "napr. vedúci nákupu, konateľ", "pol-names")}
                {text("Kto zodpovedá za dodržiavanie", "responsible", names[0] ? `napr. ${names[0].full}` : "meno, funkcia", "pol-names")}
                <div className="field"><L t="Preverovať od hodnoty obchodu (€ bez DPH)" htmlFor="pol-amount" /><input id="pol-amount" inputMode="decimal" value={amount} placeholder="napr. 1000; každý obchod = 0" onChange={(e) => { setAmount(e.target.value); setDirty(true); setMsg(""); }} /></div>
                <div className="field"><L t="Stálych partnerov preveriť znova" htmlFor="pol-repeat" />
                  <select id="pol-repeat" value={p.repeatMonths || ""} onChange={(e) => { const v = Number(e.target.value) || undefined; set((x) => ({ ...x, repeatMonths: v })); }}>
                    <option value="">– vyberte –</option>{REPEAT_MONTHS.map((m) => <option key={m} value={m}>{m === 3 ? "každé 3 mesiace" : `každých ${m} mesiacov`}</option>)}
                  </select>
                </div>
                {date("Účinnosť od", "effectiveFrom")}
                {text("Miesto podpisu", "city", "napr. Bratislava")}
                {date("Dátum podpisu", "signedAt")}
                {text("Verzia", "version", "1.0")}
              </div>
              {gaps.length > 0 && <p className="hint" style={{ color: "var(--warn)" }}>Na doplnenie: {gaps.join(", ")}. V texte je namiesto toho čiara.</p>}
              <button className="btn" onClick={save} disabled={busy}>{busy ? "Ukladám…" : "Uložiť smernicu"}</button>
            </section>

            <div className="no-print aml-doc-actions" style={{ alignItems: "center" }}>
              <h2 style={{ margin: 0 }}>3. Hotová smernica</h2>
              {gate.button}
            </div>
            {dirty && <p className="no-print hint" style={{ color: "var(--warn)" }}>Máte neuložené zmeny – pred vytlačením smernicu uložte.</p>}
            {gate.box}

            <section className="card pol-paper">
              <h1>Smernica o preverovaní obchodných partnerov</h1>
              {p.version && <p className="src">verzia {p.version}</p>}
              <h2>{doc.decision.title}</h2>
              <p>{doc.decision.intro}</p>
              <ul>{doc.decision.items.map((t) => <li key={t}>{t}</li>)}</ul>
              {doc.decision.signing && <p>{doc.decision.signing}</p>}
              <p>{doc.decision.place}</p>
              <div className="pol-signs">{doc.decision.signers.map((t, i) => <div key={i}><span className="pol-line" /><span>{/^_+$/.test(t) ? "meno, funkcia a podpis" : t}</span></div>)}</div>
              {doc.articles.map((a, i) => (
                <div key={a.title} className="pol-art">
                  <h2>Článok {i + 1} – {a.title}</h2>
                  {a.items.length > 1 ? <ol>{a.items.map((t) => <li key={t}>{t}</li>)}</ol> : <p>{a.items[0]}</p>}
                </div>
              ))}
            </section>
            {doc.annex && (
              <section className="card pol-paper pvc-annex">
                <h2>{doc.annex.title}</h2>
                <p>{doc.annex.text}</p>
                <table className="mini pvc-table pvc-sign">
                  <thead><tr><th>Meno a priezvisko</th><th>Funkcia</th><th>Dátum</th><th>Podpis</th></tr></thead>
                  <tbody>{Array.from({ length: 8 }, (_, i) => <tr key={i}><td>&nbsp;</td><td /><td /><td /></tr>)}</tbody>
                </table>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
