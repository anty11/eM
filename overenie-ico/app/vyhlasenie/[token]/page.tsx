"use client";

import { use, useEffect, useState } from "react";
import { SiteFooter, SiteHeader } from "../../components/site/SiteShell";

type Kuv = { name: string; dob?: string; residence?: string; nationality?: string; share?: string };
type Pub = {
  orgName?: string;
  recordId: string;
  expiresAt: string;
  status: "open" | "signed" | "expired";
  signedAt?: string;
  prefill: { clientType: "PO" | "FO"; client: string; ico?: string; address?: string; kuv: Kuv[]; pepDeclared: string; ownBehalf: "yes" | "no"; onBehalfOf?: string; sourceOfFunds?: string; purpose?: string };
};

const day = (iso: string) => new Date(iso).toLocaleDateString("sk-SK");

/**
 * Online vyhlásenie klienta (AML) – verejná stránka s jednorazovým odkazom od povinnej osoby. Klient skontroluje a doplní údaje
 * a potvrdí ich pravdivosť. Bez prihlásenia; po potvrdení sa odkaz uzavrie.
 */
export default function OnlineDeclaration({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [d, setD] = useState<Pub | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ at: string; hash: string } | null>(null);
  const [kuv, setKuv] = useState<Kuv[]>([]);
  const [f, setF] = useState({ pepDeclared: "", pepDetail: "", ownBehalf: "", onBehalfOf: "", sourceOfFunds: "", purpose: "", signerName: "", signerRole: "", place: "", note: "", confirm: false });

  useEffect(() => {
    fetch(`/api/vyhlasenie/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
        setD(j);
        const p = j.prefill;
        setKuv(p.clientType === "PO" ? (p.kuv.length ? p.kuv : [{ name: "" }]) : []);
        setF((x) => ({ ...x, pepDeclared: p.pepDeclared || "", ownBehalf: p.ownBehalf || "", onBehalfOf: p.onBehalfOf || "", sourceOfFunds: p.sourceOfFunds || "", purpose: p.purpose || "" }));
      })
      .catch((e) => setErr(e.message));
  }, [token]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const setK = (i: number, k: keyof Kuv, v: string) => setKuv((x) => x.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch(`/api/vyhlasenie/${encodeURIComponent(token)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, kuv }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setDone(j);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const po = d?.prefill.clientType === "PO";
  const who = po ? "klient, jeho štatutárny orgán ani konečný užívateľ výhod" : "ja";
  return (
    <div className="n-site">
      <SiteHeader />
      <section className="n-sec last" style={{ paddingTop: 56 }}>
        <div className="n-wrap">
          <div className="n-formbox decl-box">
            <div className="main">
              <span className="n-eyebrow">Vyhlásenie klienta · zákon č. 297/2008 Z. z.</span>
              {!d && !err && <p>Načítavam…</p>}
              {err && !d && <div className="n-err">{err}</div>}
              {d && done && (
                <>
                  <h2 className="n-h2 sm">Ďakujeme, vyhlásenie je potvrdené.</h2>
                  <p>Potvrdené {new Date(done.at).toLocaleString("sk-SK")}. Odtlačok vyhlásenia: <code>{done.hash.slice(0, 16)}…</code>. {d.orgName || "Povinná osoba"} ho uloží k záznamu {d.recordId}. Okno môžete zavrieť.</p>
                </>
              )}
              {d && !done && d.status !== "open" && (
                <div className="n-err">{d.status === "signed" ? `Toto vyhlásenie už bolo potvrdené${d.signedAt ? ` ${new Date(d.signedAt).toLocaleString("sk-SK")}` : ""}.` : "Platnosť odkazu uplynula. Požiadajte povinnú osobu o nový odkaz."}</div>
              )}
              {d && !done && d.status === "open" && (
                <form onSubmit={submit}>
                  <h2 style={{ fontSize: 32, letterSpacing: "-0.04em", lineHeight: 1.05 }}>{d.prefill.client}</h2>
                  <p style={{ margin: 0, color: "var(--b-body)" }}>
                    {d.orgName ? <>Spoločnosť <b>{d.orgName}</b></> : "Povinná osoba"} vás žiada o vyhlásenie podľa zákona o ochrane pred legalizáciou príjmov z trestnej činnosti
                    {po && d.prefill.ico ? <> (IČO {d.prefill.ico})</> : null}. Údaje sú predvyplnené podľa jej podkladov – skontrolujte ich, opravte a doplňte. Odkaz platí do {day(d.expiresAt)}.
                  </p>

                  {po && (
                    <fieldset className="decl-fs">
                      <legend>1. Koneční užívatelia výhod</legend>
                      <p className="decl-hint">Fyzické osoby, ktoré klienta vlastnia alebo ovládajú (najmenej 25 % podielu alebo hlasovacích práv, právo menovať štatutára, iný rozhodujúci vplyv) alebo v ktorých prospech klient koná.</p>
                      {kuv.map((k, i) => (
                        <div className="n-row decl-kuv" key={i}>
                          <div className="n-field" style={{ flex: "2 1 200px" }}><label>Meno a priezvisko</label><input value={k.name} onChange={(e) => setK(i, "name", e.target.value)} required={i === 0} /></div>
                          <div className="n-field" style={{ flex: "0 1 150px" }}><label>Dátum narodenia</label><input type="date" value={k.dob || ""} onChange={(e) => setK(i, "dob", e.target.value)} /></div>
                          <div className="n-field" style={{ flex: "2 1 200px" }}><label>Trvalý pobyt</label><input value={k.residence || ""} onChange={(e) => setK(i, "residence", e.target.value)} /></div>
                          <div className="n-field" style={{ flex: "1 1 120px" }}><label>Štátna príslušnosť</label><input value={k.nationality || ""} onChange={(e) => setK(i, "nationality", e.target.value)} /></div>
                          <div className="n-field" style={{ flex: "1 1 120px" }}><label>Podiel / dôvod</label><input value={k.share || ""} onChange={(e) => setK(i, "share", e.target.value)} /></div>
                          {kuv.length > 1 && <button type="button" className="n-btn ghost decl-x" onClick={() => setKuv((x) => x.filter((_, j) => j !== i))} aria-label="Odstrániť">Odstrániť</button>}
                        </div>
                      ))}
                      {kuv.length < 12 && <button type="button" className="n-btn ghost" onClick={() => setKuv((x) => [...x, { name: "" }])}>+ Pridať osobu</button>}
                    </fieldset>
                  )}

                  <fieldset className="decl-fs">
                    <legend>{po ? "2." : "1."} Politicky exponovaná osoba</legend>
                    <p className="decl-hint">Vyhlasujem, že {who}:</p>
                    {[
                      ["no", `${po ? "nie je" : "nie som"} politicky exponovanou osobou, jej rodinným príslušníkom ani blízkou osobou`],
                      ["pep", `${po ? "je" : "som"} politicky exponovanou osobou (aj v posledných 12 mesiacoch)`],
                      ["family", `${po ? "je" : "som"} rodinným príslušníkom politicky exponovanej osoby`],
                      ["associate", `${po ? "je" : "som"} osobou známou ako blízka osoba politicky exponovanej osoby`],
                    ].map(([v, t]) => (
                      <label className="n-cb" key={v}><input type="radio" name="pep" value={v} checked={f.pepDeclared === v} onChange={set("pepDeclared")} required /> <span>{t}</span></label>
                    ))}
                    {f.pepDeclared && f.pepDeclared !== "no" && <div className="n-field"><label>Meno a funkcia politicky exponovanej osoby</label><input value={f.pepDetail} onChange={set("pepDetail")} required /></div>}
                  </fieldset>

                  <fieldset className="decl-fs">
                    <legend>{po ? "3." : "2."} Konanie vo vlastnom mene</legend>
                    <label className="n-cb"><input type="radio" name="own" value="yes" checked={f.ownBehalf === "yes"} onChange={set("ownBehalf")} required /> <span>{po ? "Klient koná" : "Konám"} vo vlastnom mene a na vlastný účet.</span></label>
                    <label className="n-cb"><input type="radio" name="own" value="no" checked={f.ownBehalf === "no"} onChange={set("ownBehalf")} /> <span>{po ? "Klient koná" : "Konám"} v mene alebo na účet inej osoby.</span></label>
                    {f.ownBehalf === "no" && <div className="n-field"><label>Osoba, v mene ktorej sa koná (meno / obchodné meno, IČO alebo dátum narodenia)</label><input value={f.onBehalfOf} onChange={set("onBehalfOf")} required /></div>}
                  </fieldset>

                  <fieldset className="decl-fs">
                    <legend>{po ? "4." : "3."} Pôvod prostriedkov a účel vzťahu</legend>
                    <div className="n-field"><label>Pôvod finančných prostriedkov alebo majetku</label><textarea value={f.sourceOfFunds} onChange={set("sourceOfFunds")} required placeholder="napr. príjmy z podnikateľskej činnosti, úver, predaj nehnuteľnosti" /></div>
                    <div className="n-field"><label>Účel a povaha obchodného vzťahu</label><textarea value={f.purpose} onChange={set("purpose")} /></div>
                    <div className="n-field"><label>Poznámka (nepovinné)</label><textarea value={f.note} onChange={set("note")} /></div>
                  </fieldset>

                  <fieldset className="decl-fs">
                    <legend>Potvrdenie</legend>
                    <div className="n-row">
                      <div className="n-field"><label>Meno a priezvisko</label><input value={f.signerName} onChange={set("signerName")} required autoComplete="name" /></div>
                      {po && <div className="n-field"><label>Funkcia / vzťah ku klientovi</label><input value={f.signerRole} onChange={set("signerRole")} placeholder="napr. konateľ, splnomocnenec" /></div>}
                      <div className="n-field" style={{ flex: "0 1 200px" }}><label>Miesto</label><input value={f.place} onChange={set("place")} /></div>
                    </div>
                    <label className="n-cb">
                      <input type="checkbox" checked={f.confirm} onChange={set("confirm")} required />
                      <span>Vyhlasujem, že uvedené údaje sú pravdivé, úplné a aktuálne, a zaväzujem sa bezodkladne oznámiť ich zmenu. Beriem na vedomie, že povinná osoba spracúva tieto údaje na plnenie povinností podľa zákona č. 297/2008 Z. z.</span>
                    </label>
                  </fieldset>
                  {err && <div className="n-err">{err}</div>}
                  <div className="n-actions" style={{ alignItems: "center" }}>
                    <button className="n-btn" disabled={busy}>{busy ? "Odosielam…" : "Potvrdiť vyhlásenie"}</button>
                    <span style={{ fontSize: 13, color: "var(--b-muted)" }}>Uloží sa čas, IP adresa a odtlačok vyhlásenia. Po potvrdení už odkaz nejde použiť.</span>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
