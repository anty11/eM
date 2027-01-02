"use client";

import { useState } from "react";
import { withOrg } from "./org";

/**
 * Tlač vzorového dokumentu až po potvrdení „na vlastné riziko“ (uloží sa kto a kedy). `locked` patrí do triedy `pvc-locked` na <main> –
 * nepotvrdený dokument sa neukáže ani pri tlači z prehliadača (Ctrl+P).
 */
export function usePrintGate({ endpoint, text, what, blocked }: { endpoint: string; text: string; what: string; /** dôvod, prečo sa teraz netlačí (neuložené zmeny) */ blocked?: string }) {
  const [confirmed, setConfirmed] = useState(false);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function print() {
    if (confirmed) return window.print();
    setBusy(true); setErr("");
    try {
      const x = await fetch(withOrg(endpoint), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm", agree }) });
      if (!x.ok) throw new Error((await x.json().catch(() => ({}))).error || `Chyba ${x.status}`);
      setConfirmed(true);
      setTimeout(() => window.print(), 200); // až po prekreslení – nepotvrdený dokument sa netlačí
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return {
    locked: !confirmed || Boolean(blocked),
    setConfirmed,
    button: <button className="btn" onClick={print} disabled={busy || Boolean(blocked) || (!confirmed && !agree)} title={blocked || undefined}>{busy ? "Ukladám potvrdenie…" : "Vytlačiť / PDF"}</button>,
    box: (
      <>
        {!confirmed && (
          <div className="no-print pvc-confirm">
            <label className="check-row"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{text}</span></label>
            <small>Potvrdenie je potrebné pred vytlačením alebo uložením do PDF. Uložíme, kto a kedy ho dal.</small>
            {err && <div className="err">{err}</div>}
          </div>
        )}
        <p className="pvc-lock-note">{what} sa vytlačí až po potvrdení na stránke (tlačidlo „Vytlačiť / PDF“).</p>
      </>
    ),
  };
}
