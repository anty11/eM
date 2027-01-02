"use client";

import { use, useEffect, useState } from "react";
import Header, { useMe } from "../../../../../components/Header";
import { withOrg } from "../../../../../components/org";
import { TRAINING_EXAM, TRAINING_KIND, TRAINING_PROVIDER, type ProgramSettings, type Training } from "@/lib/aml/program";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");

/** Záznam o odbornej príprave zamestnancov na tlač (prezenčná listina s podpismi). */
export default function TrainingPrint({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useMe();
  const [t, setT] = useState<Training | null>(null);
  const [p, setP] = useState<ProgramSettings>({});
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!me) return;
    fetch(withOrg("/api/aml/program"))
      .then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); const f = (j.trainings || []).find((y: Training) => y.id === id); if (!f) throw new Error("Záznam sa nenašiel."); setT(f); setP(j.program || {}); })
      .catch((e) => setErr(e.message));
  }, [me, id]);
  if (err || !t) return (<><Header me={me} active="aml" /><main className="wrap">{err ? <div className="err">{err}</div> : <p className="hint">Načítavam…</p>}</main></>);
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
            <div className="eyebrow">Odborná príprava zamestnancov · § 20 zákona č. 297/2008 Z. z.</div>
            <h1>{t.kind === "exam" ? "Záznam o preskúšaní zamestnancov" : "Záznam o odbornej príprave"}</h1>
            <p>{p.orgName || me?.orgName || ""} · č. {t.id}</p>
          </div>
        </header>
        <section className="card">
          <table className="mini"><tbody>
            <tr><th>Dátum</th><td>{d(t.date)}</td></tr>
            <tr><th>Miesto konania</th><td>{t.place || "______________________"}</td></tr>
            <tr><th>Druh</th><td>{TRAINING_KIND[t.kind]}</td></tr>
            {t.provider && <tr><th>Zabezpečil</th><td>{TRAINING_PROVIDER[t.provider]}</td></tr>}
            {t.kind !== "exam" && <tr><th>Lektor</th><td>{t.lecturer}</td></tr>}
            {t.exam && <tr><th>Preskúšanie</th><td>{TRAINING_EXAM[t.exam]}{t.examiner || t.kind === "exam" ? ` – preskúšal(a) ${t.examiner || t.lecturer}` : ""}</td></tr>}
            {t.durationMin && <tr><th>Trvanie</th><td>{t.durationMin} min</td></tr>}
            <tr><th>Obsah</th><td>{t.topics}</td></tr>
          </tbody></table>
        </section>
        <section className="card">
          <h2>Účastníci</h2>
          <table className="mini decl-table"><thead><tr><th>Meno a priezvisko</th><th>Funkcia</th><th>Výsledok preskúšania</th><th style={{ width: "30%" }}>Podpis</th></tr></thead>
            <tbody>{t.participants.map((x, i) => <tr key={i}><td>{x.name}</td><td>{x.role || ""}</td><td>{x.result || ""}</td><td /></tr>)}</tbody>
          </table>
        </section>
        <section className="card aml-foot">
          <p>Účastníci svojím podpisom potvrdzujú absolvovanie {t.kind === "exam" ? "preskúšania" : "odbornej prípravy"} a oboznámenie s programom vlastnej činnosti{p.version ? ` (verzia ${p.version})` : ""}, s formami neobvyklých obchodných operácií, postupom pri ich zistení a so zákazom upozornenia klienta (§ 18).</p>
          <p className="aml-sign" style={{ marginTop: 24 }}>{t.kind === "exam" ? "Preskúšal(a)" : "Lektor"}: {t.lecturer} &nbsp;&nbsp; podpis: ______________________ &nbsp;&nbsp; Zapísal v aplikácii: {t.createdBy}, {d(t.createdAt)}</p>
        </section>
      </main>
    </>
  );
}
