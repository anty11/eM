"use client";

import { useEffect, useState } from "react";
import { selectedOrg, withOrg } from "./org";

type U = { plan: { name: string; amlAddon?: boolean } | null; period: string; checks: { used: number; limit: number | null; over: number; overPrice?: number }; aml: { used: number; limit: number | null; over: number; overPrice?: number }; retro?: { used: number; limit: number | null; over: number; overPrice?: number } };
const d = (iso: string) => new Date(iso).toLocaleDateString("sk-SK");
const eur = (n: number) => `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Využitie balíka v aktuálnom fakturačnom období – preverenia a AML oproti limitu; upozorní pri 80 % a nad limitom. */
export default function UsageBar({ kind = "both", isAdmin = false }: { kind?: "check" | "aml" | "both"; isAdmin?: boolean }) {
  const [u, setU] = useState<U | null>(null);
  useEffect(() => {
    if (isAdmin && !selectedOrg()) return;
    fetch(withOrg("/api/usage")).then((r) => (r.ok ? r.json() : null)).then(setU).catch(() => {});
  }, [isAdmin]);
  if (!u?.plan) return null;
  const item = (label: string, x: U["checks"]) => {
    if (x.limit === 0 && x.used === 0) return null;
    const pct = x.limit ? Math.min(100, Math.round((x.used / x.limit) * 100)) : 0;
    const cls = x.limit === null ? "" : x.over > 0 ? " over" : pct >= 80 ? " warn" : "";
    return (
      <span className={`usage-item${cls}`} key={label}>
        <b>{label}:</b> {x.used}{x.limit === null ? " (bez limitu)" : ` z ${x.limit}`}
        {x.limit ? <i className="usage-track"><i style={{ width: `${pct}%` }} /></i> : null}
        {x.limit ? (
          x.over > 0 && x.overPrice ? <small> · limit vyčerpaný, nad limit {x.over} × {eur(x.overPrice)} – doúčtuje sa v ďalšej faktúre</small>
          : x.used >= x.limit ? <small> · limit vyčerpaný{x.overPrice ? `, ďalšie ${eur(x.overPrice)} za každé overenie` : ""}</small>
          : <small> · <b className="usage-left">zostáva {x.limit - x.used}</b>{pct >= 80 ? " – blížite sa k limitu" : ""}</small>
        ) : null}
      </span>
    );
  };
  return (
    <div className="usage-bar no-print">
      <span className="src">Balík {u.plan.name}{u.plan.amlAddon ? " + AML" : ""} · obdobie od {d(u.period)}</span>
      {(kind === "check" || kind === "both") && item("Preverenia", u.checks)}
      {(kind === "aml" || kind === "both") && item("AML overenia", u.aml)}
      {(kind === "check" || kind === "both") && u.retro && u.retro.used > 0 && (
        <span className="usage-item"><b>Spätné preverenia:</b> {u.retro.used} × {eur(u.retro.overPrice || 0)} – doúčtuje sa v ďalšej faktúre</span>
      )}
    </div>
  );
}
