"use client";

import { track } from "@vercel/analytics";
import { FO_CONFIRM, FO_PURPOSES } from "@/lib/aml/purpose";
import { useEffect, useState } from "react";
import { OPERATOR } from "./SiteShell";
import { AML_PLANS, ONE_OFF_PRICES, TIERS, TRAININGS, eur } from "./pricing";
import { Acc } from "./ui";

/**
 * Objednávkový formulár (stránka /objednat) v troch krokoch: 1. čo potrebujete (jednorazovo, balík, AML, školenie, na mieru),
 * 2. výber (pri jednorazovom overení IČO s ukážkou firmy alebo osoba pre AML), 3. kontakt a fakturácia.
 * Predvyplní sa z adresy: ?plan=…&variant=… / ?druh=…&ciel=… / ?balik=aml… / ?skolenie=… / ?aml=1
 */
type Plan = "start" | "pro" | "premium" | "aml" | "skolenie" | "namieru" | "jednorazove";
type Kind = "jednorazove" | "balik" | "aml" | "skolenie" | "namieru";
const PLANS: Plan[] = ["start", "pro", "premium", "aml", "skolenie", "namieru", "jednorazove"];
const e0 = (n: number) => `${n.toLocaleString("sk-SK")} €`;
const kindOf = (p: Plan): Kind => (p === "start" || p === "pro" || p === "premium" ? "balik" : p);
const KINDS: { k: Kind; title: string; note: string }[] = [
  { k: "jednorazove", title: "Jednorazové overenie", note: "bez zmluvy, od 9,90 €" },
  { k: "balik", title: "Balík na zmluvu", note: "Štart, Pro, Premium – od 39 € mesačne" },
  { k: "aml", title: "AML", note: "od 29 € mesačne, podklady 199 €" },
  { k: "skolenie", title: "Školenie", note: "s právnikom, od 199 €" },
  { k: "namieru", title: "Na mieru", note: "neviete si vybrať" },
];
const TRAINING_KEYS = ["obozretne", "aml", "oboje"];
type Preview = { ico: string; name: string; address?: string; legalForm?: string; established?: string; terminated?: string } | { error: string } | null;

export default function OrderForm() {
  const [plan, setPlan] = useState<Plan>("start");
  const [option, setOption] = useState("10");
  const [amlAddon, setAmlAddon] = useState(false);
  const [yearly, setYearly] = useState(false);
  const [f, setF] = useState({ company: "", ico: "", contactName: "", email: "", phone: "", users: "2", message: "", consent: false, website: "" });
  const [oneOff, setOneOff] = useState<string>("partner");
  // jednorazové overenie: firma podľa IČO (s ukážkou z registra) alebo fyzická osoba (len AML)
  const [subject, setSubject] = useState<"firma" | "osoba">("firma");
  const [tIco, setTIco] = useState("");
  const [tName, setTName] = useState("");
  const [tDob, setTDob] = useState("");
  const [tPurpose, setTPurpose] = useState("");
  const [tConfirm, setTConfirm] = useState(false);
  const [preview, setPreview] = useState<Preview>(null);
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const kind = kindOf(plan);

  const DEFAULT_OPTION: Record<Plan, string> = { start: "10", pro: "", premium: "", aml: "aml-5", skolenie: "obozretne", namieru: "", jednorazove: "" };
  function choose(p: Plan, opt?: string) {
    setPlan(p);
    setOption(opt ?? DEFAULT_OPTION[p]);
    if (p !== "start" && p !== "pro") setAmlAddon(false);
  }

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    let p = q.get("plan") || "";
    if (p === "standard") p = "start";
    if (p === "rozsirene") p = "pro";
    const b = q.get("balik");
    if (b && b.startsWith("aml")) p = "aml";
    const d = q.get("druh");
    if (d && ONE_OFF_PRICES.some((x) => x.key === d)) { setOneOff(d); if (!p) p = "jednorazove"; }
    const c = (q.get("ciel") || "").trim();
    if (c) {
      if (!p) p = "jednorazove";
      if (/^\d[\d\s]{4,9}$/.test(c)) { setTIco(c.replace(/\s/g, "")); lookup(c); }
      else { setSubject("osoba"); setTName(c.slice(0, 120)); setOneOff("aml"); }
    }
    if (q.get("aml") === "1") setAmlAddon(true);
    if ((PLANS as string[]).includes(p)) choose(p as Plan, q.get("variant") || q.get("skolenie") || (b === "aml-docs" ? "aml-docs" : undefined) || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function lookup(raw = tIco) {
    const ico = raw.replace(/\D/g, "");
    if (ico.length < 6 || ico.length > 8) return setPreview({ error: "IČO má 6 až 8 číslic." });
    setLooking(true);
    setPreview(null);
    try {
      const r = await fetch(`/api/nahlad?ico=${ico}`);
      const j = await r.json().catch(() => ({}));
      setPreview(r.ok ? j : { error: j.error || "Firmu sa nepodarilo načítať – objednávku môžete odoslať aj tak." });
    } catch {
      setPreview({ error: "Firmu sa nepodarilo načítať – objednávku môžete odoslať aj tak." });
    } finally {
      setLooking(false);
    }
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const target = subject === "firma" ? (preview && "name" in preview ? `${preview.name} (IČO ${preview.ico})` : tIco ? `IČO ${tIco.replace(/\D/g, "")}` : "") : `${tName.trim()}${tDob ? `, nar. ${tDob}` : ""}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (plan === "jednorazove" && !target.trim()) return setErr(subject === "firma" ? "Zadajte IČO firmy, ktorú chcete overiť." : "Zadajte meno a dátum narodenia osoby.");
    if (plan === "jednorazove" && subject === "osoba" && !f.ico.replace(/\D/g, "")) return setErr("Overenie fyzickej osoby objednáva len podnikateľ – zadajte IČO objednávateľa.");
    setBusy(true);
    try {
      const body = { ...f, plan, option, amlAddon, yearly, ...(plan === "jednorazove" ? { oneOff: subject === "osoba" ? "aml" : oneOff, target, users: "1", subject, ...(subject === "osoba" ? { purpose: tPurpose, confirmFo: tConfirm } : {}) } : {}) };
      const r = await fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setDone(j.id);
      track("objednavka", { plan, option: option || "", rocne: yearly });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // súhrn ceny pri tlačidle
  const one = ONE_OFF_PRICES.find((p) => p.key === (subject === "osoba" ? "aml" : oneOff)) || ONE_OFF_PRICES[1];
  const tier = TIERS.find((t) => t.key === plan);
  const tierPrice = tier ? (plan === "start" ? tier.variants.find((v) => String(v.checks) === option)?.price || tier.variants[0].price : tier.variants[0].price) : 0;
  const summary =
    plan === "jednorazove" ? `${eur(one.price)} jednorazovo`
    : tier ? `${e0(tierPrice + (amlAddon ? 39 : 0))} mesačne${plan === "premium" ? " (od)" : ""}${yearly ? " · ročne 2 mesiace zadarmo" : ""}`
    : plan === "aml" ? (option === "aml-docs" ? "199 € jednorazovo" : `${option === "aml-20" ? "49 €" : "29 €"} mesačne${yearly ? " · ročne 2 mesiace zadarmo" : ""}`)
    : plan === "skolenie" ? `${e0(TRAININGS[Math.max(0, TRAINING_KEYS.indexOf(option))].alone)} bez balíka (s balíkom menej)`
    : "";
  const usersShown = kind === "balik" || (plan === "aml" && option !== "aml-docs");

  return (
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
              <h2 style={{ fontSize: 36, letterSpacing: "-0.045em", lineHeight: 1 }}>Objednávka</h2>

              <div className="n-step"><span>1</span>Čo potrebujete?</div>
              <div className="n-kinds" role="radiogroup" aria-label="Čo potrebujete">
                {KINDS.map((x) => (
                  <button type="button" key={x.k} role="radio" aria-checked={kind === x.k} className={kind === x.k ? "on" : undefined}
                    onClick={() => choose(x.k === "balik" ? (kind === "balik" ? plan : "start") : (x.k as Plan))}>
                    <b>{x.title}</b><small>{x.note}</small>
                  </button>
                ))}
              </div>

              <div className="n-step"><span>2</span>{kind === "jednorazove" ? "Koho chcete overiť?" : kind === "namieru" ? "Čo potrebujete?" : "Vyberte"}</div>

              {kind === "jednorazove" && (
                <div className="n-once-box">
                  <div className="n-segctl" role="radiogroup" aria-label="Firma alebo osoba">
                    <button type="button" className={subject === "firma" ? "on" : undefined} onClick={() => setSubject("firma")}>Firma (IČO)</button>
                    <button type="button" className={subject === "osoba" ? "on" : undefined} onClick={() => { setSubject("osoba"); setOneOff("aml"); }}>Fyzická osoba (AML)</button>
                  </div>
                  {subject === "firma" ? (
                    <>
                      <div className="n-row" style={{ alignItems: "flex-end" }}>
                        <div className="n-field" style={{ flex: "0 1 260px" }}>
                          <label htmlFor="o-tico">IČO firmy *</label>
                          <input id="o-tico" inputMode="numeric" value={tIco} onChange={(e) => { setTIco(e.target.value); setPreview(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookup(); } }} placeholder="napr. 31322832" />
                        </div>
                        <button type="button" className="n-btn ghost sm" onClick={() => lookup()} disabled={looking}>{looking ? "Hľadám…" : "Nájsť firmu"}</button>
                      </div>
                      {preview && ("name" in preview ? (
                        <div className={`n-preview${preview.terminated ? " bad" : ""}`}>
                          <b>{preview.name}</b>
                          <span>IČO {preview.ico}{preview.legalForm ? ` · ${preview.legalForm}` : ""}{preview.established ? ` · od ${String(preview.established).slice(0, 4)}` : ""}</span>
                          {preview.address && <span>{preview.address}</span>}
                          {preview.terminated && <span className="warn">Subjekt v registri zanikol ({preview.terminated}).</span>}
                        </div>
                      ) : (
                        <div className="n-preview muted">{preview.error}</div>
                      ))}
                      <div className="n-tiles">
                        {ONE_OFF_PRICES.map((p) => (
                          <button type="button" key={p.key} className={oneOff === p.key ? "on" : undefined} onClick={() => setOneOff(p.key)}>
                            <b>{p.key === "partner" ? "Preverenie partnera" : p.key === "aml" ? "AML overenie" : "Kompletné"}</b>
                            <span className="pr">{eur(p.price)}</span>
                            <small>{p.key === "partner" ? "21 registrov, skóre, protokol" : p.key === "aml" ? "sankcie, PEP, KUV, riziko" : "partner aj AML"}</small>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="n-row">
                      <div className="n-field"><label htmlFor="o-tname">Meno a priezvisko *</label><input id="o-tname" required value={tName} onChange={(e) => setTName(e.target.value)} placeholder="Ján Novák" /></div>
                      <div className="n-field" style={{ flex: "0 1 220px" }}><label htmlFor="o-tdob">Dátum narodenia *</label><input id="o-tdob" type="date" required value={tDob} onChange={(e) => setTDob(e.target.value)} /></div>
                      <div className="n-field" style={{ flex: "0 1 200px", justifyContent: "flex-end" }}><span className="n-once-price">AML overenie · {eur(ONE_OFF_PRICES.find((p) => p.key === "aml")!.price)}</span></div>
                    </div>
                  )}
                  {subject === "osoba" && (
                    <>
                      <div className="n-row">
                        <div className="n-field"><label htmlFor="o-tpurpose">Vzťah osoby k vašej firme *</label><select id="o-tpurpose" required value={tPurpose} onChange={(e) => setTPurpose(e.target.value)}><option value="">Vyberte…</option>{FO_PURPOSES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></div>
                      </div>
                      <label className="n-cb" style={{ marginTop: 10 }}><input type="checkbox" required checked={tConfirm} onChange={(e) => setTConfirm(e.target.checked)} /><span>{FO_CONFIRM} Overenie fyzickej osoby je len pre podnikateľov – vyplňte IČO objednávateľa nižšie.</span></label>
                    </>
                  )}
                </div>
              )}

              {kind === "balik" && (
                <>
                  <div className="n-tiles">
                    {TIERS.map((t) => (
                      <button type="button" key={t.key} className={plan === t.key ? "on" : undefined} onClick={() => choose(t.key, t.key === "start" ? (plan === "start" ? option : "10") : undefined)}>
                        <b>{t.name}</b>
                        <span className="pr">{t.key === "premium" ? "od " : ""}{e0(t.key === "start" && plan === "start" ? tierPrice : t.variants[0].price)}<small> / mes.</small></span>
                        <small>{t.key === "start" ? "len preverenie partnerov" : t.key === "pro" ? "+ Strážca, spätné preverenie, Excel" : "všetko vrátane AML a školenia"}</small>
                      </button>
                    ))}
                  </div>
                  {plan === "start" && (
                    <div className="n-segctl small" role="radiogroup" aria-label="Počet preverení mesačne">
                      {TIERS[0].variants.map((v) => (
                        <button type="button" key={String(v.checks)} className={option === String(v.checks) ? "on" : undefined} onClick={() => setOption(String(v.checks))}>{v.checks} preverení · {e0(v.price)}</button>
                      ))}
                    </div>
                  )}
                  {(plan === "start" || plan === "pro") && <label className="n-cb"><input type="checkbox" checked={amlAddon} onChange={(e) => setAmlAddon(e.target.checked)} /> Pridať AML overovanie klientov (+39 € mesačne, 20 overení)</label>}
                  <label className="n-cb"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} /> Ročná platba vopred – 2 mesiace zadarmo</label>
                </>
              )}

              {kind === "aml" && (
                <>
                  <div className="n-tiles">
                    {AML_PLANS.filter((a) => a.key !== "aml-addon").map((a) => (
                      <button type="button" key={a.key} className={`${option === a.key ? "on" : ""}${a.key === "aml-docs" ? " once" : ""}`} onClick={() => setOption(a.key)}>
                        <b>{a.name}</b>
                        <span className="pr">{a.price.replace(" mesačne", "").replace(" jednorazovo", "")}<small>{a.key === "aml-docs" ? " jednorazovo" : " / mes."}</small></span>
                        <small>{a.text}</small>
                      </button>
                    ))}
                  </div>
                  {option !== "aml-docs" && <label className="n-cb"><input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)} /> Ročná platba vopred – 2 mesiace zadarmo</label>}
                </>
              )}

              {kind === "skolenie" && (
                <div className="n-tiles">
                  {TRAININGS.map((t, i) => (
                    <button type="button" key={t.name} className={option === TRAINING_KEYS[i] ? "on" : undefined} onClick={() => setOption(TRAINING_KEYS[i])}>
                      <b>{i === 0 ? "Obozretne" : i === 1 ? "AML" : "Oboje"}</b>
                      <span className="pr">{e0(t.alone)}</span>
                      <small>{t.length} · s balíkom od {e0(t.pro)}</small>
                    </button>
                  ))}
                </div>
              )}

              {kind === "namieru" && <p className="n-hintline">Napíšte do poznámky, čo potrebujete – počet preverení, používateľov, skupinu firiem, AML či školenie. Do jedného pracovného dňa pošleme návrh.</p>}

              <div className="n-step"><span>3</span>Kontakt a fakturácia</div>
              <div className="n-row">
                <div className="n-field"><label htmlFor="o-company">Objednávateľ (firma) *</label><input id="o-company" required value={f.company} onChange={set("company")} placeholder="Názov podľa obchodného registra" /></div>
                <div className="n-field" style={{ flex: "0 1 200px" }}><label htmlFor="o-ico">IČO objednávateľa{plan === "jednorazove" && subject === "osoba" ? " *" : ""}</label><input id="o-ico" inputMode="numeric" required={plan === "jednorazove" && subject === "osoba"} value={f.ico} onChange={set("ico")} placeholder="8 číslic" /></div>
              </div>
              <div className="n-row">
                <div className="n-field"><label htmlFor="o-name">Kontaktná osoba *</label><input id="o-name" required value={f.contactName} onChange={set("contactName")} placeholder="Meno a priezvisko" /></div>
                <div className="n-field"><label htmlFor="o-email">E-mail *</label><input id="o-email" required type="email" value={f.email} onChange={set("email")} placeholder="meno@firma.sk" /></div>
                <div className="n-field" style={{ flex: "0 1 220px" }}><label htmlFor="o-phone">Telefón</label><input id="o-phone" type="tel" value={f.phone} onChange={set("phone")} placeholder="+421 …" /></div>
              </div>
              {usersShown && (
                <div className="n-row">
                  <div className="n-field" style={{ flex: "0 1 280px" }}>
                    <label htmlFor="o-users">Počet poverených zamestnancov</label>
                    <select id="o-users" value={f.users} onChange={set("users")}>
                      {["1", "2", "3", "5", "10", "20", "50"].map((n) => <option key={n} value={n}>{n} {n === "1" ? "používateľ" : +n < 5 ? "používatelia" : "používateľov"}</option>)}
                    </select>
                  </div>
                </div>
              )}
              <div className="n-field"><label htmlFor="o-msg">{kind === "namieru" ? "Čo potrebujete *" : "Poznámka"}</label><textarea id="o-msg" required={kind === "namieru"} value={f.message} onChange={set("message")} placeholder={kind === "jednorazove" ? "Napr. fakturačné údaje, ak sa líšia" : kind === "skolenie" ? "Kde a kedy (mesto, online), počet účastníkov" : kind === "namieru" ? "Počet preverení, používateľov, skupina firiem, AML…" : "Napr. odvetvie, počet partnerov, otázky…"} /></div>
              <div aria-hidden style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }}><input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></div>
              <label className="n-cb">
                <input type="checkbox" required checked={f.consent} onChange={set("consent")} />
                <span>Súhlasím so spracovaním uvedených údajov spoločnosťou {OPERATOR.name} na účel vybavenia objednávky{kind === "jednorazove" || kind === "skolenie" ? "" : " a prípravy zmluvy"}. *</span>
              </label>
              <small style={{ fontSize: 13, color: "var(--b-muted)" }}>* povinné údaje</small>
              {err && <div className="n-err">{err}</div>}
              <div className="n-actions" style={{ alignItems: "center" }}>
                <button className="n-btn" disabled={busy}>{busy ? "Odosielam…" : kind === "jednorazove" ? `Objednať overenie · ${eur(one.price)}` : kind === "namieru" ? "Odoslať požiadavku" : "Odoslať nezáväznú objednávku"}</button>
                <span style={{ fontSize: 13, color: "var(--b-muted)" }}>{summary ? <><b style={{ color: "var(--b-ink)" }}>{summary}</b> · </> : null}bez DPH{kind === "balik" || kind === "aml" ? ", nezáväzné do podpisu zmluvy" : ""}</span>
              </div>
            </form>
          )}
          <aside>
            <span className="n-eyebrow">Čo bude ďalej</span>
            {kind === "jednorazove" ? (
              <div className="n-steps3">
                <b className="k">1</b><span><b>Odošlete objednávku</b><small>koho overiť a fakturačné údaje</small></span>
                <b className="k">2</b><span><b>Preveríme a pošleme výsledok</b><small>protokol s pečaťou a faktúru na e-mail</small></span>
                <b className="k">3</b><span><b>Čoskoro okamžite</b><small>platba na webe a protokol hneď na stiahnutie</small></span>
              </div>
            ) : (
              <div className="n-steps3">
                <b className="k">1</b><span><b>Odošlete objednávku</b><small>{kind === "skolenie" ? "druh školenia, miesto, kontakt" : kind === "namieru" ? "čo potrebujete" : "balík, počet zamestnancov, kontakt"}</small></span>
                <b className="k">2</b><span><b>Do jedného pracovného dňa</b><small>{kind === "skolenie" ? "dohodneme termín" : kind === "namieru" ? "návrh balíka a ceny" : "zmluva na podpis"}</small></span>
                <b className="k">3</b><span><b>{kind === "skolenie" ? "Školenie" : "Po podpise zmluvy"}</b><small>{kind === "skolenie" ? "vo firme alebo online, faktúra po školení" : "prístupy do klientskej sekcie ešte v ten deň"}</small></span>
              </div>
            )}
            <p style={{ margin: "auto 0 0", fontSize: 14, color: "var(--b-body)", lineHeight: 1.5, paddingTop: 16, borderTop: "1px solid var(--b-line)" }}>Otázky: <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></p>
          </aside>
        </div>
      </div>
    </section>
  );
}
