"use client";

import { useEffect, useState } from "react";
import { OPERATOR, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { AML_INCLUDES, AML_PLANS, BILLING_NOTE, LAWYER_FEE_NOTE, ONE_OFF_PRICES, TIERS, TRAININGS, eur } from "../components/site/pricing";
import { Acc, Kicker, PriceCards, SecHead, WhyBuy } from "../components/site/ui";
import { ListsUpdated } from "../components/site/live";

/** Plány objednávky (27. 12. 2026): balíky Štart / Pro / Premium, AML, školenie, na mieru, jednorazové overenie. */
type Plan = "start" | "pro" | "premium" | "aml" | "skolenie" | "namieru" | "jednorazove";
const PLANS: Plan[] = ["start", "pro", "premium", "aml", "skolenie", "namieru", "jednorazove"];
const e0 = (n: number) => `${n.toLocaleString("sk-SK")} €`;
const TRAINING_OPT: Record<string, string> = { obozretne: "Obozretne – preverovanie partnerov (60 min)", aml: "AML – povinnosti povinnej osoby (60 min)", oboje: "Oboje (90 min)" };

export default function OrderPage() {
  const [plan, setPlan] = useState<Plan>("start");
  const [option, setOption] = useState("10");
  const [amlAddon, setAmlAddon] = useState(false);
  const [yearly, setYearly] = useState(false);
  const [startVariant, setStartVariant] = useState(0);
  const [f, setF] = useState({ company: "", ico: "", contactName: "", email: "", phone: "", users: "2", message: "", consent: false, website: "" });
  const [oneOff, setOneOff] = useState<string>("partner");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const DEFAULT_OPTION: Record<Plan, string> = { start: "10", pro: "", premium: "", aml: "aml-5", skolenie: "obozretne", namieru: "", jednorazove: "" };
  function choose(p: Plan, opt?: string, scroll = true) {
    setPlan(p);
    setOption(opt ?? DEFAULT_OPTION[p]);
    if (p !== "start" && p !== "pro") setAmlAddon(false);
    if (scroll) setTimeout(() => document.getElementById("objednavka")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  }

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    let p = q.get("plan") || "";
    // staršie odkazy: standard / rozsirene / balik=aml…
    if (p === "standard") p = "start";
    if (p === "rozsirene") p = "pro";
    const b = q.get("balik");
    if (b && b.startsWith("aml")) p = "aml";
    if (p === "aml" && q.get("druh") === "aml" && !b) p = "jednorazove";
    const d = q.get("druh");
    if (d && ONE_OFF_PRICES.some((x) => x.key === d)) { setOneOff(d); if (!p) p = "jednorazove"; }
    const c = q.get("ciel");
    if (c) { setTarget(c.slice(0, 200)); if (!p) p = "jednorazove"; }
    if ((PLANS as string[]).includes(p)) {
      const opt = q.get("variant") || q.get("skolenie") || (b === "aml-docs" ? "aml-docs" : undefined) || undefined;
      choose(p as Plan, opt, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const body = { ...f, plan, option, amlAddon, yearly, ...(plan === "jednorazove" ? { oneOff, target, users: "1" } : {}) };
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
      <b><input type="radio" name="plan" checked={plan === k} onChange={() => choose(k, undefined, false)} /> {title}</b>
      <small>{note}</small>
    </label>
  );
  const isPackage = plan === "start" || plan === "pro" || plan === "premium" || plan === "aml";

  return (
    <div className="n-site">
      <SiteHeader active="order" />
      <section className="n-hero">
        <div className="n-wrap">
          <Kicker left="Cenník a objednávka" right={<ListsUpdated />} />
          <h1 className="n-h1 mid">Jedno overenie<br /><Acc>alebo celý tím.</Acc></h1>
          <p className="n-lead" style={{ marginTop: 20 }}>Jednotlivé overenie bez zmluvy. Pri pravidelnom overovaní balík od 39 € mesačne, AML od 29 € mesačne. Neviete si vybrať? Pripravíme balík na mieru.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
            <a className="n-btn" href="#balik">Vybrať balík →</a>
            <a className="n-btn ghost" href="#objednavka" onClick={() => choose("namieru", undefined, false)}>Balík na mieru</a>
          </div>
        </div>
      </section>

      <section style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <PriceCards cta />
          <p className="n-note" style={{ marginTop: 14 }}>Cenu jednorazového overenia odpočítame z prvej faktúry, ak do 30 dní objednáte balík.</p>
        </div>
      </section>

      <section className="n-sec">
        <div className="n-wrap">
          <SecHead title="Prečo sa" accent="to oplatí." side="Preverenie stojí pár eur. Chyba pri výbere partnera alebo pri AML kontrole stojí násobne viac." />
          <WhyBuy />
        </div>
      </section>

      <section className="n-sec" id="balik">
        <div className="n-wrap">
          <SecHead title="Balíky" accent="na zmluvu." side="Všetky balíky preverujú všetkých 21 registrov a zdrojov – líšia sa objemom a funkciami. Ceny mesačne bez DPH." />
          <div className="n-pkgs n-pkgs3">
            {TIERS.map((t) => {
              const v = t.key === "start" ? t.variants[startVariant] : t.variants[0];
              const dark = t.key === "pro";
              return (
                <div key={t.key} className={dark ? "ext" : undefined}>
                  {dark && <span className="n-pkg-badge">Najčastejšia voľba</span>}
                  <div className="t"><h3>{t.name}</h3></div>
                  <div className="n-pkg-price"><b>{t.key === "premium" ? `od ${e0(v.price)}` : e0(v.price)}</b><span> / mesiac</span></div>
                  {t.key === "start" && (
                    <div className="n-pkg-variants" role="group" aria-label="Počet preverení mesačne">
                      {t.variants.map((x, i) => (
                        <button key={String(x.checks)} type="button" className={i === startVariant ? "on" : undefined} onClick={() => setStartVariant(i)}>{x.checks} preverení</button>
                      ))}
                    </div>
                  )}
                  <small className="n-pkg-meta">
                    {v.checks === "neobmedzene" ? "neobmedzene preverení" : `${v.checks} preverení mesačne`} · {t.users} {t.users < 5 ? "používatelia" : "používateľov"}
                    {v.over ? ` · nad limit ${eur(v.over)}` : ""}
                  </small>
                  <p>{t.lead}</p>
                  {t.items.map((it) => <div key={it} className={`n-check${dark ? " plus" : ""}`}>{it}</div>)}
                  {t.key === "premium" && <div className="n-fee">{LAWYER_FEE_NOTE}</div>}
                  {t.note && <small className="n-pkg-meta">{t.note}</small>}
                  <button type="button" className={`n-btn${dark ? " light" : " dark"} n-pkg-cta`} onClick={() => choose(t.key, t.key === "start" ? String(t.variants[startVariant].checks) : undefined)}>
                    Nezáväzná objednávka →
                  </button>
                </div>
              );
            })}
          </div>
          <p className="n-note" style={{ marginTop: 18 }}>{BILLING_NOTE}</p>
        </div>
      </section>

      <section className="n-sec" id="aml">
        <div className="n-wrap">
          <SecHead title="AML pre" accent="povinné osoby." side="Overovanie klientov mesačne – samostatne alebo k balíku. Program vlastnej činnosti jednorazovo." />
          <div className="n-addons-grid n-aml-grid">
            {AML_PLANS.map((a) => (
              <div key={a.key} className="n-aml-card">
                <b>{a.name}</b>
                <span className="n-aml-price">{a.price}</span>
                <span>{a.text}</span>
                <button type="button" className="n-btn ghost sm" onClick={() => (a.key === "aml-addon" ? (choose("start", "10"), setAmlAddon(true)) : choose("aml", a.key))}>Objednať →</button>
              </div>
            ))}
          </div>
          <p className="n-note" style={{ marginTop: 18 }}>{AML_INCLUDES} <a href="/aml-baliky">Viac o AML →</a></p>
        </div>
      </section>

      <section className="n-sec" id="skolenia">
        <div className="n-wrap">
          <SecHead title="Školenia" accent="s právnikom." side="60 alebo 90 minút vo vašej firme v Bratislavskom kraji alebo online. Vždy ho vedie osoba s právnickým vzdelaním." />
          <div className="n-table-wrap">
            <table className="n-table">
              <thead>
                <tr><th>Školenie</th><th>Bez balíka</th><th>So Štartom alebo AML</th><th>S Pro</th><th>Premium</th><th></th></tr>
              </thead>
              <tbody>
                {TRAININGS.map((t, i) => (
                  <tr key={t.name}>
                    <td><b>{t.name}</b><small>{t.length}</small></td>
                    <td>{e0(t.alone)}</td>
                    <td>{e0(t.start)}</td>
                    <td>{e0(t.pro)}</td>
                    <td>{t.premium}</td>
                    <td><button type="button" className="n-btn ghost sm" onClick={() => choose("skolenie", ["obozretne", "aml", "oboje"][i])}>Objednať</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="n-note" style={{ marginTop: 14 }}>Ceny jednorazovo bez DPH. Mimo Bratislavského kraja cestovné podľa dohody. Kto do 30 dní po školení objedná balík, rozdiel oproti cene s balíkom odpočítame. AML školenie môže slúžiť ako ročná odborná príprava zamestnancov.</p>
          <div className="n-strip">
            <div><span className="n-eyebrow">Balík na mieru</span><b>Neviete si vybrať alebo potrebujete niečo iné? Pripravíme balík podľa vašich požiadaviek.</b></div>
            <button type="button" className="n-btn dark" onClick={() => choose("namieru")}>Kontaktujte nás →</button>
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
                  <h2 style={{ fontSize: 40, letterSpacing: "-0.045em", lineHeight: 1 }}>{plan === "jednorazove" ? <>Jednorazové <Acc>overenie.</Acc></> : plan === "skolenie" ? <>Objednávka <Acc>školenia.</Acc></> : plan === "namieru" ? <>Balík <Acc>na mieru.</Acc></> : <>Nezáväzná <Acc>objednávka.</Acc></>}</h2>
                  <span style={{ fontSize: 15, color: "var(--b-body)" }}>
                    {plan === "jednorazove" ? "Kým spustíme okamžitú platbu na webe, jednorazové overenie vybavíme cez túto objednávku – výsledok a faktúru pošleme na e-mail." : plan === "skolenie" ? "Ozveme sa do jedného pracovného dňa a dohodneme termín a miesto." : plan === "namieru" ? "Napíšte, čo potrebujete – do jedného pracovného dňa pošleme návrh." : "Objednávka je nezáväzná. Do jedného pracovného dňa pošleme zmluvu na podpis."}
                  </span>
                </div>
                <div className="n-plans">
                  {planCard("start", "Štart", "od 39 € mesačne – 10, 25 alebo 50 preverení")}
                  {planCard("pro", "Pro", "249 € mesačne – Strážca, spätné preverenie")}
                  {planCard("premium", "Premium", "od 449 € mesačne – všetko vrátane AML a školenia")}
                  {planCard("aml", "AML", "od 29 € mesačne alebo AML podklady")}
                  {planCard("skolenie", "Školenie", "od 199 € – Obozretne, AML alebo oboje")}
                  {planCard("namieru", "Na mieru", "podľa vašich požiadaviek")}
                  {planCard("jednorazove", "Jednorazové overenie", `bez zmluvy, od ${eur(ONE_OFF_PRICES[0].price)}`)}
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
                {(plan === "start" || plan === "aml" || plan === "skolenie") && (
                  <div className="n-row">
                    <div className="n-field" style={{ flex: "0 1 360px" }}>
                      <label htmlFor="o-opt">{plan === "start" ? "Počet preverení mesačne" : plan === "aml" ? "AML" : "Školenie"}</label>
                      <select id="o-opt" value={option} onChange={(e) => setOption(e.target.value)}>
                        {plan === "start" && TIERS[0].variants.map((v) => <option key={String(v.checks)} value={String(v.checks)}>{v.checks} preverení – {e0(v.price)} mesačne</option>)}
                        {plan === "aml" && AML_PLANS.filter((a) => a.key !== "aml-addon").map((a) => <option key={a.key} value={a.key}>{a.name} – {a.price}</option>)}
                        {plan === "skolenie" && Object.entries(TRAINING_OPT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </div>
                  </div>
                )}
                {isPackage && (
                  <div className="n-row">
                    <div className="n-field" style={{ flex: "0 1 280px" }}>
                      <label htmlFor="o-users">Počet poverených zamestnancov</label>
                      <select id="o-users" value={f.users} onChange={set("users")}>
                        {["1", "2", "3", "5", "10", "20", "50"].map((n) => <option key={n} value={n}>{n} {n === "1" ? "používateľ" : +n < 5 ? "používatelia" : "používateľov"}</option>)}
                      </select>
                    </div>
                  </div>
                )}
                {(plan === "start" || plan === "pro") && <label className="n-cb"><input type="checkbox" checked={amlAddon} onChange={(e) => setAmlAddon(e.target.checked)} /> Pridať AML overovanie klientov (+39 € mesačne, 20 overení)</label>}
                {isPackage && option !== "aml-docs" && <label className="n-cb"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} /> Ročná platba vopred – 2 mesiace zadarmo</label>}
                <div className="n-field"><label htmlFor="o-msg">Poznámka (nepovinné)</label><textarea id="o-msg" value={f.message} onChange={set("message")} placeholder={plan === "jednorazove" ? "Napr. fakturačné údaje, ak sa líšia" : plan === "skolenie" ? "Kde a kedy (mesto, online), počet účastníkov" : plan === "namieru" ? "Čo potrebujete – počet preverení, používateľov, skupina firiem, AML…" : "Napr. odvetvie, počet partnerov, otázky…"} /></div>
                <div aria-hidden style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }}><input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></div>
                <label className="n-cb">
                  <input type="checkbox" required checked={f.consent} onChange={set("consent")} />
                  <span>Súhlasím so spracovaním uvedených údajov spoločnosťou {OPERATOR.name} na účel vybavenia objednávky{plan === "jednorazove" || plan === "skolenie" ? "" : " a prípravy zmluvy"}.</span>
                </label>
                {err && <div className="n-err">{err}</div>}
                <div className="n-actions" style={{ alignItems: "center" }}>
                  <button className="n-btn" disabled={busy}>{busy ? "Odosielam…" : plan === "jednorazove" ? `Objednať overenie · ${eur(one.price)}` : plan === "namieru" ? "Odoslať požiadavku" : "Odoslať nezáväznú objednávku"}</button>
                  <span style={{ fontSize: 13, color: "var(--b-muted)" }}>{plan === "jednorazove" || plan === "skolenie" ? "Ceny bez DPH." : "Ceny bez DPH, nezáväzné do podpisu zmluvy."}</span>
                </div>
              </form>
            )}
            <aside>
              <span className="n-eyebrow">Čo bude ďalej</span>
              {plan === "jednorazove" ? (
                <div className="n-steps3">
                  <b className="k">1</b><span><b>Odošlete objednávku</b><small>druh overenia a koho preveriť</small></span>
                  <b className="k">2</b><span><b>Preveríme a pošleme výsledok</b><small>protokol s pečaťou a faktúru na e-mail</small></span>
                  <b className="k">3</b><span><b>Čoskoro rýchlejšie</b><small>okamžitá platba a protokol hneď na stiahnutie</small></span>
                </div>
              ) : (
                <div className="n-steps3">
                  <b className="k">1</b><span><b>Odošlete objednávku</b><small>{plan === "skolenie" ? "druh školenia, miesto, kontakt" : plan === "namieru" ? "čo potrebujete" : "balík, počet zamestnancov, kontakt"}</small></span>
                  <b className="k">2</b><span><b>Do jedného pracovného dňa</b><small>{plan === "skolenie" ? "dohodneme termín" : plan === "namieru" ? "návrh balíka a ceny" : "zmluva na podpis"}</small></span>
                  <b className="k">3</b><span><b>{plan === "skolenie" ? "Školenie" : "Po podpise zmluvy"}</b><small>{plan === "skolenie" ? "vo firme alebo online, faktúra po školení" : "prístupy do klientskej sekcie ešte v ten deň"}</small></span>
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
