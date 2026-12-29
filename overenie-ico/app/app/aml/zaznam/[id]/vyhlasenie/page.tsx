"use client";

import { use, useEffect, useState } from "react";
import Header, { useMe } from "../../../../../components/Header";
import { withOrg } from "../../../../../components/org";
import { ACTING_LABEL, FUNDS_LABEL } from "@/lib/aml/risk";

const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "");
const box = (on: boolean) => (on ? "☒" : "☐");

/**
 * Vyhlásenie klienta na podpis (AML) – predvyplnené z dotazníka: identifikácia, osoba konajúca za klienta, koneční užívatelia
 * výhod, politická exponovanosť, konanie vo vlastnom mene, pôvod prostriedkov a účel vzťahu. Klient údaje skontroluje, doplní
 * a podpíše; podpísané vyhlásenie sa založí do spisu (doklady „Vyhlásenie o KUV“ a „Čestné vyhlásenie o PEP“).
 */
export default function ClientDeclaration({ params }: { params: Promise<{ id: string }> }) {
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
  const a = r.answers || {};
  const po = sc.input.type === "PO";
  const p = sc.profile || {};
  const kuvNames: string[] = [...new Set<string>([...(sc.kuv || []), ...((sc.ownership?.kuvProposal || []) as any[]).map((k) => k.name)])];
  const rows = [...kuvNames, "", ""].slice(0, Math.max(3, kuvNames.length + 1));
  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml-doc aml-decl">
        <div className="no-print aml-doc-actions">
          <a href={`/app/aml/zaznam/${id}`} className="btn ghost">← Späť na záznam</a>
          <button className="btn" onClick={() => window.print()}>Vytlačiť na podpis / PDF</button>
        </div>
        <header className="aml-doc-head">
          <div>
            <div className="eyebrow">Vyhlásenie klienta podľa zákona č. 297/2008 Z. z. o ochrane pred legalizáciou príjmov z trestnej činnosti</div>
            <h1>{p.name || sc.input.name}</h1>
            <p>Pre povinnú osobu: {r.orgName || "______________________"} · k záznamu {r.id}</p>
          </div>
        </header>

        <section className="card">
          <h2>1. Klient</h2>
          <table className="mini"><tbody>
            {po ? (
              <>
                <tr><th>Obchodné meno</th><td>{p.name}</td></tr>
                <tr><th>IČO, sídlo</th><td>{p.ico}{p.address ? `, ${p.address}` : ""}</td></tr>
              </>
            ) : (
              <>
                <tr><th>Meno a priezvisko</th><td>{sc.input.name}</td></tr>
                <tr><th>Rodné číslo</th><td>{a.acting?.role === "client" && a.acting.birthNumber ? a.acting.birthNumber : a.acting?.noBirthNumber ? "nepridelené" : "______________"}</td></tr>
                <tr><th>Dátum narodenia</th><td>{d(sc.input.dob) || "______________"}</td></tr>
                <tr><th>Trvalý pobyt</th><td>{sc.input.address || "________________________________________"}</td></tr>
                <tr><th>Štátna príslušnosť</th><td>{sc.input.nationality || "______________"}</td></tr>
                <tr><th>Doklad totožnosti</th><td>{sc.input.idDocument || "______________"}</td></tr>
              </>
            )}
          </tbody></table>
        </section>

        {a.acting && a.acting.role !== "client" && (
          <section className="card">
            <h2>2. Osoba, ktorá za klienta koná</h2>
            <table className="mini"><tbody>
              <tr><th>Meno a priezvisko</th><td>{a.acting.name || "________________________"}</td></tr>
              <tr><th>Vzťah ku klientovi</th><td>{ACTING_LABEL[a.acting.role as keyof typeof ACTING_LABEL]}</td></tr>
              <tr><th>Rodné číslo</th><td>{a.acting.birthNumber || (a.acting.noBirthNumber ? "nepridelené" : "______________")}</td></tr>
              <tr><th>Dátum narodenia</th><td>{d(a.acting.dob) || "______________"}</td></tr>
              <tr><th>Doklad totožnosti</th><td>{a.acting.idDocument || "______________"}{a.acting.idValidUntil ? `, platný do ${d(a.acting.idValidUntil)}` : ""}</td></tr>
              <tr><th>Oprávnenie konať</th><td>{a.acting.authority || "______________________________"}</td></tr>
            </tbody></table>
          </section>
        )}

        <section className="card">
          <h2>3. Koneční užívatelia výhod</h2>
          {po ? (
            <>
              <p>Vyhlasujem, že konečnými užívateľmi výhod klienta (fyzické osoby, ktoré klienta vlastnia alebo ovládajú, alebo v ktorých prospech klient koná) sú:</p>
              <table className="mini decl-table">
                <thead><tr><th>Meno a priezvisko</th><th>Dátum narodenia</th><th>Trvalý pobyt</th><th>Štátna príslušnosť</th><th>Podiel / dôvod</th></tr></thead>
                <tbody>{rows.map((n, i) => <tr key={i}><td>{n}</td><td /><td /><td /><td>{((sc.ownership?.kuvProposal || []) as any[]).find((k) => k.name === n)?.share ? `${((sc.ownership?.kuvProposal || []) as any[]).find((k) => k.name === n).share} %` : ""}</td></tr>)}</tbody>
              </table>
            </>
          ) : (
            <p>{box(a.kuvVerified !== false)} Vyhlasujem, že som konečným užívateľom výhod – konám sám za seba a pre seba.</p>
          )}
        </section>

        <section className="card">
          <h2>4. Politicky exponovaná osoba</h2>
          <p>{po ? "Vyhlasujem, že klient, jeho štatutárny orgán ani konečný užívateľ výhod" : "Vyhlasujem, že"}:</p>
          <p>{box(a.pepDeclared === "no")} {po ? "nie je" : "nie som"} politicky exponovanou osobou, jej rodinným príslušníkom ani osobou jej známou ako blízka osoba,</p>
          <p>{box(a.pepDeclared === "pep")} {po ? "je" : "som"} politicky exponovanou osobou (funkcia: ______________________________),</p>
          <p>{box(a.pepDeclared === "family")} {po ? "je" : "som"} rodinným príslušníkom politicky exponovanej osoby (meno a funkcia: ______________________________),</p>
          <p>{box(a.pepDeclared === "associate")} {po ? "je" : "som"} osobou známou ako blízka osoba politicky exponovanej osoby (meno a funkcia: ______________________________).</p>
          <p className="hint">Za politicky exponovanú osobu sa považuje aj osoba, ktorá významnú verejnú funkciu vykonávala v posledných 12 mesiacoch.</p>
        </section>

        <section className="card">
          <h2>5. Konanie vo vlastnom mene</h2>
          <p>{box(a.ownBehalf !== "no")} Klient koná vo vlastnom mene a na vlastný účet.</p>
          <p>{box(a.ownBehalf === "no")} Klient koná v mene alebo na účet inej osoby: {a.onBehalfOf || "________________________________________"}</p>
        </section>

        <section className="card">
          <h2>6. Pôvod finančných prostriedkov alebo majetku a účel vzťahu</h2>
          <table className="mini"><tbody>
            <tr><th>Pôvod prostriedkov</th><td>{[a.fundsType ? FUNDS_LABEL[a.fundsType as keyof typeof FUNDS_LABEL].label : "", a.sourceOfFunds].filter(Boolean).join(" – ") || "________________________________________"}</td></tr>
            <tr><th>Podporný doklad</th><td>{a.fundsEvidence || "________________________________________"}</td></tr>
            <tr><th>Účel a povaha vzťahu</th><td>{a.purpose || "________________________________________"}</td></tr>
          </tbody></table>
        </section>

        <section className="card aml-foot">
          <p>Vyhlasujem, že uvedené údaje sú pravdivé, úplné a aktuálne. Zaväzujem sa bezodkladne oznámiť každú ich zmenu. Beriem na vedomie, že povinná osoba spracúva moje osobné údaje a kópie dokladov na plnenie povinností podľa zákona č. 297/2008 Z. z. a uchováva ich 5 rokov od skončenia obchodného vzťahu (§ 19).</p>
          <p className="aml-sign" style={{ marginTop: 28 }}>V ______________________ dňa ______________ &nbsp;&nbsp;&nbsp; Podpis klienta / osoby konajúcej za klienta: ______________________________</p>
          <p className="aml-sign" style={{ marginTop: 18 }}>Totožnosť overil (meno, podpis): ______________________________</p>
        </section>
      </main>
    </>
  );
}
