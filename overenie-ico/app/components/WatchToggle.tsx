"use client";

import { useEffect, useState } from "react";
import Help from "./Help";
import { withOrg } from "./org";

/**
 * Pod výsledkom preverenia: pridať partnera do Strážcu (denná kontrola dlžníkov a sankcií, mesačne register, DPH a konkurzy).
 * Bez nároku (Balík Štart, AML balíky) ponúkne doplnok alebo vyšší balík; pri jednorazovom účte balík.
 */
export default function WatchToggle({ ico, name, available, oneOff, canEdit }: { ico: string; name?: string; available: boolean; oneOff?: boolean; canEdit: boolean }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!available) return;
    fetch(withOrg("/api/watch")).then((r) => (r.ok ? r.json() : null)).then((j) => setOn(Boolean(j?.watched?.some((w: { ico: string }) => w.ico === ico)))).catch(() => setOn(false));
  }, [ico, available]);
  const help = (
    <Help title="Strážca">
      Strážca partnera sleduje za vás aj po preverení: <b>denne</b> zoznamy daňových dlžníkov, dlžníkov Sociálnej poisťovne a sankčné zoznamy,
      <b> mesačne</b> obchodný register, registráciu DPH a konkurzy. Keď sa niečo zmení (nový dlh, zmena konateľa, konkurz), dostanete e-mail
      a zmenu uvidíte v časti Strážca – nie až pri ďalšej faktúre.
      <br /><a href="/app/strazca">Otvoriť Strážcu →</a> · <a href="/objednavka#balik">Balíky so Strážcom →</a>
    </Help>
  );
  async function toggle() {
    setBusy(true); setMsg("");
    try {
      const r = await fetch(withOrg(on ? `/api/watch?ico=${ico}` : "/api/watch"), { method: on ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: on ? undefined : JSON.stringify({ ico, name }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      setOn(!on);
      setMsg(on ? "Strážca partnera už nesleduje." : "Strážca partnera sleduje – pri zmene vám pošleme e-mail.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!available)
    return (
      <div className="watch-cta no-print">
        <span><b>Strážca</b>{help}</span>
        <span className="src">
          {oneOff
            ? <>Priebežné sledovanie partnera je súčasťou balíkov. <a href="/objednavka#balik">Pozrieť balíky →</a></>
            : <>Strážca je v Balíku Pro a v Balíku Premium. <a href="/objednavka#balik">Pozrieť balíky</a> · <a href="/objednat?plan=pro">prejsť na Balík Pro</a> · <a href="mailto:info@obozretne.sk?subject=Strážca k balíku">dokúpiť k vášmu balíku →</a></>}
        </span>
      </div>
    );
  return (
    <div className="watch-cta no-print">
      <label className="check-row">
        <input type="checkbox" checked={Boolean(on)} disabled={on === null || busy || !canEdit} onChange={toggle} />
        <span><b>Sledovať partnera v Strážcovi</b></span>
      </label>
      {help}
      {msg ? <span className="src" role="status">{msg}</span> : on ? <span className="src">✓ sledovaný</span> : null}
      <a className="src watch-link" href="/app/strazca">Otvoriť Strážcu →</a>
    </div>
  );
}
