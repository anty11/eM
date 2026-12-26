"use client";

import { useCallback, useEffect, useState } from "react";
import { withOrg } from "./org";

type Row = { token: string; label?: string; email?: string; createdAt: string; createdBy: string; expiresAt: string; status: "open" | "submitted" | "used" | "expired"; recordId?: string; submittedAt?: string; client?: string };
const ST: Record<Row["status"], [string, string]> = {
  open: ["čaká na klienta", "s-manual"],
  submitted: ["vyplnený – preveriť", "s-info"],
  used: ["v AML zázname", "s-ok"],
  expired: ["platnosť uplynula", "s-critical"],
};
const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");

/** AML → Dotazník klienta vopred: odkaz pre klienta, prehľad stavov, spustenie preverenia z vyplneného dotazníka. */
export default function IntakePanel({ canCreate }: { canCreate: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [label, setLabel] = useState("");
  const [email, setEmail] = useState("");
  const [made, setMade] = useState<{ link: string; mailed: boolean } | null>(null);
  const [err, setErr] = useState("");
  const [all, setAll] = useState(false);

  const load = useCallback(() => fetch(withOrg("/api/aml/intake")).then((r) => r.json()).then((j) => Array.isArray(j) && setRows(j)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const r = await fetch(withOrg("/api/aml/intake"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label, email }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || `Chyba ${r.status}`);
    setMade({ link: j.link, mailed: j.mailed });
    setLabel("");
    setEmail("");
    load();
  }

  const shown = all ? rows : rows.filter((r) => r.status === "open" || r.status === "submitted").slice(0, 8);
  return (
    <div className="card">
      <h2>Dotazník klienta vopred</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Pošlite klientovi odkaz – sám vyplní identifikáciu, konečných užívateľov výhod, účel spolupráce, pôvod prostriedkov a vyhlásenia (PEP, vlastné meno)
        a potvrdí ich. Vy potom jedným klikom spustíte preverenie s predvyplnenými údajmi a dotazník sa uloží k AML záznamu. Odkaz platí 14 dní.
      </p>
      {canCreate && (
        <form className="n-row intake-new" onSubmit={create}>
          <div className="field" style={{ flex: "2 1 220px", margin: 0 }}><label htmlFor="in-l">Pre koho (len pre vás)</label><input id="in-l" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="napr. Novák – kúpa bytu" /></div>
          <div className="field" style={{ flex: "2 1 220px", margin: 0 }}><label htmlFor="in-e">E-mail klienta (nepovinné)</label><input id="in-e" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <button className="btn" style={{ alignSelf: "flex-end" }}>Vytvoriť odkaz</button>
        </form>
      )}
      {err && <div className="err">{err}</div>}
      {made && (
        <div className="okmsg" style={{ marginTop: 12 }}>
          {made.mailed ? "Odkaz sme klientovi poslali e-mailom. " : "Odkaz pošlite klientovi: "}
          <code style={{ wordBreak: "break-all" }}>{made.link}</code>{" "}
          <button type="button" className="linkbtn" onClick={() => navigator.clipboard?.writeText(made.link)}>Kopírovať</button>
        </div>
      )}
      {shown.length > 0 && (
        <div className="tbl-wrap" style={{ marginTop: 12 }}>
          <table className="tbl">
            <thead><tr><th>Klient</th><th>Stav</th><th>Vytvorené</th><th></th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.token}>
                  <td>{r.client && <div style={{ fontWeight: 600 }}>{r.client}</div>}{r.label || (!r.client ? "–" : "")}{r.email && <div className="src">{r.email}</div>}</td>
                  <td><span className={`pill ${ST[r.status][1]}`}>{ST[r.status][0]}</span>{r.submittedAt && <div className="src">vyplnený {d(r.submittedAt)}</div>}{r.status === "open" && <div className="src">platí do {d(r.expiresAt)}</div>}</td>
                  <td className="src">{d(r.createdAt)} · {r.createdBy}</td>
                  <td>
                    <div className="row-actions">
                      {r.status === "submitted" && canCreate && <a className="mbtn" href={`/app/aml?intake=${r.token}`}>Začať preverenie</a>}
                      {r.status === "used" && r.recordId && <a className="mbtn" href={`/app/aml/zaznam/${r.recordId}`}>Záznam</a>}
                      {r.status === "open" && <button type="button" className="mbtn" onClick={() => navigator.clipboard?.writeText(`${location.origin}/dotaznik/${r.token}`)}>Kopírovať odkaz</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > shown.length || all ? <button type="button" className="linkbtn" style={{ marginTop: 8 }} onClick={() => setAll(!all)}>{all ? "Zobraziť len aktuálne" : `Zobraziť všetky (${rows.length})`}</button> : null}
    </div>
  );
}
