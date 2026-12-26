"use client";

import { use, useEffect, useState } from "react";
import { SiteFooter, SiteHeader } from "../../components/site/SiteShell";

type Kuv = { name: string; dob?: string; residence?: string; nationality?: string; share?: string };
type Pub = { orgName?: string; expiresAt: string; status: "open" | "submitted" | "used" | "expired"; submittedAt?: string };

const day = (iso: string) => new Date(iso).toLocaleDateString("sk-SK");
const FUNDS: [string, string][] = [
  ["business", "príjmy z podnikania"],
  ["employment", "príjem zo zamestnania"],
  ["savings", "úspory"],
  ["loan", "úver alebo pôžička"],
  ["property_sale", "predaj nehnuteľnosti alebo majetku"],
  ["inheritance", "dedičstvo alebo dar"],
  ["other", "iné"],
];

/**
 * Dotazník klienta vopred (AML) – verejná stránka s jednorazovým odkazom od povinnej osoby. Klient vyplní identifikáciu,
 * konečných užívateľov výhod, účel vzťahu, pôvod prostriedkov a vyhlásenia a potvrdí pravdivosť. Bez prihlásenia.
 */
export default function ClientIntake({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [d, setD] = useState<Pub | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ at: string; hash: string } | null>(null);
  const [kuv, setKuv] = useState<Kuv[]>([{ name: "" }]);
  const [f, setF] = useState({
    clientType: "", ico: "", company: "", address: "", name: "", dob: "", nationality: "slovenská", idDocument: "", idValidUntil: "",
    actingName: "", actingRole: "", actingDob: "", purpose: "", relation: "business", value: "", cash: "", fundsType: "", sourceOfFunds: "",
    pepDeclared: "", pepDetail: "", ownBehalf: "", onBehalfOf: "", email: "", phone: "", signerName: "", signerRole: "", place: "", note: "", confirm: false,
  });

  useEffect(() => {
    fetch(`/api/dotaznik/${encodeURIComponent(token)}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
        setD(j);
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
      const actingRole = f.actingRole || (f.clientType === "FO" ? "client" : "statutory");
      const actingName = f.clientType === "FO" && actingRole === "client" ? f.name : f.actingName;
      const r = await fetch(`/api/dotaznik/${encodeURIComponent(token)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, actingRole, actingName, kuv: f.clientType === "PO" ? kuv : [] }) });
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

  const po = f.clientType === "PO";
  const fo = f.clientType === "FO";
  const who = po ? "klient, jeho štatutárny orgán ani konečný užívateľ výhod" : "ja";
  let n = 1;
  return (
    <div className="n-site">
      <SiteHeader />
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <div className="n-formbox decl-box">
            <div className="main">
              <span className="n-eyebrow">Dotazník klienta · zákon č. 297/2008 Z. z.</span>
              {!d && !err && <p>Načítavam…</p>}
              {err && !d && <div className="n-err">{err}</div>}
              {d && done && (
                <>
                  <h2 className="n-h2 sm">Ďakujeme, dotazník je odoslaný.</h2>
                  <p>Odoslané {new Date(done.at).toLocaleString("sk-SK")}. Odtlačok: <code>{done.hash.slice(0, 16)}…</code>. {d.orgName || "Povinná osoba"} vás bude kontaktovať, ak bude potrebovať doklady. Okno môžete zavrieť.</p>
                </>
              )}
              {d && !done && d.status !== "open" && (
                <div className="n-err">{d.status === "expired" ? "Platnosť odkazu uplynula. Požiadajte o nový odkaz." : `Dotazník už bol odoslaný${d.submittedAt ? ` ${new Date(d.submittedAt).toLocaleString("sk-SK")}` : ""}.`}</div>
              )}
              {d && !done && d.status === "open" && (
                <form onSubmit={submit}>
                  <h2 style={{ fontSize: 32, letterSpacing: "-0.04em", lineHeight: 1.05 }}>Dotazník pred začatím spolupráce</h2>
                  <p style={{ margin: 0, color: "var(--b-body)" }}>
                    {d.orgName ? <>Spoločnosť <b>{d.orgName}</b></> : "Povinná osoba"} je podľa zákona o ochrane pred legalizáciou príjmov z trestnej činnosti povinná klienta identifikovať a poznať účel spolupráce.
                    Vyplnenie trvá asi 5 minút. Odkaz platí do {day(d.expiresAt)}. Doklady (napr. kópiu dokladu totožnosti) od vás prípadne vyžiada osobitne.
                  </p>

                  <fieldset className="decl-fs">
                    <legend>{n++}. Kto je klient</legend>
                    <label className="n-cb"><input type="radio" name="ct" value="PO" checked={po} onChange={set("clientType")} required /> <span>Firma alebo podnikateľ s IČO</span></label>
                    <label className="n-cb"><input type="radio" name="ct" value="FO" checked={fo} onChange={set("clientType")} /> <span>Fyzická osoba (nepodnikateľ)</span></label>
                    {po && (
                      <div className="n-row">
                        <div className="n-field" style={{ flex: "0 1 160px" }}><label>IČO</label><input value={f.ico} onChange={set("ico")} required inputMode="numeric" /></div>
                        <div className="n-field"><label>Obchodné meno</label><input value={f.company} onChange={set("company")} /></div>
                      </div>
                    )}
                    {fo && (
                      <>
                        <div className="n-row">
                          <div className="n-field"><label>Meno a priezvisko</label><input value={f.name} onChange={set("name")} required autoComplete="name" /></div>
                          <div className="n-field" style={{ flex: "0 1 170px" }}><label>Dátum narodenia</label><input type="date" value={f.dob} onChange={set("dob")} required /></div>
                          <div className="n-field" style={{ flex: "0 1 180px" }}><label>Štátna príslušnosť</label><input value={f.nationality} onChange={set("nationality")} /></div>
                        </div>
                        <div className="n-field"><label>Adresa trvalého pobytu</label><input value={f.address} onChange={set("address")} autoComplete="street-address" /></div>
                        <div className="n-row">
                          <div className="n-field"><label>Doklad totožnosti – druh a číslo</label><input value={f.idDocument} onChange={set("idDocument")} required placeholder="napr. občiansky preukaz EA123456" /></div>
                          <div className="n-field" style={{ flex: "0 1 170px" }}><label>Platný do</label><input type="date" value={f.idValidUntil} onChange={set("idValidUntil")} /></div>
                        </div>
                      </>
                    )}
                  </fieldset>

                  {f.clientType && (
                    <>
                      <fieldset className="decl-fs">
                        <legend>{n++}. Kto za klienta koná</legend>
                        <select value={f.actingRole || (fo ? "client" : "statutory")} onChange={set("actingRole")} aria-label="Vzťah ku klientovi">
                          {fo && <option value="client">konám sám za seba</option>}
                          {po && <option value="statutory">štatutárny orgán (konateľ, člen predstavenstva…)</option>}
                          <option value="proxy">splnomocnenec na základe plnej moci</option>
                          {fo && <option value="legal_rep">zákonný zástupca</option>}
                        </select>
                        {!(fo && (f.actingRole || "client") === "client") && (
                          <div className="n-row">
                            <div className="n-field"><label>Meno a priezvisko osoby, ktorá koná</label><input value={f.actingName} onChange={set("actingName")} required /></div>
                            <div className="n-field" style={{ flex: "0 1 170px" }}><label>Dátum narodenia</label><input type="date" value={f.actingDob} onChange={set("actingDob")} /></div>
                          </div>
                        )}
                      </fieldset>

                      {po && (
                        <fieldset className="decl-fs">
                          <legend>{n++}. Koneční užívatelia výhod</legend>
                          <p className="decl-hint">Fyzické osoby, ktoré firmu vlastnia alebo ovládajú (najmenej 25 % podielu alebo hlasovacích práv, právo menovať štatutára, iný rozhodujúci vplyv) alebo v ktorých prospech firma koná.</p>
                          {kuv.map((k, i) => (
                            <div className="n-row decl-kuv" key={i}>
                              <div className="n-field" style={{ flex: "2 1 200px" }}><label>Meno a priezvisko</label><input value={k.name} onChange={(e) => setK(i, "name", e.target.value)} required={i === 0} /></div>
                              <div className="n-field" style={{ flex: "0 1 150px" }}><label>Dátum narodenia</label><input type="date" value={k.dob || ""} onChange={(e) => setK(i, "dob", e.target.value)} /></div>
                              <div className="n-field" style={{ flex: "2 1 200px" }}><label>Trvalý pobyt</label><input value={k.residence || ""} onChange={(e) => setK(i, "residence", e.target.value)} /></div>
                              <div className="n-field" style={{ flex: "1 1 120px" }}><label>Štátna príslušnosť</label><input value={k.nationality || ""} onChange={(e) => setK(i, "nationality", e.target.value)} /></div>
                              <div className="n-field" style={{ flex: "1 1 120px" }}><label>Podiel / dôvod</label><input value={k.share || ""} onChange={(e) => setK(i, "share", e.target.value)} /></div>
                              {kuv.length > 1 && <button type="button" className="n-btn ghost decl-x" onClick={() => setKuv((x) => x.filter((_, j) => j !== i))}>Odstrániť</button>}
                            </div>
                          ))}
                          {kuv.length < 12 && <button type="button" className="n-btn ghost" onClick={() => setKuv((x) => [...x, { name: "" }])}>+ Pridať osobu</button>}
                        </fieldset>
                      )}

                      <fieldset className="decl-fs">
                        <legend>{n++}. Spolupráca a pôvod prostriedkov</legend>
                        <div className="n-field"><label>Účel a povaha spolupráce</label><textarea value={f.purpose} onChange={set("purpose")} required placeholder="napr. vedenie účtovníctva s.r.o., kúpa bytu, dodávka tovaru" /></div>
                        <div className="n-row">
                          <div className="n-field" style={{ flex: "1 1 220px" }}><label>Druh</label>
                            <select value={f.relation} onChange={set("relation")}><option value="business">dlhodobá spolupráca</option><option value="occasional">jednorazový obchod</option></select>
                          </div>
                          <div className="n-field" style={{ flex: "1 1 220px" }}><label>Predpokladaná hodnota (€, nepovinné)</label><input value={f.value} onChange={set("value")} inputMode="decimal" /></div>
                        </div>
                        <p className="decl-hint" style={{ marginBottom: 4 }}>Budete platiť alebo prijímať hotovosť 10 000 € a viac?</p>
                        <label className="n-cb"><input type="radio" name="cash" value="no" checked={f.cash === "no"} onChange={set("cash")} required /> <span>Nie</span></label>
                        <label className="n-cb"><input type="radio" name="cash" value="yes" checked={f.cash === "yes"} onChange={set("cash")} /> <span>Áno</span></label>
                        <div className="n-row">
                          <div className="n-field" style={{ flex: "1 1 220px" }}><label>Pôvod prostriedkov</label>
                            <select value={f.fundsType} onChange={set("fundsType")}><option value="">vyberte…</option>{FUNDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                          </div>
                          <div className="n-field" style={{ flex: "2 1 300px" }}><label>Bližšie</label><input value={f.sourceOfFunds} onChange={set("sourceOfFunds")} required placeholder="napr. tržby z predaja tovaru, hypotéka v banke X" /></div>
                        </div>
                      </fieldset>

                      <fieldset className="decl-fs">
                        <legend>{n++}. Politicky exponovaná osoba</legend>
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
                        <legend>{n++}. Konanie vo vlastnom mene</legend>
                        <label className="n-cb"><input type="radio" name="own" value="yes" checked={f.ownBehalf === "yes"} onChange={set("ownBehalf")} required /> <span>{po ? "Klient koná" : "Konám"} vo vlastnom mene a na vlastný účet.</span></label>
                        <label className="n-cb"><input type="radio" name="own" value="no" checked={f.ownBehalf === "no"} onChange={set("ownBehalf")} /> <span>{po ? "Klient koná" : "Konám"} v mene alebo na účet inej osoby.</span></label>
                        {f.ownBehalf === "no" && <div className="n-field"><label>Osoba, v mene ktorej sa koná (meno / obchodné meno, IČO alebo dátum narodenia)</label><input value={f.onBehalfOf} onChange={set("onBehalfOf")} required /></div>}
                      </fieldset>

                      <fieldset className="decl-fs">
                        <legend>Kontakt a potvrdenie</legend>
                        <div className="n-row">
                          <div className="n-field"><label>E-mail</label><input type="email" value={f.email} onChange={set("email")} autoComplete="email" /></div>
                          <div className="n-field"><label>Telefón</label><input value={f.phone} onChange={set("phone")} autoComplete="tel" /></div>
                        </div>
                        <div className="n-row">
                          <div className="n-field"><label>Meno a priezvisko</label><input value={f.signerName} onChange={set("signerName")} required autoComplete="name" /></div>
                          {po && <div className="n-field"><label>Funkcia / vzťah ku klientovi</label><input value={f.signerRole} onChange={set("signerRole")} placeholder="napr. konateľ, splnomocnenec" /></div>}
                          <div className="n-field" style={{ flex: "0 1 200px" }}><label>Miesto</label><input value={f.place} onChange={set("place")} /></div>
                        </div>
                        <div className="n-field"><label>Poznámka (nepovinné)</label><textarea value={f.note} onChange={set("note")} /></div>
                        <label className="n-cb">
                          <input type="checkbox" checked={f.confirm} onChange={set("confirm")} required />
                          <span>Vyhlasujem, že uvedené údaje sú pravdivé, úplné a aktuálne, a zaväzujem sa bezodkladne oznámiť ich zmenu. Beriem na vedomie, že povinná osoba spracúva tieto údaje na plnenie povinností podľa zákona č. 297/2008 Z. z.</span>
                        </label>
                      </fieldset>
                      {err && <div className="n-err">{err}</div>}
                      <div className="n-actions" style={{ alignItems: "center" }}>
                        <button className="n-btn" disabled={busy}>{busy ? "Odosielam…" : "Odoslať dotazník"}</button>
                        <span style={{ fontSize: 13, color: "var(--b-muted)" }}>Uloží sa čas, IP adresa a odtlačok dotazníka. Po odoslaní už odkaz nejde použiť.</span>
                      </div>
                    </>
                  )}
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
