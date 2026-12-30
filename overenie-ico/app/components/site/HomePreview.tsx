"use client";

import { useState } from "react";
import { track } from "@vercel/analytics";

type P = { ico: string; name: string; address?: string; legalForm?: string; established?: string; terminated?: string };
const d = (s?: string) => (s ? new Date(s).toLocaleDateString("sk-SK") : "");

/** Bezplatný náhľad firmy na úvode: po zadaní IČO názov, sídlo, právna forma a vznik z registra; potom ponuka kompletného preverenia. */
export default function HomePreview() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [p, setP] = useState<P | null>(null);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = q.trim();
    const ico = v.replace(/\s/g, "");
    if (!/^\d{6,8}$/.test(ico)) {
      location.href = `/objednat?plan=jednorazove&ciel=${encodeURIComponent(v)}`;
      return;
    }
    setBusy(true);
    setErr("");
    setP(null);
    try {
      const r = await fetch(`/api/nahlad?ico=${ico}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Náhľad sa nepodaril.");
      setP(j);
      track("nahlad_firmy");
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="n-search" id="nahlad" onSubmit={submit}>
        <label className="n-sr" htmlFor="home-q">IČO alebo názov firmy</label>
        <input id="home-q" value={q} onChange={(e) => { setQ(e.target.value); setP(null); setErr(""); }} placeholder="IČO firmy – náhľad zadarmo" autoComplete="off" inputMode="text" />
        <button type="submit" disabled={busy}>{busy ? "Hľadám…" : "Zobraziť"}</button>
      </form>
      {p ? (
        <div className="n-hprev" role="status">
          <span className="n-eyebrow">Bezplatný náhľad z registra</span>
          <b>{p.name}</b>
          <span>IČO {p.ico}{p.legalForm ? ` · ${p.legalForm}` : ""}{p.established ? ` · vznik ${d(p.established)}` : ""}</span>
          {p.address && <span>{p.address}</span>}
          {p.terminated && <span className="n-hprev-bad">Firma zanikla {d(p.terminated)}</span>}
          <p>Dlhy, DPH, konkurzy, exekúcie, sankcie a ostatné z 21 zdrojov ukáže preverenie partnera s protokolom.</p>
          <div className="n-hprev-cta">
            <a className="n-btn" onClick={() => track("nahlad_objednat", { druh: "partner" })} href={`/objednat?druh=partner&ciel=${p.ico}`}>Preverenie partnera – 14,90 €</a>
            <a className="n-btn ghost" onClick={() => track("nahlad_objednat", { druh: "complete" })} href={`/objednat?druh=complete&ciel=${p.ico}`}>Preverenie partnera + AML – 19,90 €</a>
          </div>
        </div>
      ) : err ? (
        <div className="n-search-note" style={{ marginTop: 0 }}>{err} <a href="/objednat?plan=jednorazove">Pokračovať v objednávke →</a></div>
      ) : (
        <div className="n-search-note">Zadajte IČO a uvidíte názov, sídlo a stav firmy zadarmo. Jednorazové overenie bez zmluvy od 9,90 €, klienti s balíkom preverujú v <a href="/login">klientskej sekcii</a>.</div>
      )}
    </>
  );
}
