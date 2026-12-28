"use client";

import { useState } from "react";

/** Odber noviniek – v päte (tmavé pozadie) a na stránkach (svetlé). Súhlas je povinné začiarknutie. */
export default function Newsletter({ source, dark = false, title = "Novinky v AML a DPH" }: { source: string; dark?: boolean; title?: string }) {
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, consent, source, website }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setMsg({ ok: true, text: j.already ? "Tento e-mail už novinky odoberá." : "Hotovo – potvrdenie sme poslali na váš e-mail." });
      setEmail("");
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={`n-news${dark ? " dark" : ""}`} onSubmit={submit}>
      <b>{title}</b>
      <span>Raz za čas zmeny zákonov a usmernení, ktoré sa týkajú preverovania partnerov a AML. Bez reklamy.</span>
      <div className="row">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vas@email.sk" aria-label="E-mail na odber noviniek" />
        <button type="submit" className="n-btn" disabled={busy}>{busy ? "…" : "Odoberať"}</button>
      </div>
      <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} style={{ position: "absolute", left: -9999, width: 1, height: 1 }} aria-hidden />
      <label className="n-cb"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>Súhlasím so zasielaním noviniek; súhlas môžem kedykoľvek odvolať. <a href="/ochrana-osobnych-udajov">Ochrana údajov</a></span></label>
      {msg && <small className={msg.ok ? "ok" : "err"} role="status">{msg.text}</small>}
    </form>
  );
}
