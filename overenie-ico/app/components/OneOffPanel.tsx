"use client";

import { useEffect, useState } from "react";
import { withOrg } from "./org";

type Use = { at: string; subject: string; label?: string };
type Credit = { id: string; kind: "partner" | "aml" | "complete"; boughtAt: string; expiresAt: string; check?: Use; aml?: Use; active: boolean; open: ("check" | "aml")[]; extended?: { at: string; by: string; days: number; note?: string }[] };
type Summary = { oneOff: true; credits: Credit[]; left: { check: number; aml: number }; recent: number; upsell: { show: boolean; text: string; href: string } };

const KIND: Record<Credit["kind"], string> = { partner: "Preverenie partnera", aml: "AML overenie", complete: "Preverenie partnera + AML" };
const d = (iso: string) => new Date(iso).toLocaleDateString("sk-SK");
const n = (k: number, one: string, few: string, many: string) => `${k} ${k === 1 ? one : k >= 2 && k <= 4 ? few : many}`;

/**
 * Jednorazové overenia (účet bez balíka): čo je zaplatené, čo je voľné a dokedy platí; ponuka balíka pri častejšom nákupe.
 * `compact` = jeden riadok nad formulárom preverenia / AML overenia. Pri firme s balíkom sa nezobrazí nič.
 */
export default function OneOffPanel({ compact = false, part, admin = false }: { compact?: boolean; part?: "check" | "aml"; admin?: boolean }) {
  const [s, setS] = useState<Summary | null>(null);
  const [msg, setMsg] = useState("");
  const load = () =>
    fetch(withOrg("/api/credits"))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setS(j?.oneOff ? j : null))
      .catch(() => setS(null));
  useEffect(() => { load(); }, []);
  /** správca platformy: predĺženie na žiadosť zákazníka (štandardne nevyužité overenie po 30 dňoch prepadá) */
  const extend = async (c: Credit) => {
    const days = prompt(`Predĺžiť „${KIND[c.kind]}“ (platí do ${d(c.expiresAt)}) o koľko dní? Počíta sa od neskoršieho z dátumov: koniec platnosti alebo dnes.`, "30");
    if (!days) return;
    const note = prompt("Dôvod (napr. žiadosť zákazníka e-mailom z …):", "") || "";
    const r = await fetch(withOrg("/api/credits"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "extend", id: c.id, days: Number(days), note }) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? `Predĺžené do ${d(j.credit.expiresAt)}.` : j.error || `Chyba ${r.status}`);
    load();
  };
  const ext = (c: Credit) => (c.extended?.length ? ` · predĺžené ${c.extended.length}×` : "");
  if (!s) return null;
  const buy = (k: "aml" | "partner") => `/objednat?plan=jednorazove&druh=${k}`;

  if (compact) {
    const left = part ? s.left[part] : s.left.check + s.left.aml;
    const next = s.credits.filter((c) => c.active && (!part || c.open.includes(part))).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0];
    return (
      <div className={`oneoff-line ${left ? "" : "none"}`}>
        {left ? (
          <>Jednorazový účet: {n(left, "voľné overenie", "voľné overenia", "voľných overení")}{next ? `, najbližšie platí do ${d(next.expiresAt)}` : ""}. Opakované spustenie k tomu istému subjektu je bez ďalšieho overenia.</>
        ) : (
          <>Nemáte voľné {part === "aml" ? "AML overenie" : part === "check" ? "preverenie partnera" : "overenie"}. <a href={buy(part === "check" ? "partner" : "aml")}>Objednať ďalšie</a>{" · "}<a href="/objednavka#poradca">balík, ak overujete pravidelne</a></>
        )}
      </div>
    );
  }

  const live = s.credits.filter((c) => c.active);
  const past = s.credits.filter((c) => !c.active);
  return (
    <section className="card oneoff-panel">
      <h2>Jednorazové overenia</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Každé zaplatené overenie platí 30 dní. Spotrebuje sa prvým spustením kontrol a priradí sa ku klientovi alebo partnerovi – ďalšie spustenie k tomu istému
        subjektu je bez ďalšieho overenia. Protokoly, záznamy a koncepty nájdete nižšie; uložené protokoly a záznamy zostávajú v účte aj po uplynutí platnosti.
      </p>
      {live.length ? (
        <ul className="oneoff-list">
          {live.map((c) => (
            <li key={c.id}>
              <b>{KIND[c.kind]}</b>
              <span className="src">
                {c.open.length ? (c.kind === "complete" && c.open.length === 1 ? `${c.open[0] === "aml" ? "AML" : "preverenie partnera"} ešte voľné` : "voľné") : "spustené"}
                {c.check ? ` · partner: ${c.check.label || "IČO"}` : ""}{c.aml ? ` · AML: ${c.aml.label || "klient"}` : ""} · platí do {d(c.expiresAt)}{ext(c)}
              </span>
              {admin && c.open.length > 0 && <button type="button" className="mbtn" onClick={() => extend(c)}>Predĺžiť</button>}
              {c.open.length > 0 && <a className="mbtn" href={c.open[0] === "aml" ? "/app/aml" : "/app"}>{c.open[0] === "aml" ? "Začať AML overenie" : "Začať preverenie"}</a>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Nemáte platné jednorazové overenie.</p>
      )}
      {past.length > 0 && <p className="hint">Skončené: {past.map((c) => `${KIND[c.kind]} (${d(c.boughtAt)})`).join(", ")}. Nevyužité overenie po 30 dňoch prepadá.</p>}
      {admin && past.some((c) => c.open.length > 0) && (
        <div className="oneoff-admin">
          <b>Správca platformy – prepadnuté nevyužité overenia</b> (predĺžiť len na žiadosť zákazníka):
          <ul className="oneoff-list">
            {past.filter((c) => c.open.length > 0).map((c) => (
              <li key={c.id}><b>{KIND[c.kind]}</b><span className="src">kúpené {d(c.boughtAt)} · prepadlo {d(c.expiresAt)}{ext(c)}</span><button type="button" className="mbtn" onClick={() => extend(c)}>Predĺžiť</button></li>
            ))}
          </ul>
        </div>
      )}
      {msg && <p className="hint" role="status">{msg}</p>}
      <div className="row-actions" style={{ marginTop: 12 }}>
        <a className="mbtn" href={buy("partner")}>+ Preverenie partnera 14,90 €</a>
        <a className="mbtn" href={buy("aml")}>+ AML overenie 9,90 €</a>
      </div>
      {s.upsell.show && (
        <div className="oneoff-upsell">
          {s.upsell.text} <a href={s.upsell.href}>Porovnať balíky →</a>
        </div>
      )}
    </section>
  );
}
