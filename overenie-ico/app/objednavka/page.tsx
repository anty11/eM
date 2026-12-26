"use client";

import { useEffect, useState } from "react";
import { OPERATOR, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { LAWYER_FEE_NOTE, ONE_OFF_PRICES, PACKAGES, ADDONS, eur } from "../components/site/pricing";
import { Acc, Kicker, PriceCards, SecHead, WhyBuy } from "../components/site/ui";
import { ListsUpdated } from "../components/site/live";

/** standard = základný balík, rozsirene = rozšírený balík, jednorazove = jedno overenie (kým nie je platba kartou, ide cez objednávku). */
type Plan = "standard" | "rozsirene" | "jednorazove";

export default function OrderPage() {
  const [plan, setPlan] = useState<Plan>("rozsirene");
  const [f, setF] = useState({ company: "", ico: "", contactName: "", email: "", phone: "", users: "3", volume: "", message: "", consent: false, strazca: false, website: "" });
  const [oneOff, setOneOff] = useState<string>("partner");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const p = q.get("plan");
    if (p === "rozsirene" || p === "standard" || p === "jednorazove") setPlan(p);
    if (p === "aml") setPlan("jednorazove");
    const d = q.get("druh");
    if (d && ONE_OFF_PRICES.some((x) => x.key === d)) setOneOff(d);
    if (p === "aml") setOneOff("aml");
    const c = q.get("ciel");
    if (c) setTarget(c.slice(0, 200));
    const b = q.get("balik");
    const AML_TIER: Record<string, string> = { aml: "AML balík", "aml-start": "AML Štart", "aml-standard": "AML Štandard", "aml-advokat": "AML s advokátom" };
    if (b && AML_TIER[b]) {
      setPlan("rozsirene");
      setF((s) => ({ ...s, message: s.message || `Mám záujem o ${AML_TIER[b]} (program vlastnej činnosti, školenia, preverenie klientov). Prosím o cenovú ponuku.` }));
    }
    if (p) setTimeout(() => document.getElementById("objednavka")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const body = { ...f, plan, ...(plan === "jednorazove" ? { oneOff, target, users: "1" } : {}) };
      const r = await fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setDone(j.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const one = ONE_OFF_PRICES.find((p) => p.key === oneOff) || ONE_OFF_PRICES[1];
  const planCard = (k: Plan, title: string, note: string) => (
    <label className={plan === k ? "on" : undefined}>
      <b><input type="radio" name="plan" checked={plan === k} onChange={() => setPlan(k)} /> {title}</b>
      <small>{note}</small>
    </label>
  );

  return (
    <div className="n-site">
      <SiteHeader active="order" />
      <section className="n-hero">
        <div className="n-wrap">
          <Kicker left="Cenník a objednávka" right={<ListsUpdated />} />
          <h1 className="n-h1 mid">Jedno overenie<br /><Acc>alebo celý tím.</Acc></h1>
          <p className="n-lead" style={{ marginTop: 20 }}>Jednotlivé overenie bez zmluvy. Pri pravidelnom overovaní si vyberiete základný alebo rozšírený balík na zmluvu – cenu pošleme na vyžiadanie podľa rozsahu.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
            <a className="n-btn" href="#objednavka" onClick={() => setPlan((x) => (x === "jednorazove" ? "standard" : x))}>Nezáväzná objednávka balíka →</a>
            <a className="n-btn ghost" href="#balik">Porovnať balíky</a>
          </div>
        </div>
      </section>

      <section style={{ paddingTop: 44 }}>
        <div className="n-wrap"><PriceCards cta /></div>
      </section>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="Prečo sa" accent="to oplatí." side="Preverenie stojí pár eur. Chyba pri výbere partnera alebo pri AML kontrole stojí násobne viac." />
          <WhyBuy />
        </div>
      </section>

      <section className="n-sec" id="balik">
        <div className="n-wrap">
          <SecHead title="Balíky" accent="na zmluvu." side="Pre firmy a kancelárie, ktoré overujú pravidelne. Vyberiete základný alebo rozšírený balík; počet overení, zamestnancov aj cenu dohodneme." />
          <div className="n-pkgs">
            {(["zakladny", "rozsirene"] as const).map((k) => {
              const p = PACKAGES[k];
              return (
                <div key={k} className={k === "rozsirene" ? "ext" : undefined}>
                  {k === "rozsirene" && <span className="n-pkg-badge">Najviac možností</span>}
                  <div className="t"><h3>{p.name}</h3><span>cena na vyžiadanie</span></div>
                  <p>{p.lead}</p>
                  {p.items.map((t) => <div key={t} className={`n-check${k === "rozsirene" ? " plus" : ""}`}>{t}</div>)}
                  {k === "rozsirene" && <div className="n-fee"><b>{LAWYER_FEE_NOTE.split(". ")[0]}.</b> {LAWYER_FEE_NOTE.split(". ").slice(1).join(". ")}</div>}
                  <button
                    type="button"
                    className={`n-btn${k === "rozsirene" ? " light" : " dark"} n-pkg-cta`}
                    onClick={() => { setPlan(k === "rozsirene" ? "rozsirene" : "standard"); document.getElementById("objednavka")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
                  >
                    Nezáväzná objednávka – {p.name.toLowerCase()} balík →
                  </button>
                </div>
              );
            })}
          </div>
          <div className="n-addons">
            <span className="n-eyebrow">Doplnky za poplatok</span>
            <div className="n-addons-grid">
              {ADDONS.map((a) => (
                <div key={a.name}>
                  <b>{a.name}{a.only ? <small> · {a.only}</small> : null}</b>
                  <span>{a.text}</span>
                </div>
              ))}
            </div>
            <span className="n-addons-note">Cena na vyžiadanie – uveďte v poznámke objednávky, o ktorý doplnok máte záujem.</span>
          </div>
        </div>
      </section>

      <section className="n-sec last" id="objednavka">
        <div className="n-wrap">
          <div className="n-formbox">
            {done ? (
              <div className="main">
                <h2 className="n-h2 sm">Ďakujeme,<br /><Acc>objednávku sme prijali.</Acc></h2>
                <p style={{ margin: 0, fontSize: 18 }}>Číslo objednávky <b>{done}</b>. Na uvedený e-mail vám napíšeme do jedného pracovného dňa.</p>
                <p style={{ margin: 0, color: "var(--b-body)" }}>Ak potrebujete niečo riešiť skôr, napíšte na <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a> a uveďte číslo objednávky.</p>
                <div><a className="n-btn ghost" href="/">Späť na úvod</a></div>
              </div>
            ) : (
              <form onSubmit={submit}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <h2 style={{ fontSize: 40, letterSpacing: "-0.045em", lineHeight: 1 }}>{plan === "jednorazove" ? <>Jednorazové <Acc>overenie.</Acc></> : <>Nezáväzná objednávka <Acc>balíka.</Acc></>}</h2>
                  <span style={{ fontSize: 15, color: "var(--b-body)" }}>
                    {plan === "jednorazove" ? "Kým spustíme platbu kartou, jednorazové overenie vybavíme cez túto objednávku – výsledok a faktúru pošleme na e-mail." : "Objednávka je nezáväzná. Do jedného pracovného dňa pošleme cenovú ponuku a zmluvu."}
                  </span>
                </div>
                <div className="n-plans">
                  {planCard("standard", "Základný balík", "preverenie partnerov, AML, protokol, databáza preverení")}
                  {planCard("rozsirene", "Rozšírený balík", "+ neverejné registre, spätné preverenie, školenie; advokát podľa hodinovej sadzby")}
                  {planCard("jednorazove", "Jednorazové overenie", `bez zmluvy, od ${eur(ONE_OFF_PRICES[0].price)} bez DPH`)}
                </div>
                {plan === "jednorazove" && (
                  <div className="n-row">
                    <div className="n-field" style={{ flex: "1 1 260px" }}>
                      <label htmlFor="o-kind">Druh overenia</label>
                      <select id="o-kind" value={oneOff} onChange={(e) => setOneOff(e.target.value)}>
                        {ONE_OFF_PRICES.map((p) => <option key={p.key} value={p.key}>{p.name} – {eur(p.price)}</option>)}
                      </select>
                    </div>
                    <div className="n-field" style={{ flex: "2 1 320px" }}>
                      <label htmlFor="o-target">Koho preveriť (IČO alebo meno a dátum narodenia)</label>
                      <input id="o-target" required value={target} onChange={(e) => setTarget(e.target.value)} placeholder="IČO firmy alebo meno a dátum narodenia" />
                    </div>
                  </div>
                )}
                <div className="n-row">
                  <div className="n-field"><label htmlFor="o-company">{plan === "jednorazove" ? "Objednávateľ (firma alebo meno)" : "Spoločnosť (objednávateľ)"}</label><input id="o-company" required value={f.company} onChange={set("company")} placeholder="Názov podľa obchodného registra" /></div>
                  <div className="n-field" style={{ flex: "0 1 200px" }}><label htmlFor="o-ico">IČO</label><input id="o-ico" inputMode="numeric" value={f.ico} onChange={set("ico")} placeholder="8 číslic" /></div>
                </div>
                <div className="n-row">
                  <div className="n-field"><label htmlFor="o-name">Kontaktná osoba</label><input id="o-name" required value={f.contactName} onChange={set("contactName")} placeholder="Meno a priezvisko" /></div>
                  <div className="n-field"><label htmlFor="o-email">E-mail</label><input id="o-email" required type="email" value={f.email} onChange={set("email")} placeholder="meno@firma.sk" /></div>
                  <div className="n-field" style={{ flex: "0 1 220px" }}><label htmlFor="o-phone">Telefón</label><input id="o-phone" type="tel" value={f.phone} onChange={set("phone")} placeholder="+421 …" /></div>
                </div>
                {plan !== "jednorazove" && (
                  <>
                    <div className="n-row">
                      <div className="n-field" style={{ flex: "0 1 280px" }}>
                        <label htmlFor="o-users">Počet poverených zamestnancov</label>
                        <select id="o-users" value={f.users} onChange={set("users")}>
                          {["1", "2", "3", "5", "10", "20", "50"].map((n) => <option key={n} value={n}>{n} {n === "1" ? "používateľ" : +n < 5 ? "používatelia" : "používateľov"}</option>)}
                        </select>
                      </div>
                      <div className="n-field" style={{ flex: "0 1 280px" }}><label htmlFor="o-vol">Odhad overení mesačne</label><input id="o-vol" value={f.volume} onChange={set("volume")} placeholder="napr. 20 – 50" /></div>
                    </div>
                    <label className="n-cb"><input type="checkbox" checked={f.strazca} onChange={set("strazca")} /> Mám záujem o Strážcu (opakovaná kontrola partnerov)</label>
                  </>
                )}
                <div className="n-field"><label htmlFor="o-msg">Poznámka (nepovinné)</label><textarea id="o-msg" value={f.message} onChange={set("message")} placeholder={plan === "jednorazove" ? "Napr. fakturačné údaje, ak sa líšia" : "Napr. odvetvie, počet dodávateľov, požiadavky na školenie…"} /></div>
                <div aria-hidden style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }}><input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></div>
                <label className="n-cb">
                  <input type="checkbox" required checked={f.consent} onChange={set("consent")} />
                  <span>Súhlasím so spracovaním uvedených údajov spoločnosťou {OPERATOR.name} na účel vybavenia objednávky{plan === "jednorazove" ? "" : " a prípravy zmluvy"}.</span>
                </label>
                {err && <div className="n-err">{err}</div>}
                <div className="n-actions" style={{ alignItems: "center" }}>
                  <button className="n-btn" disabled={busy}>{busy ? "Odosielam…" : plan === "jednorazove" ? `Objednať overenie · ${eur(one.price)}` : "Odoslať nezáväznú objednávku"}</button>
                  <span style={{ fontSize: 13, color: "var(--b-muted)" }}>{plan === "jednorazove" ? "Cena bez DPH." : "Nezáväzné do podpisu zmluvy."}</span>
                </div>
              </form>
            )}
            <aside>
              <span className="n-eyebrow">Čo bude ďalej</span>
              {plan === "jednorazove" ? (
                <div className="n-steps3">
                  <b className="k">1</b><span><b>Odošlete objednávku</b><small>druh overenia a koho preveriť</small></span>
                  <b className="k">2</b><span><b>Preveríme a pošleme výsledok</b><small>protokol s pečaťou a faktúru na e-mail</small></span>
                  <b className="k">3</b><span><b>Čoskoro rýchlejšie</b><small>platba kartou priamo na webe, bez objednávky</small></span>
                </div>
              ) : (
                <div className="n-steps3">
                  <b className="k">1</b><span><b>Odošlete objednávku</b><small>balík, počet zamestnancov, kontakt</small></span>
                  <b className="k">2</b><span><b>Do jedného pracovného dňa</b><small>cenová ponuka a zmluva na e-mail</small></span>
                  <b className="k">3</b><span><b>Po potvrdení zmluvy</b><small>prístupy do klientskej sekcie</small></span>
                </div>
              )}
              <p style={{ margin: "auto 0 0", fontSize: 14, color: "var(--b-body)", lineHeight: 1.5, paddingTop: 16, borderTop: "1px solid var(--b-line)" }}>Otázky: <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></p>
            </aside>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
