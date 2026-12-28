"use client";

import { useEffect, useState } from "react";
import { withOrg } from "./org";

/** Uložené AML záznamy firmy: čo treba aktualizovať alebo doplniť a zoznam všetkých záznamov (AML stránka aj Prehľad). */
export type AmlRow = { id: string; at: string; name: string; ico?: string; type: string; level: string; nextReview?: string; by: string; docsMissing?: number; version?: number; previousId?: string; ended?: string; superseded?: boolean; partner?: { scanId: string; seq: number; score: number; verdict: string } };
export const LEVEL_CLASS: Record<string, string> = { forbidden: "s-critical", pending: "s-manual", high: "s-critical", medium: "s-warning", low: "s-ok" };
export const LEVEL_SHORT: Record<string, string> = { forbidden: "zákaz", pending: "nedokončené", high: "vysoké riziko", medium: "stredné riziko", low: "nízke riziko" };
const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");

export default function AmlRecordList({ title = "Záznamy AML", onCount }: { title?: string; onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<AmlRow[]>([]);
  useEffect(() => {
    fetch(withOrg("/api/aml/records"))
      .then((r) => r.json())
      .then((j) => { if (Array.isArray(j)) { setRows(j); onCount?.(j.length); } })
      .catch(() => {});
  }, [onCount]);
  return (
    <>
      {(() => {
          const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
          const due = rows.filter((r) => !r.superseded && !r.ended && r.nextReview && r.nextReview <= soon);
          const incomplete = rows.filter((r) => !r.superseded && !r.ended && (r.docsMissing || 0) > 0);
          if (!due.length && !incomplete.length) return null;
          return (
            <div className="card aml-due">
              <h2>Na aktualizáciu a doplnenie</h2>
              {due.length > 0 && (
                <ul>
                  {due.map((r) => (
                    <li key={r.id}>
                      <a href={`/app/aml/zaznam/${r.id}`}>{r.name}</a>{r.ico ? ` · ${r.ico}` : ""} – ďalšie preverenie <b className={r.nextReview! < new Date().toISOString().slice(0, 10) ? "f-critical" : ""}>{d(r.nextReview)}</b>{" "}
                      <a className="mbtn" href={`/app/aml?update=${r.id}`}>Aktualizovať</a>
                    </li>
                  ))}
                </ul>
              )}
              {incomplete.length > 0 && <p className="hint">Neúplná dokumentácia: {incomplete.map((r) => <a key={r.id} href={`/app/aml/zaznam/${r.id}`} style={{ marginRight: 10 }}>{r.name} (chýba {r.docsMissing})</a>)}</p>}
            </div>
          );
        })()}

        <div className="card">
          <h2>{title}</h2>
          {rows.length ? (
            <table className="mini">
              <thead><tr><th>Dátum</th><th>Klient</th><th>Riziko</th><th>Ďalšie preverenie</th><th>Vypracoval</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{d(r.at)}</td>
                    <td><a href={`/app/aml/zaznam/${r.id}`}>{r.name}</a>{r.ico ? ` · ${r.ico}` : ""}{r.partner ? <span className="pill s-info" style={{ marginLeft: 6 }} title={`spolu s preverením partnera (skóre ${r.partner.score})`}>+ partner</span> : null}{(r.version || 1) > 1 ? <span className="pill" style={{ marginLeft: 6 }}>v{r.version}</span> : null}{r.superseded ? <span className="hint" style={{ margin: "0 0 0 6px" }}>nahradené novšou verziou</span> : null}{r.ended ? <span className="pill" style={{ marginLeft: 6 }}>vzťah ukončený {d(r.ended)}</span> : null}{(r.docsMissing || 0) > 0 && !r.superseded ? <span className="pill s-warning" style={{ marginLeft: 6 }}>chýba {r.docsMissing} dokl.</span> : null}</td>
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
    </>
  );
}
