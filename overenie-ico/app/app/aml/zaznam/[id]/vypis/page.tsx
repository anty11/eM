"use client";

import { use, useEffect, useState } from "react";
import Header, { useMe } from "../../../../../components/Header";
import { withOrg } from "../../../../../components/org";
import { shortHash } from "@/lib/seal-shared";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "–");
const dt = (iso?: string) => (iso ? new Date(iso).toLocaleString("sk-SK", { dateStyle: "long", timeStyle: "medium" }) : "–");

/**
 * Výpis z registrov k dátumu AML preverenia – doklad do spisu klienta (identifikácia právnickej osoby). Vytvorený z údajov,
 * ktoré aplikácia pri preverení načítala (Register právnických osôb, RPVS, obchodný register), s časom a odtlačkom záznamu.
 */
export default function RegistryExtract({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useMe();
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!me) return;
    fetch(withOrg(`/api/aml/records/${encodeURIComponent(id)}`))
      .then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); setR(j); })
      .catch((e) => setErr(e.message));
  }, [me, id]);
  if (err || !r) return (<><Header me={me} active="aml" /><main className="wrap">{err ? <div className="err">{err}</div> : <p className="hint">Načítavam…</p>}</main></>);
  const sc = r.screening;
  const cz = sc.profile?.registrationOffice === "Obchodný register ČR (ARES)";
  const p = sc.profile || {};
  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml-doc">
        <div className="no-print aml-doc-actions">
          <a href={`/app/aml/zaznam/${id}`} className="btn ghost">← Späť na záznam</a>
          <button className="btn" onClick={() => window.print()}>Vytlačiť / uložiť PDF</button>
        </div>
        <header className="aml-doc-head">
          <div>
            <div className="eyebrow">Výpis z registrov k dátumu preverenia</div>
            <h1>{p.name || sc.input.name}</h1>
            <p>IČO {p.ico || "–"} · stav k {dt(sc.at)}</p>
          </div>
          <div className="aml-doc-meta">
            <div>K záznamu <b>{r.id}</b></div>
            <div>Povinná osoba: {r.orgName || "–"}</div>
          </div>
        </header>
        <section className="card">
          <h2>{cz ? "Obchodný register ČR (ARES, Ministerstvo financií ČR)" : "Register právnických osôb (Štatistický úrad SR)"}</h2>
          <table className="mini"><tbody>
            <tr><th>Obchodné meno</th><td>{p.name || "–"}</td></tr>
            <tr><th>IČO</th><td>{p.ico || "–"}</td></tr>
            <tr><th>Sídlo</th><td>{p.address || "–"}</td></tr>
            <tr><th>Právna forma</th><td>{p.legalForm || "–"}</td></tr>
            <tr><th>Deň vzniku</th><td>{p.established ? d(p.established) : "–"}{p.terminated ? ` · zánik ${d(p.terminated)}` : ""}</td></tr>
            <tr><th>Štatutárny orgán</th><td>{(p.statutory || []).map((x: any) => `${x.name} (${x.role}${x.since ? `, od ${d(x.since)}` : ""})`).join("; ") || "–"}</td></tr>
            <tr><th>Spoločníci</th><td>{(sc.ownership?.direct || p.owners || []).map((x: any) => `${x.name}${typeof x.share === "number" ? ` – ${x.share} %` : ""}${x.entity ? " (právnická osoba)" : ""}${x.country && !/sloven/i.test(String(x.country)) ? `, ${x.country}` : ""}`).join("; ") || "–"}</td></tr>
            {(sc.ownership?.indirect?.length || 0) > 0 && <tr><th>Spoločníci spoločníkov</th><td>{sc.ownership.indirect.map((x: any) => `${x.name}${typeof x.share === "number" ? ` ${x.share} %` : ""} v ${x.via}${typeof x.effective === "number" ? ` (nepriamo ${x.effective} %)` : ""}`).join("; ")}</td></tr>}
          </tbody></table>
        </section>
        <section className="card">
          <h2>Koneční užívatelia výhod</h2>
          <table className="mini"><tbody>
            <tr><th>Register partnerov verejného sektora</th><td>{sc.kuv?.length ? sc.kuv.join("; ") : "subjekt nie je zapísaný v RPVS"}</td></tr>
            {sc.ownership && <tr><th>Návrh z registra</th><td>{sc.ownership.kuvProposal.map((k: any) => `${k.name}${typeof k.share === "number" ? ` (${k.share} %)` : ""} – ${k.basis}`).join("; ") || "–"}</td></tr>}
            {(sc.ownership?.unresolved?.length || 0) > 0 && <tr><th>Na dohľadanie</th><td>{sc.ownership.unresolved.join("; ")}</td></tr>}
          </tbody></table>
        </section>
        <section className="card aml-foot">
          <p>Údaje načítala aplikácia Obozretne {r.appVersion} z verejných registrov pri AML preverení {dt(sc.at)} ({cz ? "ARES – ares.gov.cz, obchodný register ČR" : "Register právnických osôb – api.statistics.sk, RPVS – rpvs.gov.sk"}). Výpis je súčasťou záznamu {r.id}; odtlačok záznamu SHA-256 {shortHash(r.hash)}.</p>
        </section>
      </main>
    </>
  );
}
