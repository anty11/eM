"use client";

import { useCallback, useEffect, useState } from "react";
import Header, { useMe } from "../../components/Header";
import { selectedOrg, withOrg } from "../../components/org";
import { deleteDraftRemote } from "../../components/DraftsPanel";
import CompanyList from "../../components/CompanyList";
import SealArchive from "../../components/SealArchive";
import AmlRecordList from "../../components/AmlRecordList";
import OneOffPanel from "../../components/OneOffPanel";

type Head = { id: string; kind: "scan" | "aml"; ico?: string; name: string; by: string; byName?: string; updatedAt: string };
type Tab = "koncepty" | "partneri" | "aml";
const TABS: [Tab, string][] = [["koncepty", "Rozpracované"], ["partneri", "Preverenia partnerov"], ["aml", "AML záznamy"]];
const KIND_LABEL = { scan: "Preverenie partnera", aml: "AML overenie" } as const;
const when = (iso: string) => new Date(iso).toLocaleString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * Prehľad – všetko na jednom mieste: rozpracované koncepty (preverenia partnerov aj AML), vykonané preverenia partnerov
 * (databáza preverených spoločností a archív zapečatených protokolov) a AML záznamy. Záložka je v adrese (#koncepty, #partneri, #aml).
 */
export default function OverviewPage() {
  const me = useMe();
  const [tab, setTab] = useState<Tab>("koncepty");
  const [drafts, setDrafts] = useState<Head[] | null>(null);
  const [amlCount, setAmlCount] = useState<number | null>(null);
  const ready = !!me && !(me.role === "admin" && !selectedOrg());
  const canEdit = !!me && me.orgRole !== "citatel";

  useEffect(() => {
    const h = location.hash.replace("#", "") as Tab;
    if (TABS.some(([k]) => k === h)) setTab(h);
  }, []);
  useEffect(() => {
    if (!ready) return;
    fetch(withOrg("/api/drafts"))
      .then((r) => (r.ok ? r.json() : []))
      .then((j) => setDrafts(Array.isArray(j) ? j : []))
      .catch(() => setDrafts([]));
  }, [ready]);
  const onAml = useCallback((n: number) => setAmlCount(n), []);
  const pick = (k: Tab) => { setTab(k); history.replaceState(null, "", `#${k}`); };

  return (
    <>
      <Header me={me} active="overview" />
      <main className="wrap">
        <section className="hero" style={{ paddingBottom: 0 }}>
          <h1>Prehľad</h1>
          <p>Rozpracované koncepty, vykonané preverenia partnerov a AML záznamy vašej firmy na jednom mieste.</p>
        </section>
        {me && !ready && <p className="hint">Vyberte firmu v hornej lište.</p>}
        {ready && (
          <>
            <OneOffPanel admin={me?.role === "admin"} />
            <nav className="tabs overview-tabs" role="tablist" aria-label="Prehľad">
              {TABS.map(([k, label]) => {
                const n = k === "koncepty" ? drafts?.length : k === "aml" ? amlCount : null;
                return (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : undefined} onClick={() => pick(k)}>
                    {label}{typeof n === "number" ? <span className="count">{n}</span> : null}
                  </button>
                );
              })}
            </nav>

            {tab === "koncepty" && (
              <section className="card drafts-panel">
                <h2>Rozpracované koncepty</h2>
                <p className="hint" style={{ marginTop: 0 }}>
                  Preverenia, ktoré ešte nie sú uložené ako protokol alebo AML záznam. Vidia ich všetci vo vašej firme; koncept bez úpravy 30 dní sa automaticky zmaže.
                </p>
                {drafts === null ? (
                  <p className="hint">Načítavam…</p>
                ) : drafts.length ? (
                  <ul className="drafts-list">
                    {drafts.map((h) => (
                      <li key={h.id}>
                        <div>
                          <span className={`pill ${h.kind === "aml" ? "s-info" : "s-manual"}`} style={{ marginRight: 8 }}>{KIND_LABEL[h.kind]}</span>
                          <b>{h.name}</b>
                          {h.ico ? <span className="src"> · IČO {h.ico}</span> : null}
                          <div className="src">Uložené {when(h.updatedAt)} · {h.byName || h.by}</div>
                        </div>
                        <div className="row-actions">
                          <a className="mbtn" href={h.kind === "aml" ? `/app/aml?draft=${h.id}` : `/app?draft=${h.id}`}>Pokračovať</a>
                          {canEdit && (
                            <button type="button" className="mbtn" onClick={async () => {
                              if (!confirm(`Zmazať koncept „${h.name}“?`)) return;
                              await deleteDraftRemote(h.id);
                              setDrafts((l) => (l || []).filter((x) => x.id !== h.id));
                            }}>Zmazať</button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="hint">Nemáte žiadne rozpracované koncepty. Rozpracované preverenie uložíte tlačidlom „Uložiť koncept“.</p>
                )}
                <div className="row-actions" style={{ marginTop: 14 }}>
                  <a className="mbtn" href="/app">+ Nové preverenie partnera</a>
                  <a className="mbtn" href="/app/aml">+ Nové AML overenie</a>
                </div>
              </section>
            )}

            {tab === "partneri" && (
              <>
                <div className="row-actions" style={{ marginBottom: 16 }}><a className="mbtn" href="/app">+ Nové preverenie partnera</a></div>
                <CompanyList me={me} />
                <SealArchive />
              </>
            )}

            <div hidden={tab !== "aml"}>
              <div className="row-actions" style={{ marginBottom: 16 }}><a className="mbtn" href="/app/aml">+ Nové AML overenie</a></div>
              <AmlRecordList onCount={onAml} />
            </div>
          </>
        )}
      </main>
    </>
  );
}
