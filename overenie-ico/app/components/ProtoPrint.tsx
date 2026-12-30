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
          <div className="ph-label">Protokol o preverení partnera</div>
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

/**
 * Upozornenie k údajom zo zdrojov – na obrazovke aj v tlači každého protokolu (živý výsledok aj archív).
 * Obmedzuje právne riziko pri chybnom alebo neaktuálnom zápise v registri: kto za údaj zodpovedá, čo znamená
 * „bez záznamu“, povinnosť overiť negatívne zistenie v zdroji a kam nahlásiť nesúlad (VOP Čl. 6).
 */
export function ProtoNotice({ scanId }: { scanId?: string }) {
  const subject = encodeURIComponent(`Nesúlad údaja – preverenie ${scanId || ""}`.trim());
  return (
    <div className="proto-notice">
      <b>Upozornenie k údajom.</b> Protokol je súhrn záznamov verejných registrov a zoznamov v čase preverenia uvedenom v protokole.
      Údaje preberáme bez zmeny – za ich správnosť, úplnosť a aktuálnosť zodpovedá správca príslušného registra a register môže
      skutočnosť zapísať s oneskorením. „Bez záznamu“ znamená len to, že sa záznam v danom zdroji a čase nenašiel. Pred rozhodnutím
      na základe negatívneho zistenia (najmä odmietnutím obchodu) overte záznam priamo v zdroji – odkaz je pri každej kontrole.
      Hodnotenie je informačný podklad, nie posudok o subjekte; o obchode rozhoduje objednávateľ. Nesúlad s registrom nahláste
      do 30 dní na <a href={`mailto:info@obozretne.sk?subject=${subject}`}>info@obozretne.sk</a>{scanId ? ` s číslom preverenia ${scanId}` : ""};
      preverená osoba podáva námietku na obozretne.sk/oprava-udajov.
    </div>
  );
}
