"use client";

import { useCallback, useEffect, useState } from "react";
import Header, { useMe } from "../../components/Header";
import { selectedOrg, withOrg } from "../../components/org";

type Change = { field: string; label: string; before: string; after: string; severity: "info" | "warning" | "critical" };
type Ev = { at: string; ico: string; name: string; changes: Change[] };
type W = { ico: string; name: string; addedBy: string; addedAt: string; lastDaily?: string; lastMonthly?: string; lastChange?: string; snap?: { status: Record<string, { s: string; t: string }>; terminated?: string } };
const dt = (s?: string) => (s ? new Date(s).toLocaleString("sk-SK", { dateStyle: "short", timeStyle: "short" }) : "–");
const SEV: Record<Change["severity"], string> = { critical: "s-critical", warning: "s-warning", info: "s-info" };

/** Strážca – sledovaní partneri a zmeny u nich. */
export default function WatchPage() {
  const me = useMe();
  const [data, setData] = useState<{ watched: W[]; events: Ev[]; monthly?: boolean } | null>(null);
  const [ico, setIco] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const blocked = me?.role === "admin" && !selectedOrg();
  const canEdit = me ? me.orgRole !== "citatel" : false;

  const load = useCallback(() => fetch(withOrg("/api/watch")).then((r) => r.json()).then((j) => (j.watched ? setData(j) : setErr(j.error || ""))).catch(() => {}), []);
  useEffect(() => { if (me && !blocked) load(); }, [me, blocked, load]);

  async function call(method: string, body?: object, q = "") {
    setErr("");
    const r = await fetch(withOrg(`/api/watch${q}`), { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
    return j;
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy("add");
    try {
      await call("POST", { ico });
      setIco("");
      await load();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <Header me={me} active="watch" />
      <main className="wrap">
        <section className="hero" style={{ paddingBottom: 0 }}>
          <h1>Strážca</h1>
          <p>
            Sledovaných partnerov kontrolujeme automaticky: zoznamy dlžníkov (Finančná správa, Sociálna poisťovňa) a sankčné zoznamy každý deň,
            obchodný register (štatutári, spoločníci, sídlo, zánik, právne skutočnosti), DPH a konkurzy raz za 30 dní. Zmeny uvidíte tu a pošleme vám
            ich e-mailom; raz mesačne príde aj prehľad, keď sa nič nezmenilo. Pri závažnej zmene odporúčame partnera preveriť znova a uložiť nový protokol.
          </p>
        </section>
        {blocked && <div className="err">Ako správca platformy najprv v hornej lište zvoľte firmu.</div>}
        {err && <div className="err">{err}</div>}
        {me && !blocked && !me.addons?.watch && (
          <div className="watch-cta">Strážca je v Balíku Plus, Pro a Premium. <a href="/objednavka#balik">Pozrieť balíky</a> · <a href="/objednat?plan=plus">prejsť na Balík Plus</a> alebo <a href="mailto:info@obozretne.sk?subject=Strážca k balíku">dokúpiť k vášmu balíku →</a></div>
        )}

        {canEdit && !blocked && me?.addons?.watch && (
          <div className="card">
            <h2>Pridať partnera</h2>
            <form className="search" onSubmit={add}>
              <div className="search-box"><input value={ico} onChange={(e) => setIco(e.target.value)} placeholder="IČO partnera" inputMode="numeric" aria-label="IČO partnera" /></div>
              <button className="btn" disabled={busy === "add" || !ico.trim()}>{busy === "add" ? "Pridávam…" : "Sledovať"}</button>
            </form>
            <p className="hint">Partnera pridáte aj pod výsledkom preverenia alebo v Prehľade tlačidlom „Strážca“. Prvá kontrola prebehne hneď a slúži ako východiskový stav.</p>
          </div>
        )}

        {data && (
          <div className="card">
            <h2>Zmeny u partnerov</h2>
            {data.events.length ? (
              <div className="watch-events">
                {data.events.map((ev, i) => (
                  <div key={i} className="watch-ev">
                    <div className="watch-ev-h"><b>{ev.name}</b> <span className="src">IČO {ev.ico} · {dt(ev.at)}</span> <a className="mbtn" href={`/app?ico=${ev.ico}`}>↻ Preveriť znova</a></div>
                    <table className="mini"><tbody>
                      {ev.changes.map((c, j) => (
                        <tr key={j}><th><span className={`pill ${SEV[c.severity]}`}>{c.label}</span></th><td><span className="src">predtým:</span> {c.before}<br /><span className="src">teraz:</span> <b>{c.after}</b></td></tr>
                      ))}
                    </tbody></table>
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>Zatiaľ žiadne zmeny.</p>
            )}
          </div>
        )}

        {data && (
          <div className="card">
            <h2>Sledovaní partneri ({data.watched.length})</h2>
            {(me?.orgRole === "spravca" || me?.role === "admin") && (
              <label className="check-row" style={{ margin: "0 0 10px" }} title="Upozornenia na zmeny chodia vždy; mesačný prehľad je súhrn aj bez zmien.">
                <input type="checkbox" checked={data.monthly !== false} disabled={busy === "monthly"} onChange={async (e) => {
                  const v = e.target.checked;
                  setBusy("monthly");
                  try { await call("PUT", { monthly: v }); setData((d) => (d ? { ...d, monthly: v } : d)); } catch (x) { setErr((x as Error).message); } finally { setBusy(""); }
                }} />
                <span>Posielať raz mesačne prehľad sledovaných partnerov e-mailom (aj keď sa nič nezmenilo)</span>
              </label>
            )}
            {data.watched.length ? (
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead><tr><th>Partner</th><th>Stav</th><th>Posledná kontrola</th><th></th></tr></thead>
                  <tbody>
                    {data.watched.map((w) => {
                      const bad = Object.values(w.snap?.status || {}).filter((x) => x.s === "critical" || x.s === "warning");
                      return (
                        <tr key={w.ico}>
                          <td><div style={{ fontWeight: 600 }}>{w.name}</div><span className="src">IČO {w.ico} · pridal {w.addedBy.split("@")[0]} {dt(w.addedAt)}</span></td>
                          <td>
                            {w.snap?.terminated ? <span className="pill s-critical">zaniknutá</span> : bad.length ? <span className="pill s-warning">{bad.length} {bad.length === 1 ? "zistenie" : "zistenia"}</span> : w.snap ? <span className="pill s-ok">bez zistení</span> : <span className="pill s-manual">čaká na kontrolu</span>}
                            {w.lastChange && <div className="src">zmena {dt(w.lastChange)}</div>}
                          </td>
                          <td className="src">denne: {dt(w.lastDaily)}<br />register: {dt(w.lastMonthly)}</td>
                          <td>
                            <div className="row-actions">
                              <a className="mbtn" href={`/app?ico=${w.ico}`}>Preveriť</a>
                              {canEdit && <button className="mbtn" disabled={busy === w.ico} onClick={async () => { setBusy(w.ico); try { await call("PATCH", { ico: w.ico }); await load(); } catch (x) { setErr((x as Error).message); } finally { setBusy(""); } }}>{busy === w.ico ? "Kontrolujem…" : "Skontrolovať teraz"}</button>}
                              {canEdit && <button className="mbtn" onClick={async () => { if (!confirm(`Prestať sledovať ${w.name}?`)) return; await call("DELETE", undefined, `?ico=${w.ico}`).catch((x) => setErr(x.message)); load(); }}>Odobrať</button>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>Zatiaľ nesledujete žiadneho partnera.</p>
            )}
          </div>
        )}
      </main>
    </>
  );
}
