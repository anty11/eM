"use client";

import { TIER_DEFS, type TierKey } from "@/lib/plans";
import { useEffect, useState } from "react";

export interface OrgRow {
  id: string;
  name: string;
  ico?: string;
  mode: "firma" | "advokat";
  seats: number;
  used: number;
  disabled?: boolean;
  note?: string;
  orderId?: string;
  createdAt: string;
  addons?: { program?: boolean; priority?: boolean; watch?: boolean; retro?: boolean; policy?: boolean };
  plan?: { tier: string; amlAddon?: boolean; activatedAt: string; checks?: number | null; aml?: number | null };
  oneOff?: boolean;
}

export interface OrgPrefill { name: string; ico?: string; mode: "firma" | "advokat"; seats: number; orderId?: string; plan?: { tier: string; amlAddon?: boolean }; /** účet bez balíka (jednorazové overenia, samostatná smernica) */ oneOff?: boolean; addons?: { watch?: boolean; retro?: boolean; policy?: boolean } }

const dt = (s?: string) => (s ? new Date(s).toLocaleDateString("sk-SK") : "–");
const selStyle = { font: "inherit", fontSize: 13, padding: "4px 8px", border: "1px solid var(--line)", borderRadius: 6, background: "var(--surface)", color: "var(--ink)" } as const;

async function api(url: string, method = "GET", body?: unknown) {
  const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
  return j;
}

/**
 * Firmy (klienti): každá má vlastný oddelený priestor dát, balík (Štandard / Rozšírené) a počet používateľských miest.
 * Zakladá a spravuje ich len správca platformy; po založení sa v časti Používatelia pridajú poverení zamestnanci.
 */
export default function OrgsPanel({ selected, onSelect, prefill, onPrefillUsed, onChanged }: { selected: string; onSelect: (id: string) => void; prefill?: OrgPrefill | null; onPrefillUsed?: () => void; onChanged?: () => void }) {
  const [planFromOrder, setPlanFromOrder] = useState<OrgPrefill["plan"] | null>(null);
  const [addonsFromOrder, setAddonsFromOrder] = useState<NonNullable<OrgPrefill["addons"]>>({});
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ name: "", ico: "", mode: "firma" as "firma" | "advokat", seats: "2", note: "", orderId: "" });
  // balík novej firmy: zmluvný balík (lib/plans.ts), jednorazové overenia alebo bez balíka (test, interné)
  const [tier, setTier] = useState<TierKey | "oneoff" | "">("start10");
  const [newAml, setNewAml] = useState(false);
  const pickTier = (t: TierKey | "oneoff" | "") => {
    setTier(t);
    const users = t && t !== "oneoff" ? TIER_DEFS[t].users : t === "oneoff" ? 1 : 3;
    setF((x) => ({ ...x, seats: String(users), mode: t === "pro" || t === "premium" || t === "namieru" || t === "" ? "advokat" : "firma" }));
    if (!(t.startsWith("start") || t === "plus" || t === "pro")) setNewAml(false);
  };
  const [busy, setBusy] = useState(false);

  const load = () => api("/api/admin/orgs").then((j) => { setOrgs(j); onChanged?.(); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => {
    if (prefill) {
      setF({ name: prefill.name, ico: prefill.ico || "", mode: prefill.mode, seats: String(prefill.seats || 3), note: "", orderId: prefill.orderId || "" });
      setPlanFromOrder(prefill.plan || null);
      setAddonsFromOrder(prefill.addons || {});
      if (prefill.oneOff) { setTier("oneoff"); setNewAml(false); }
      if (prefill.plan?.tier && prefill.plan.tier in TIER_DEFS) { setTier(prefill.plan.tier as TierKey); setNewAml(Boolean(prefill.plan.amlAddon)); }
      onPrefillUsed?.();
      document.getElementById("org-new")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [prefill, onPrefillUsed]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const o = await api("/api/admin/orgs", "POST", { ...f, seats: Number(f.seats), oneOff: tier === "oneoff" });
      if (tier && tier !== "oneoff") await api("/api/admin/orgs", "PATCH", { id: o.id, plan: { tier, amlAddon: newAml || undefined, activatedAt: new Date().toISOString().slice(0, 10) } }).catch(() => {});
      if (Object.keys(addonsFromOrder).length) await api("/api/admin/orgs", "PATCH", { id: o.id, addons: addonsFromOrder }).catch((e) => setErr(`Firma je založená, ale doplnky sa nenastavili (${(e as Error).message}) – zapnite ich v zozname.`));
      setAddonsFromOrder({});
      setPlanFromOrder(null);
      setF({ name: "", ico: "", mode: "firma", seats: "2", note: "", orderId: "" });
      setTier("start10");
      setNewAml(false);
      await load();
      onSelect(o.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function patch(id: string, change: object) {
    setErr("");
    try {
      await api("/api/admin/orgs", "PATCH", { id, ...change });
      await load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <section className="card" id="firmy">
      <h2>Firmy ({orgs.length})</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Každá firma má vlastný, oddelený priestor: používateľov, preverenia, databázu preverených spoločností, karty kontaktov aj protokol činností.
        Používatelia jednej firmy nevidia nič z inej. Správcovia platformy do žiadnej firmy nepatria – pracujú v mene firmy zvolenej v hornej lište.
      </p>
      {err && <div className="err">{err}</div>}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Firma</th><th>Balík</th><th>Miesta</th><th>Doplnky</th><th>Stav</th><th>Založená</th><th></th></tr>
          </thead>
          <tbody>
            {orgs.map((o) => {
              const sel = o.id === selected;
              return (
                <tr key={o.id} style={sel ? { background: "var(--brand-soft, rgba(91,53,201,0.06))" } : undefined}>
                  <td>
                    <b>{o.name}</b>{sel && <span className="src"> (zvolená)</span>}
                    <div className="src">{o.ico ? `IČO ${o.ico} · ` : ""}id {o.id}{o.orderId ? ` · objednávka ${o.orderId}` : ""}</div>
                    {o.note && <div className="src">{o.note}</div>}
                    <div>
                      <button className="linkbtn src" onClick={() => { const n = prompt(`Názov firmy`, o.name); if (n !== null && n.trim()) patch(o.id, { name: n }); }}>upraviť názov</button>
                      {" · "}
                      <button className="linkbtn src" onClick={() => { const n = prompt(`IČO firmy`, o.ico || ""); if (n !== null) patch(o.id, { ico: n }); }}>IČO</button>
                      {" · "}
                      <button className="linkbtn src" onClick={() => { const n = prompt(`Poznámka`, o.note || ""); if (n !== null) patch(o.id, { note: n }); }}>poznámka</button>
                    </div>
                  </td>
                  <td>
                    <select value={o.plan?.tier || ""} onChange={(e) => patch(o.id, { plan: e.target.value ? { ...(o.plan || {}), tier: e.target.value, activatedAt: o.plan?.activatedAt || new Date().toISOString().slice(0, 10) } : null })} style={selStyle} title="Zmluvný balík – podľa neho sa počíta využitie za fakturačné obdobie">
                      <option value="">{o.oneOff ? "– jednorazové overenia –" : "– bez balíka –"}</option>
                      <option value="start10">Štart 10</option>
                      <option value="start25">Štart 25</option>
                      <option value="start50">Štart 50</option>
                      <option value="plus">Plus</option>
                      <option value="pro">Pro</option>
                      <option value="premium">Premium</option>
                      <option value="aml5">AML 5</option>
                      <option value="aml20">AML 20</option>
                      <option value="namieru">Na mieru</option>
                    </select>
                    {o.plan && (
                      <div className="src">
                        {(o.plan.tier.startsWith("start") || o.plan.tier === "plus" || o.plan.tier === "pro") && (
                          <label className="check-row"><input type="checkbox" checked={Boolean(o.plan.amlAddon)} onChange={(e) => patch(o.id, { plan: { ...o.plan, amlAddon: e.target.checked } })} /><span>+ AML (20)</span></label>
                        )}
                        <button className="linkbtn src" onClick={() => { const n = prompt("Deň aktivácie (RRRR-MM-DD) – od neho sa počíta fakturačné obdobie", o.plan!.activatedAt); if (n) patch(o.id, { plan: { ...o.plan, activatedAt: n } }); }}>od {o.plan.activatedAt}</button>
                        {o.plan.tier === "namieru" && (
                          <>
                            {" · "}
                            <button className="linkbtn src" onClick={() => { const c = prompt("Mesačný limit preverení (prázdne = bez limitu)", o.plan!.checks == null ? "" : String(o.plan!.checks)); if (c === null) return; const a = prompt("Mesačný limit AML (prázdne = bez limitu)", o.plan!.aml == null ? "" : String(o.plan!.aml)); if (a === null) return; patch(o.id, { plan: { ...o.plan, checks: c, aml: a } }); }}>limity</button>
                          </>
                        )}
                      </div>
                    )}
                    <select value={o.mode} onChange={(e) => patch(o.id, { mode: e.target.value })} style={{ ...selStyle, marginTop: 4 }} title="Rozsah funkcií v aplikácii">
                      <option value="firma">Funkcie: Štandard</option>
                      <option value="advokat">Funkcie: Rozšírené</option>
                    </select>
                  </td>
                  <td>
                    <span style={{ fontWeight: 600, color: o.used >= o.seats ? "var(--warn)" : undefined }}>{o.used}</span> / {o.seats}
                    <div><button className="linkbtn src" onClick={() => { const n = prompt(`Počet používateľských miest pre ${o.name}`, String(o.seats)); if (n !== null && Number(n) > 0) patch(o.id, { seats: Number(n) }); }}>zmeniť</button></div>
                  </td>
                  <td className="src">
                    <label className="check-row" title="Program vlastnej činnosti, školenia a interné hlásenia (AML predplatné alebo Premium)"><input type="checkbox" checked={Boolean(o.addons?.program)} onChange={(e) => patch(o.id, { addons: { program: e.target.checked } })} /><span>Program</span></label>
                    <label className="check-row" title="Prioritná podpora (súčasť balíka Premium)"><input type="checkbox" checked={Boolean(o.addons?.priority)} onChange={(e) => patch(o.id, { addons: { priority: e.target.checked } })} /><span>Prioritná podpora</span></label>
                    <label className="check-row" title="Strážca dokúpený k Balíku Štart / AML – 19 € mesačne, do 25 partnerov (v Plus, Pro a Premium v cene)"><input type="checkbox" checked={Boolean(o.addons?.watch)} onChange={(e) => patch(o.id, { addons: { watch: e.target.checked } })} /><span>Strážca</span></label>
                    <label className="check-row" title="Spätné preverenie dokúpené k Balíku Štart / AML – 9,90 € mesačne (v Plus, Pro a Premium v cene)"><input type="checkbox" checked={Boolean(o.addons?.retro)} onChange={(e) => patch(o.id, { addons: { retro: e.target.checked } })} /><span>Spätné preverenie</span></label>
                    <label className="check-row" title="Smernica o preverovaní partnerov dokúpená jednorazovo za 49 € (v Pro, Premium a na mieru v cene)"><input type="checkbox" checked={Boolean(o.addons?.policy)} onChange={(e) => patch(o.id, { addons: { policy: e.target.checked } })} /><span>Smernica</span></label>
                  </td>
                  <td><span className={`pill ${o.disabled ? "s-critical" : "s-ok"}`}>{o.disabled ? "Pozastavená" : "Aktívna"}</span></td>
                  <td className="src">{dt(o.createdAt)}</td>
                  <td>
                    <div className="row-actions">
                      <button className="mbtn" onClick={() => onSelect(o.id)} disabled={sel}>{sel ? "Zvolená" : "Zvoliť"}</button>
                      <button className="mbtn" onClick={() => { if (o.disabled || confirm(`Pozastaviť prístup firmy ${o.name}? Jej používatelia sa nebudú môcť prihlásiť, dáta ostávajú.`)) patch(o.id, { disabled: !o.disabled }); }}>
                        {o.disabled ? "Obnoviť" : "Pozastaviť"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!orgs.length && <tr><td colSpan={6} className="src">Zatiaľ žiadna firma – založte prvú nižšie.</td></tr>}
          </tbody>
        </table>
      </div>

      <form onSubmit={create} id="org-new" style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
        <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>Založiť firmu</h3>
        <div className="contact-grid">
          <div className="field"><label>Názov firmy</label><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Názov podľa obchodného registra" /></div>
          <div className="field"><label>IČO</label><input inputMode="numeric" value={f.ico} onChange={(e) => setF({ ...f, ico: e.target.value })} placeholder="8 číslic" /></div>
          <div className="field">
            <label>Balík</label>
            <select value={tier} onChange={(e) => pickTier(e.target.value as TierKey | "oneoff" | "")}>
              {(Object.keys(TIER_DEFS) as TierKey[]).map((k) => <option key={k} value={k}>{TIER_DEFS[k].name}</option>)}
              <option value="oneoff">Jednorazové overenia (bez balíka)</option>
              <option value="">Bez balíka (test, interné)</option>
            </select>
            {(tier.startsWith("start") || tier === "plus" || tier === "pro") && <label className="check-row"><input type="checkbox" checked={newAml} onChange={(e) => setNewAml(e.target.checked)} /><span>+ AML (20 overení)</span></label>}
          </div>
          <div className="field"><label>Počet používateľských miest</label><input type="number" min={1} max={500} required value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} /></div>
        </div>
        <div className="field">
          <label>Funkcie v aplikácii</label>
          <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as "firma" | "advokat" })} style={{ maxWidth: 360 }}>
            <option value="firma">Štandard</option>
            <option value="advokat">Rozšírené (spätné preverenie k dátumu, viac nástrojov)</option>
          </select>
          <p className="hint" style={{ margin: "4px 0 0" }}>Nastaví sa podľa balíka (Pro, Premium a Na mieru = Rozšírené); zmeniť ho môžete aj neskôr v zozname firiem.</p>
        </div>
        <div className="field"><label>Poznámka (nepovinné)</label><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="napr. kontaktná osoba, dohodnuté podmienky" /></div>
        {f.orderId && <p className="hint" style={{ marginTop: 0 }}>Z objednávky {f.orderId}.</p>}
        <div className="toolbar" style={{ marginTop: 4 }}>
          <button className="btn" disabled={busy || !f.name.trim()}>{busy ? "Zakladám…" : "Založiť firmu"}</button>
        </div>
      </form>
    </section>
  );
}
