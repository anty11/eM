"use client";

import { useEffect, useState } from "react";

type Status = { sanctionsAt: string | null; counts: Record<string, number>; pepAt: string | null; pepCount: number };

let cache: Promise<Status | null> | null = null;
/** Stav zoznamov sa načíta raz na stránku (všetky výskyty zdieľajú jeden dopyt). */
export function useListsStatus() {
  const [s, setS] = useState<Status | null>(null);
  useEffect(() => {
    cache ??= fetch("/api/lists-status").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    let live = true;
    cache.then((v) => live && setS(v));
    return () => { live = false; };
  }, []);
  return s;
}

/** „dnes 05:30“ / „včera 05:30“ / „23. 12. 05:30“ v časovom pásme Bratislavy. */
export function whenLabel(iso: string, now = new Date()) {
  const d = new Date(iso);
  const tz = { timeZone: "Europe/Bratislava" } as const;
  const day = (x: Date) => x.toLocaleDateString("sk-SK", tz);
  const time = d.toLocaleTimeString("sk-SK", { ...tz, hour: "2-digit", minute: "2-digit" });
  if (day(d) === day(now)) return `dnes ${time}`;
  if (day(d) === day(new Date(now.getTime() - 86400000))) return `včera ${time}`;
  return `${d.toLocaleDateString("sk-SK", { ...tz, day: "numeric", month: "numeric" })} ${time}`;
}

export function ListsUpdated({ prefix = "Zoznamy aktualizované" }: { prefix?: string }) {
  const s = useListsStatus();
  const at = s?.sanctionsAt;
  return <span className="n-live">{at ? `${prefix} ${whenLabel(at)}` : "Sankčné zoznamy a PEP obnovujeme denne"}</span>;
}

/** Ukážka Strážcu s funkčným prepínačom (na webe len ukážka; Strážca je v klientskej sekcii). */
export function WatchDemo() {
  const [on, setOn] = useState(true);
  return (
    <div className="n-watch">
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <span className="n-eyebrow" style={{ color: "var(--b-gold-light)" }}>Strážca · v klientskej sekcii</span>
          <button type="button" className="n-switch" aria-pressed={on} onClick={() => setOn(!on)}>
            <span>{on ? "Zapnutý" : "Vypnutý"}</span><i aria-hidden />
          </button>
        </div>
        <h2>Upozorníme vás, keď sa u&nbsp;partnera <span className="n-acc light">niečo zmení.</span></h2>
        <p>Zoznamy dlžníkov a sankčné zoznamy kontrolujeme pri sledovaných partneroch každý deň, obchodný register, DPH a konkurzy raz mesačne. Každú zmenu vám pošleme e-mailom a raz mesačne aj prehľad – aj keď sa nič nezmenilo.</p>
        <div className="n-tags"><span>Nový dlh</span><span>Konkurz</span><span>Zmena konateľa</span><span>Zmena spoločníka</span><span>Sankčný zoznam</span><span>Zánik</span></div>
      </div>
      <div>
        <span className="n-eyebrow" style={{ color: "#9c93b8" }}>Ukážka zmeny</span>
        <div className={`n-mail${on ? "" : " off"}`}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12, color: "var(--b-muted)" }}><span>Strážca · obozretne.sk</span><span>ukážka</span></div>
          <b style={{ fontSize: 17 }}>Vzorová spoločnosť s.r.o.: zmena konateľa</b>
          <span style={{ fontSize: 14, color: "var(--b-body)", lineHeight: 1.45 }}>Skóre sa nezmenilo (84). Odporúčame overiť, kto je oprávnený podpísať zmluvu.</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: "var(--b-pur)" }}>Otvoriť nový protokol →</span>
        </div>
        <span style={{ fontSize: 13, color: "#9c93b8" }}>{on ? "Strážcu zapnete pri každom partnerovi jedným klikom – priamo pod výsledkom preverenia." : "Strážca je vypnutý – upozornenia neprídu."}</span>
        <a className="n-watch-price" href="/objednavka#balik">V Balíku Plus, Pro a Premium · k Balíku Štart +19 € mesačne →</a>
      </div>
    </div>
  );
}
