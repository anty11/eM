"use client";

import { useCallback, useEffect, useState } from "react";

type Role = "spravca" | "preverovatel" | "citatel";
interface U { email: string; name?: string; status: "active" | "invited" | "disabled"; orgRole?: Role; twoFactor: boolean; lastLoginAt?: string; inviteExpires?: string }
interface Added { email: string; result: "created" | "exists" | "invalid"; code?: string; mailed?: boolean }

export const ROLE_LABEL: Record<Role, string> = { spravca: "Správca firmy", preverovatel: "Preverovateľ", citatel: "Len na čítanie" };
const ROLE_HINT: Record<Role, string> = {
  spravca: "pridáva kolegov, mení roly, preveruje",
  preverovatel: "preveruje partnerov a vedie AML záznamy",
  citatel: "vidí preverenia, protokoly a archív, nespúšťa preverenia",
};
const STATUS = { active: "Aktívny", invited: "Čaká na nastavenie hesla", disabled: "Zablokovaný" };
const dt = (s?: string) => (s ? new Date(s).toLocaleString("sk-SK", { dateStyle: "short", timeStyle: "short" }) : "–");

/** Môj účet → Tím firmy. Vidí ho každý používateľ firmy, meniť ho smie len správca firmy. */
export default function TeamPanel({ meEmail, manager }: { meEmail: string; manager: boolean }) {
  const [data, setData] = useState<{ users: U[]; seats: number; used: number } | null>(null);
  const [emails, setEmails] = useState("");
  const [role, setRole] = useState<Role>("preverovatel");
  const [codes, setCodes] = useState<Added[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => fetch("/api/team").then((r) => r.json()).then((j) => (j.users ? setData(j) : setErr(j.error))).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  async function api(method: string, body: object) {
    setErr(null);
    const r = await fetch("/api/team", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error || `Chyba ${r.status}`); return null; }
    load();
    return j;
  }

  async function act(u: U, action: string, extra: object = {}) {
    if (action === "reset" && !confirm(`Poslať ${u.email} nový jednorazový kód? Súčasné heslo prestane platiť.`)) return;
    if (action === "2fa_off" && !confirm(`Vypnúť dvojstupňové overenie pre ${u.email}? Použite len keď kolega stratil telefón.`)) return;
    const j = await api("PATCH", { email: u.email, action, ...extra });
    if (j && action === "reset") setCodes([{ email: u.email, result: "created", code: j.code, mailed: j.mailed }]);
  }

  if (!data) return err ? <div className="card"><h2>Tím</h2><div className="err">{err}</div></div> : null;
  const login = typeof location !== "undefined" ? `${location.origin}/login?mode=code` : "/login?mode=code";
  const shown = codes?.filter((c) => c.code) || [];

  return (
    <section className="card">
      <h2>Tím ({data.used} z {data.seats} miest)</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        {manager ? "Ako správca firmy pridávate kolegov a určujete im roly. Počet miest je daný balíkom – miesto uvoľníte zablokovaním účtu." : "Kolegov pridáva a roly mení správca vašej firmy."}
      </p>
      {err && <div className="err">{err}</div>}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Používateľ</th><th>Rola</th><th>Stav</th><th>Posledné prihlásenie</th>{manager && <th></th>}</tr></thead>
          <tbody>
            {data.users.map((u) => {
              const self = u.email === meEmail;
              return (
                <tr key={u.email}>
                  <td>{u.name && <div style={{ fontWeight: 600 }}>{u.name}</div>}{u.email}{self && <span className="src"> (vy)</span>}</td>
                  <td>
                    {manager ? (
                      <select value={u.orgRole || "preverovatel"} onChange={(e) => act(u, "role", { role: e.target.value })} title={ROLE_HINT[u.orgRole || "preverovatel"]}>
                        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                      </select>
                    ) : ROLE_LABEL[u.orgRole || "preverovatel"]}
                  </td>
                  <td>
                    <span className={`pill ${u.status === "active" ? "s-ok" : u.status === "invited" ? "s-manual" : "s-critical"}`}>{STATUS[u.status]}</span>
                    {u.twoFactor && <span className="pill s-info" style={{ marginLeft: 6 }}>2FA</span>}
                    {u.status === "invited" && u.inviteExpires && <div className="src">kód platí do {dt(u.inviteExpires)}</div>}
                  </td>
                  <td>{dt(u.lastLoginAt)}</td>
                  {manager && (
                    <td>
                      {!self && (
                        <div className="row-actions">
                          <button className="mbtn" onClick={() => act(u, "reset")}>Nový kód</button>
                          <button className="mbtn" onClick={() => act(u, u.status === "disabled" ? "enable" : "disable")}>{u.status === "disabled" ? "Odblokovať" : "Zablokovať"}</button>
                          {u.twoFactor && <button className="mbtn" onClick={() => act(u, "2fa_off")}>Vypnúť 2FA</button>}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {manager && (
        <form style={{ marginTop: 16 }} onSubmit={async (e) => { e.preventDefault(); const j = await api("POST", { emails, role }); if (j) { setCodes(j.results); setEmails(""); } }}>
          <div className="field">
            <label htmlFor="team-em">Pridať kolegov – e-maily oddelené čiarkou alebo novým riadkom</label>
            <textarea id="team-em" rows={3} placeholder={"jana.novakova@firma.sk\npeter.horvath@firma.sk"} value={emails} onChange={(e) => setEmails(e.target.value)} />
          </div>
          <div className="toolbar" style={{ marginTop: 0, alignItems: "center" }}>
            <select value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Rola nových kolegov">
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]} – {ROLE_HINT[r]}</option>)}
            </select>
            <button className="btn" disabled={!emails.trim()}>Pridať</button>
          </div>
        </form>
      )}

      {codes && (
        <div className="team-codes">
          {codes.map((c) => (
            <div key={c.email} className="src">
              {c.email}: {c.result === "exists" ? "už má účet" : c.result === "invalid" ? "neplatná adresa" : c.mailed ? "pozvánka odoslaná e-mailom" : <>kód <span className="code">{c.code}</span></>}
            </div>
          ))}
          {shown.length > 0 && (
            <p className="hint">Kódy sa zobrazia len teraz – odovzdajte ich kolegom. Heslo si nastavia na {login}.
              {" "}<button type="button" className="linkbtn" onClick={() => navigator.clipboard?.writeText(shown.map((c) => `${c.email}\nKód: ${c.code}\nPrihlásenie: ${login}&email=${encodeURIComponent(c.email)}`).join("\n\n"))}>Kopírovať</button></p>
          )}
          <button type="button" className="linkbtn" onClick={() => setCodes(null)}>Zavrieť</button>
        </div>
      )}
    </section>
  );
}
