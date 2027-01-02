"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { withOrg } from "./org";
import type { FirmData } from "@/lib/aml/firm";
import type { Suggestion } from "@/lib/suggest";

/**
 * Údaje firmy s predvyplnením z Registra právnických osôb – spoločné pre program vlastnej činnosti a smernicu o preverovaní partnerov.
 * Nevyplnený dokument (`auto`) sa doplní sám, len prázdne polia; inak po výbere firmy, zadaní IČO alebo tlačidlom. Nič neukladá.
 */
export interface FirmValues { orgName?: string; ico?: string; address?: string; statutory?: string }
type Mode = "empty" | "refresh" | "replace";

export default function FirmFields({ value, onChange, endpoint, auto, labels, L, placeholder, noun, onFirm }: {
  value: FirmValues;
  /** funkčná zmena – register odpovie neskôr a nesmie prepísať to, čo používateľ medzitým napísal */
  onChange: (f: (x: FirmValues) => FirmValues) => void;
  endpoint: string;
  auto: boolean;
  labels: { name: string; ico: string; address: string; statutory: string };
  L: ComponentType<{ t: string; htmlFor?: string }>;
  placeholder?: string;
  /** „program uložte“ / „smernicu uložte“ */
  noun: string;
  onFirm?: (f: FirmData, mode: Mode) => void;
}) {
  const [reg, setReg] = useState<{ busy?: boolean; note?: string; warn?: boolean }>({});
  const [sugs, setSugs] = useState<Suggestion[]>([]);
  const [typed, setTyped] = useState("");
  const seqRef = useRef(0);
  const autoDone = useRef(false);

  async function fill(ico: string, mode: Mode) {
    const seq = ++seqRef.current;
    setReg({ busy: true });
    const j: { firm?: FirmData; reason?: string } = await fetch(withOrg(`${endpoint}?register=1${ico ? `&ico=${encodeURIComponent(ico)}` : ""}`)).then((x) => x.json()).catch(() => ({ reason: "Register teraz neodpovedá – údaje vyplňte ručne." }));
    if (seq !== seqRef.current) return; // medzitým používateľ vybral inú firmu
    const f = j.firm;
    if (!f) return setReg({ note: `${j.reason || "Údaje sa nepodarilo načítať."}${mode === "empty" ? "" : " Ostatné polia ostali nezmenené, skontrolujte ich."}`, warn: mode !== "empty" });
    onChange((x) => {
      // iné IČO v rozpísanom dokumente sa pri automatickom doplnení nemieša s údajmi z registra
      if (mode === "empty" && x.ico && x.ico.replace(/\D/g, "").padStart(8, "0") !== f.ico) return x;
      const v = (cur: string | undefined, next: string | undefined) => (mode === "replace" ? next || "" : mode === "refresh" ? next || cur : cur || next);
      return { ...x, orgName: v(x.orgName, f.name), ico: v(x.ico, f.ico), address: v(x.address, f.address), statutory: v(x.statutory, f.statutory) };
    });
    onFirm?.(f, mode);
    setReg({
      note: `Údaje sú doplnené z Registra právnických osôb${f.by === "name" ? ` podľa obchodného mena (${f.name}, IČO ${f.ico})` : ""} – skontrolujte ich a ${noun} uložte.${f.statutory || f.sole ? "" : " Štatutárny orgán register neuvádza, doplňte ho ručne."}${f.terminated ? " Pozor: firma je v registri zaniknutá." : ""}`,
      warn: Boolean(f.terminated),
    });
  }
  useEffect(() => {
    if (!auto || autoDone.current) return;
    autoDone.current = true;
    void fill("", "empty");
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const q = typed.trim();
    if (q.length < 2) return setSugs([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) => r.json()).then((j) => setSugs(j.items || [])).catch(() => {}), 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [typed]);
  const pick = (ico: string) => { setTyped(""); setSugs([]); void fill(ico, "replace"); };

  return (
    <>
      <div className="aml-grid">
        <div className="field">
          <L t={labels.name} htmlFor="firm-name" />
          <div style={{ position: "relative" }}>
            <input id="firm-name" value={value.orgName || ""} placeholder={placeholder} autoComplete="off" onChange={(e) => { const v = e.target.value; onChange((x) => ({ ...x, orgName: v })); setTyped(v); }} onBlur={() => setTimeout(() => setTyped(""), 150)} />
            {typed && sugs.length > 0 && (
              <ul className="suggest" role="listbox">
                {sugs.map((x) => (
                  <li key={x.ico}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x.ico)}>
                      <span className={`sg-dot${x.terminated ? " off" : ""}`} />
                      <span className="sg-main"><span className="sg-name">{x.name}</span><span className="sg-meta">IČO {x.ico}</span></span>
                      <span className="sg-town">{x.town || ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="field">
          <L t={labels.ico} htmlFor="firm-ico" />
          <input id="firm-ico" value={value.ico || ""} inputMode="numeric" onChange={(e) => { const v = e.target.value; onChange((x) => ({ ...x, ico: v })); if (/^\d{8}$/.test(v.replace(/\s/g, ""))) pick(v.replace(/\s/g, "")); }} />
        </div>
        <div className="field"><L t={labels.address} htmlFor="firm-address" /><input id="firm-address" value={value.address || ""} onChange={(e) => { const v = e.target.value; onChange((x) => ({ ...x, address: v })); }} /></div>
        <div className="field"><L t={labels.statutory} htmlFor="firm-statutory" /><input id="firm-statutory" value={value.statutory || ""} onChange={(e) => { const v = e.target.value; onChange((x) => ({ ...x, statutory: v })); }} /></div>
      </div>
      <p className="hint" role="status" style={{ marginTop: 0, ...(reg.warn ? { color: "var(--warn)" } : {}) }}>
        {reg.busy ? "Načítavam údaje firmy z registra…" : reg.note || "Stačí zadať IČO alebo vybrať firmu podľa názvu – sídlo a štatutárny orgán sa doplnia z registra."}{" "}
        {!reg.busy && <button type="button" className="linkbtn" onClick={() => fill((value.ico || "").replace(/\D/g, ""), "refresh")}>Načítať z registra</button>}
      </p>
    </>
  );
}

/** Štatutári „meno, funkcia; …“ ako ponuka mien. */
export const bodiesOf = (statutory?: string) =>
  (statutory || "").split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.lastIndexOf(", "); return i > 0 ? { name: x.slice(0, i), role: x.slice(i + 2), full: x } : { name: x, role: "", full: x }; });
