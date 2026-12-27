"use client";

import { useEffect, useState } from "react";
import type { HealthItem, HealthReport } from "@/lib/health";

const LABEL: Record<HealthItem["state"], { t: string; c: string }> = {
  ok: { t: "OK", c: "f-positive" },
  backup: { t: "záloha", c: "f-warning" },
  manual: { t: "ručne", c: "f-warning" },
  error: { t: "chyba", c: "f-critical" },
};

/** Administrácia: ranná kontrola zdrojov (cron 06:00, `lib/health.ts`) – posledný výsledok, história, spustenie hneď. */
export default function HealthPanel() {
  const [last, setLast] = useState<HealthReport | null>(null);
  const [log, setLog] = useState<{ at: string; problems: number; bad: string[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/health").then((r) => r.json()).then((j) => { setLast(j.last); setLog(j.log || []); }).catch(() => undefined);
  }, []);
  const run = async () => {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/health", { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setLast(j.last);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const rows = last ? [...last.items, ...last.indexes] : [];
  const bad = rows.filter((i) => i.state !== "ok");
  return (
    <section className="card">
      <h2>Ranná kontrola zdrojov</h2>
      <p className="muted">
        Každý deň o 6:00 sa preverí testovacia firma (IČO {last?.ico || "z HEALTH_ICO"}) a skontroluje sa vek denných kópií. Pri probléme príde e-mail
        správcom. „Záloha“ = klient dostal výsledok zo zálohy, „ručne“ = zdroj ostal na ručné overenie.
      </p>
      <div className="actions">
        <button type="button" className="btn" onClick={run} disabled={busy}>{busy ? "Kontrolujem… (do 2 minút)" : "Skontrolovať teraz"}</button>
        {err && <span className="f-critical">{err}</span>}
      </div>
      {last && (
        <>
          <p>
            <b>{new Date(last.at).toLocaleString("sk-SK")}</b> · {Math.round(last.ms / 1000)} s ·{" "}
            {bad.length ? <span className="f-critical">{bad.length} {bad.length === 1 ? "problém" : bad.length < 5 ? "problémy" : "problémov"}</span> : <span className="f-positive">všetko funguje</span>}
          </p>
          <table className="tbl">
            <tbody>
              {[...bad, ...rows.filter((i) => i.state === "ok")].map((i) => (
                <tr key={i.id}>
                  <td className={LABEL[i.state].c} style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{LABEL[i.state].t}</td>
                  <td>{i.name}</td>
                  <td className="muted">{i.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {log.length > 1 && (
        <details>
          <summary>História (30 dní)</summary>
          <ul>
            {log.map((l) => <li key={l.at}>{new Date(l.at).toLocaleDateString("sk-SK")}: {l.problems ? `${l.problems} – ${l.bad.join(", ")}` : "OK"}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
