"use client";

import { useEffect, useState } from "react";
import { withOrg } from "./org";

type Head = { id: string; kind: "scan" | "aml"; ico?: string; name: string; by: string; byName?: string; updatedAt: string };

/** Uloží koncept na server (nový alebo prepíše existujúci). */
export async function saveDraftRemote(body: { id?: string | null; kind: "scan" | "aml"; ico?: string; name?: string; data: unknown }): Promise<Head> {
  const r = await fetch(withOrg("/api/drafts"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, id: body.id || undefined }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
  return j;
}
export async function loadDraftRemote<T>(id: string): Promise<{ head: Head; data: T }> {
  const r = await fetch(withOrg(`/api/drafts/${encodeURIComponent(id)}`));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
  return j;
}
export function deleteDraftRemote(id: string) {
  return fetch(withOrg(`/api/drafts/${encodeURIComponent(id)}`), { method: "DELETE", headers: { "Content-Type": "application/json" } }).catch(() => undefined);
}

const when = (iso: string) => new Date(iso).toLocaleString("sk-SK", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** Zoznam rozpracovaných konceptov firmy (preverenie partnera alebo AML) – pokračovať / zmazať. */
export default function DraftsPanel({ kind, hrefFor, canEdit }: { kind: "scan" | "aml"; hrefFor: (h: Head) => string; canEdit: boolean }) {
  const [list, setList] = useState<Head[] | null>(null);
  useEffect(() => {
    fetch(withOrg(`/api/drafts?kind=${kind}`))
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => setList(Array.isArray(j) ? j : []))
      .catch(() => setList([]));
  }, [kind]);
  if (!list?.length) return null;
  return (
    <section className="card drafts-panel">
      <h2>Rozpracované koncepty</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Uložené {kind === "scan" ? "preverenia partnerov" : "AML preverenia"}, ktoré ešte nie sú uložené ako {kind === "scan" ? "protokol" : "záznam"}. Vidia ich všetci vo vašej firme;
        koncept bez úpravy 30 dní sa automaticky zmaže.
      </p>
      <ul className="drafts-list">
        {list.map((h) => (
          <li key={h.id}>
            <div>
              <b>{h.name}</b>
              {h.ico ? <span className="src"> · IČO {h.ico}</span> : null}
              <div className="src">Uložené {when(h.updatedAt)} · {h.byName || h.by}</div>
            </div>
            <div className="row-actions">
              <a className="mbtn" href={hrefFor(h)}>Pokračovať</a>
              {canEdit && (
                <button
                  type="button"
                  className="mbtn"
                  onClick={async () => {
                    if (!confirm(`Zmazať koncept „${h.name}“?`)) return;
                    await deleteDraftRemote(h.id);
                    setList((l) => (l || []).filter((x) => x.id !== h.id));
                  }}
                >
                  Zmazať
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
