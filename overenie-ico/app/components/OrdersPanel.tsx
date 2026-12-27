"use client";

import { useEffect, useState } from "react";
import type { Order } from "@/lib/orders";

const STATUS: Record<Order["status"], { label: string; cls: string }> = {
  new: { label: "Nová", cls: "s-warning" },
  contacted: { label: "Oslovená", cls: "s-info" },
  done: { label: "Vybavená", cls: "s-ok" },
};
const PLAN: Record<Order["plan"], string> = { start: "Štart", pro: "Pro", premium: "Premium", aml: "AML", skolenie: "Školenie", namieru: "Na mieru", jednorazove: "Jednorazové", standard: "Základný (starší)", rozsirene: "Rozšírený (starší)" };
const fmt = (iso: string) => new Date(iso).toLocaleString("sk-SK", { dateStyle: "medium", timeStyle: "short" });

/** Objednávky z verejného webu – administrátor ich tu vidí a mení stav. */
 /** Jednorazové overenie tej istej firmy (IČO alebo e-mail) do 30 dní pred objednávkou balíka → jeho cena sa odpočíta z prvej faktúry (VOP čl. 4). */
const ONE_OFF_EUR: Record<string, string> = { aml: "9,90", partner: "14,90", complete: "19,90" };
function creditFor(o: Order, all: Order[]): { id: string; price: string } | null {
  if (!["start", "pro", "premium", "aml"].includes(o.plan) || o.option === "aml-docs") return null;
  const t = new Date(o.at).getTime();
  const hit = all.find((x) => x.plan === "jednorazove" && x.id !== o.id && ((o.ico && x.ico === o.ico) || x.email.toLowerCase() === o.email.toLowerCase()) && new Date(x.at).getTime() <= t && t - new Date(x.at).getTime() <= 30 * 86400000);
  return hit ? { id: hit.id, price: ONE_OFF_EUR[hit.oneOff || "partner"] || "14,90" } : null;
}

export default function OrdersPanel({ onCreateOrg }: { onCreateOrg?: (o: Order) => void } = {}) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [err, setErr] = useState("");
  const [showDone, setShowDone] = useState(false);

  const load = () =>
    fetch("/api/admin/orders").then(async (r) => {
      if (!r.ok) throw new Error(`Chyba ${r.status}`);
      setOrders(await r.json());
    }).catch((e) => setErr((e as Error).message));
  useEffect(() => {
    load();
  }, []);

  async function setStatus(id: string, status: Order["status"]) {
    const r = await fetch("/api/admin/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) });
    if (r.ok) setOrders((s) => (s || []).map((o) => (o.id === id ? { ...o, status } : o)));
    else setErr("Zmena stavu zlyhala.");
  }

  const shown = (orders || []).filter((o) => showDone || o.status !== "done");
  const open = (orders || []).filter((o) => o.status === "new").length;

  return (
    <section className="card">
      <h2>Objednávky z webu ({orders?.length ?? "…"}){open > 0 && <span className="pill s-warning" style={{ marginLeft: 8 }}>{open} nových</span>}</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Objednávky odoslané z verejnej stránky /objednavka. Po oslovení klienta zmeňte stav; po podpise zmluvy tlačidlom „Založiť firmu“ predvyplníte
        novú firmu (názov, IČO, balík, počet miest) a potom jej v časti Používatelia pridáte poverených zamestnancov.
        {" "}Upozornenie e-mailom pošle aplikácia len vtedy, ak je nastavená premenná <code>ORDER_WEBHOOK_URL</code>.
      </p>
      <div className="filters">
        <label className="check-row"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /><span>Zobraziť aj vybavené</span></label>
        <button className="mbtn" onClick={load}>Obnoviť</button>
      </div>
      {err && <div className="err">{err}</div>}
      {orders && shown.length === 0 && <p className="hint">Žiadne objednávky.</p>}
      {shown.length > 0 && (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Prijatá</th><th>Spoločnosť</th><th>Kontakt</th><th>Verzia</th><th>Stav</th><th></th></tr>
            </thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.id}>
                  <td className="src">{fmt(o.at)}<br />{o.id}</td>
                  <td><b>{o.company}</b>{o.ico && <> · <a href={`/app?ico=${o.ico}`}>{o.ico}</a></>}{o.message && <div className="src">{o.message}</div>}</td>
                  <td>{o.contactName}<br /><a href={`mailto:${o.email}`}>{o.email}</a>{o.phone && <><br />{o.phone}</>}</td>
                  <td>{PLAN[o.plan] || o.plan}{o.option ? ` ${o.option}` : ""}{o.amlAddon ? " + AML" : ""}{o.yearly ? " · ročne" : ""}{o.oneOff ? ` · ${o.oneOff}` : ""}<br /><span className="src">{o.plan === "jednorazove" ? (o.target || "–") : `${o.users} používateľov${o.volume ? ` · ${o.volume}/mes.` : ""}`}{o.strazca ? " · Strážca" : ""}</span>{(() => { const c = creditFor(o, orders || []); return c ? <div className="f-warning src" title="VOP čl. 4: cena jednorazového overenia sa odpočíta z prvej faktúry, ak do 30 dní objedná balík">Odpočítať z prvej faktúry {c.price} € (jednorazové {c.id})</div> : null; })()}</td>
                  <td><span className={`pill ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span></td>
                  <td>
                    <div className="row-actions">
                      {onCreateOrg && o.status !== "done" && <button className="mbtn" onClick={() => onCreateOrg(o)}>Založiť firmu</button>}
                      {o.status !== "contacted" && <button className="mbtn" onClick={() => setStatus(o.id, "contacted")}>Oslovená</button>}
                      {o.status !== "done" && <button className="mbtn" onClick={() => setStatus(o.id, "done")}>Vybavená</button>}
                      {o.status === "done" && <button className="mbtn" onClick={() => setStatus(o.id, "new")}>Otvoriť znova</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
