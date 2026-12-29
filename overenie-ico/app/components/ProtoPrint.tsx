/**
 * Tlačová hlavička a podpisový blok protokolu o preverení partnera (rovnaké v živom protokole aj v zapečatenom archíve).
 * Vzhľad podľa ukážky protokolu: logo vľavo, názov dokumentu vpravo, údaje o preverení v štyroch poliach, na konci podpis.
 */
const dt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");

export function ProtoHead(p: { name?: string; ico?: string; address?: string; scanId?: string; scannedAt?: string; author?: string; orgName?: string; mode?: string; asOf?: string | null }) {
  return (
    <div className="print-only print-head ph2">
      <div className="ph2-top">
        <span className="ph-word"><span className="o">o</span>bozretne<span className="d">.</span></span>
        <div className="ph2-doc">
          <div className="ph-label">Protokol o preverení obchodného partnera</div>
          {p.mode && <div className="ph2-mode">{p.mode}</div>}
        </div>
      </div>
      <h1>{p.name || "Neznámy subjekt"}</h1>
      <div className="ph2-sub">IČO {p.ico || "–"}{p.address ? ` · ${p.address}` : ""}</div>
      {p.asOf && <div className="ph-retro">Spätné preverenie k rozhodnému dátumu začiatku spolupráce {new Date(p.asOf).toLocaleDateString("sk-SK")}</div>}
      <div className="ph2-meta">
        <div><small>Číslo preverenia</small><b>{p.scanId || "–"}</b></div>
        <div><small>Čas preverenia</small><b>{dt(p.scannedAt)}</b></div>
        <div><small>Vypracoval</small><b>{p.author || "–"}</b></div>
        <div><small>Pre firmu</small><b>{p.orgName || "–"}</b></div>
      </div>
    </div>
  );
}

/** Podpis povereného zamestnanca: meno vypísané, dátum a čas preverenia, miesto na vlastnoručný podpis. */
export function ProtoSign({ author, at }: { author?: string; at?: string }) {
  return (
    <div className="print-only proto-sign">
      <div><small>Vypracoval (poverený zamestnanec)</small><b>{author || " "}</b></div>
      <div><small>Dátum a čas preverenia</small><b>{dt(at)}</b></div>
      <div><small>Podpis</small><b className="line">&nbsp;</b></div>
    </div>
  );
}
