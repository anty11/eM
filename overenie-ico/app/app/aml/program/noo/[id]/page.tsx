"use client";

import { use, useEffect, useState } from "react";
import Header, { useMe } from "../../../../../components/Header";
import { withOrg } from "../../../../../components/org";
import { NOO_FORMS, type NooReport, type ProgramSettings } from "@/lib/aml/program";

const dt = (iso?: string) => (iso ? new Date(iso).toLocaleString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");
const EXEC: Record<string, string> = { yes: "vykonaný", no: "nevykonaný", ongoing: "prebieha" };

/** Interné hlásenie NOO a záznam určenej osoby na tlač – len pre oznamovateľa a určenú osobu. */
export default function NooPrint({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useMe();
  const [r, setR] = useState<{ report: NooReport; designated: boolean; program: ProgramSettings } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!me) return;
    fetch(withOrg(`/api/aml/program?noo=${encodeURIComponent(id)}`))
      .then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); setR(j); })
      .catch((e) => setErr(e.message));
  }, [me, id]);
  if (err || !r) return (<><Header me={me} active="aml" /><main className="wrap">{err ? <div className="err">{err}</div> : <p className="hint">Načítavam…</p>}</main></>);
  const n = r.report;
  const dec = n.decision;
  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml-doc">
        <div className="no-print aml-doc-actions">
          <a href="/app/aml/program" className="btn ghost">← Program, školenia a hlásenia</a>
          <button className="btn" onClick={() => window.print()}>Vytlačiť / PDF</button>
        </div>
        <header className="aml-doc-head">
          <div>
            <div className="eyebrow">DÔVERNÉ · zákaz upozornenia klienta (§ 18 zákona č. 297/2008 Z. z.)</div>
            <h1>Interné hlásenie neobvyklej obchodnej operácie</h1>
            <p>{r.program.orgName || me?.orgName || ""} · č. {n.id}</p>
          </div>
        </header>
        <section className="card">
          <h2>A. Interné hlásenie</h2>
          <table className="mini"><tbody>
            <tr><th>Dátum a čas podania</th><td>{dt(n.createdAt)}</td></tr>
            <tr><th>Oznamovateľ</th><td>{n.reporter.name} ({n.reporter.email})</td></tr>
            <tr><th>Klient</th><td>{n.client}{n.clientId ? `, ${n.clientId}` : ""}</td></tr>
            <tr><th>Obchod</th><td>{n.deal}</td></tr>
            <tr><th>Formy NOO</th><td>{n.forms.length ? n.forms.map((i) => NOO_FORMS[i]).join("; ") : "–"}</td></tr>
            <tr><th>Okolnosti podozrenia</th><td>{n.suspicion || "–"}</td></tr>
            <tr><th>Obchod bol</th><td>{EXEC[n.executed]}</td></tr>
            {n.recordId && <tr><th>Záznam AML</th><td>{n.recordId}</td></tr>}
            {n.attachments && <tr><th>Prílohy</th><td>{n.attachments}</td></tr>}
          </tbody></table>
        </section>
        <section className="card">
          <h2>B. Záznam určenej osoby</h2>
          {dec ? (
            <table className="mini"><tbody>
              <tr><th>Rozhodnutie</th><td>{dec.verdict === "report" ? "nahlásiť Finančnej spravodajskej jednotke" : "nenahlásiť"}</td></tr>
              <tr><th>Odôvodnenie</th><td>{dec.reason}</td></tr>
              {dec.delayed && <tr><th>Zdržanie operácie</th><td>{dec.delayed}</td></tr>}
              {dec.fsjSentAt && <tr><th>Odoslané FSJ</th><td>{d(dec.fsjSentAt)}{dec.fsjRef ? `, č. ${dec.fsjRef}` : ""}</td></tr>}
              {dec.nextSteps && <tr><th>Ďalšie kroky</th><td>{dec.nextSteps}</td></tr>}
              <tr><th>Rozhodol</th><td>{dec.by}, {dt(dec.at)}</td></tr>
            </tbody></table>
          ) : (
            <p>Určená osoba ({r.program.designated?.name || "nenastavená"}) zatiaľ nerozhodla.</p>
          )}
        </section>
        <section className="card aml-foot">
          <p className="aml-sign" style={{ marginTop: 20 }}>Podpis oznamovateľa: ______________________ &nbsp;&nbsp; Podpis určenej osoby: ______________________</p>
          <p className="hint">Uchovávajte oddelene, s obmedzeným prístupom, 5 rokov. Klienta ani tretie osoby o hlásení neinformujte.</p>
        </section>
      </main>
    </>
  );
}
