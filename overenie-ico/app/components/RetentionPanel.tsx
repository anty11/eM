"use client";

import { useCallback, useEffect, useState } from "react";
import { withOrg } from "./org";

type Item = { kind: "aml" | "protocol"; id: string; label: string; from: string; deleteOn: string; versions?: string[]; hold?: { reason: string; by: string; at: string } };
const d = (s: string) => new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString("sk-SK");

/** AML → lehoty uchovávania: čo sa do 30 dní vymaže a čo je ponechané po lehote. Bez položiek sa nezobrazí. */
export default function RetentionPanel({ canEdit }: { canEdit: boolean }) {
  const [plan, setPlan] = useState<{ due: Item[]; soon: Item[] } | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => fetch(withOrg("/api/retention")).then((r) => r.json()).then((j) => j.due && setPlan(j)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  async function hold(it: Item, release = false) {
    setErr("");
    const reason = release ? "" : prompt(`Prečo ponechať „${it.label}“ aj po lehote? (napr. žiadosť FSJ podľa § 19 ods. 3, prebiehajúce konanie)`);
    if (!release && !reason) return;
    const r = await fetch(withOrg("/api/retention"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: it.kind, id: it.id, reason, release }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(j.error || `Chyba ${r.status}`);
    setPlan(j);
  }

  if (!plan) return null;
  const rows = [...plan.due.filter((i) => i.hold), ...plan.soon];
  if (!rows.length) return null;
  return (
    <div className="card">
      <h2>Lehoty uchovávania</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        AML záznamy sa automaticky vymažú 5 rokov od skončenia obchodného vzťahu (§ 19 zákona č. 297/2008 Z. z.), protokoly 5 rokov od zapečatenia.
        Ak treba údaje uchovať dlhšie (napr. na žiadosť Finančnej spravodajskej jednotky), položku ponechajte s dôvodom.
      </p>
      {err && <div className="err">{err}</div>}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Položka</th><th>Lehota od</th><th>Vymazanie</th><th></th></tr></thead>
          <tbody>
            {rows.map((it) => (
              <tr key={`${it.kind}:${it.id}`}>
                <td>
                  <div style={{ fontWeight: 600 }}>{it.label}</div>
                  <span className="src">{it.kind === "aml" ? `AML záznam ${it.id}${(it.versions?.length || 1) > 1 ? ` · ${it.versions!.length} verzie` : ""}` : `protokol ${it.id}`}</span>
                </td>
                <td>{d(it.from)}</td>
                <td>
                  {it.hold ? <span className="pill s-info">ponechané</span> : <span className="pill s-warning">{d(it.deleteOn)}</span>}
                  {it.hold && <div className="src">{it.hold.reason} · {it.hold.by}, {d(it.hold.at)}</div>}
                </td>
                <td>
                  {canEdit && (
                    <div className="row-actions">
                      {it.hold ? <button className="mbtn" onClick={() => hold(it, true)}>Zrušiť ponechanie</button> : <button className="mbtn" onClick={() => hold(it)}>Ponechať</button>}
                      {it.kind === "aml" && <a className="mbtn" href={`/app/aml/zaznam/${it.id}`}>Záznam</a>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
