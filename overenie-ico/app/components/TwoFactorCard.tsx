"use client";

import { useState } from "react";
import PasswordInput from "./PasswordInput";

/** Môj účet → Dvojstupňové overenie (voliteľné): zapnutie cez QR kód, záložné kódy, vypnutie heslom a kódom. */
export default function TwoFactorCard({ on, recoveryLeft, onChange }: { on?: boolean; recoveryLeft?: number; onChange: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [off, setOff] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(method: string, body?: object) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/auth/2fa/setup", { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      return j;
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <h2>Dvojstupňové overenie</h2>
      {recovery ? (
        <>
          <p className="okmsg" style={{ marginTop: 0 }}>Dvojstupňové overenie je zapnuté. Ostatné prihlásenia boli odhlásené.</p>
          <p style={{ fontSize: 14 }}><b>Záložné kódy – uložte si ich teraz, znova sa nezobrazia.</b> Každý kód sa dá použiť raz, keď nemáte telefón pri sebe.</p>
          <div className="twofa-codes">{recovery.map((c) => <code key={c}>{c}</code>)}</div>
          <div className="toolbar">
            <button className="btn" onClick={() => navigator.clipboard?.writeText(recovery.join("\n"))}>Kopírovať kódy</button>
            <button className="btn ghost" onClick={() => { setRecovery(null); onChange(); }}>Hotovo</button>
          </div>
        </>
      ) : on ? (
        <>
          <p style={{ marginTop: 0, fontSize: 14 }}><span className="pill s-ok">Zapnuté</span> Pri prihlásení zadávate aj kód z aplikácie v telefóne. Zostávajúce záložné kódy: <b>{recoveryLeft ?? 0}</b>.</p>
          {!off ? (
            <button className="btn ghost" onClick={() => setOff(true)}>Vypnúť dvojstupňové overenie</button>
          ) : (
            <form onSubmit={async (e) => { e.preventDefault(); if (await call("DELETE", { password, code })) { setOff(false); setPassword(""); setCode(""); onChange(); } }}>
              <div className="field"><label htmlFor="tf-pw">Heslo</label><PasswordInput id="tf-pw" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
              <div className="field"><label htmlFor="tf-c">Kód z aplikácie alebo záložný kód</label><input id="tf-c" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} /></div>
              <div className="toolbar"><button className="btn" disabled={busy}>Vypnúť</button><button type="button" className="btn ghost" onClick={() => setOff(false)}>Zrušiť</button></div>
            </form>
          )}
        </>
      ) : setup ? (
        <>
          <ol style={{ margin: "0 0 12px", paddingLeft: 18, fontSize: 14 }}>
            <li>V telefóne otvorte overovaciu aplikáciu (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
            <li>Naskenujte QR kód, alebo zadajte kľúč ručne.</li>
            <li>Zadajte 6-miestny kód, ktorý aplikácia ukáže.</li>
          </ol>
          <div className="twofa-setup">
            <span className="twofa-qr" role="img" aria-label="QR kód pre overovaciu aplikáciu" dangerouslySetInnerHTML={{ __html: setup.qr }} />
            <div>
              <span className="src">Kľúč na ručné zadanie</span>
              <code className="twofa-secret">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
              <form onSubmit={async (e) => { e.preventDefault(); const j = await call("PUT", { code }); if (j) { setRecovery(j.recovery); setSetup(null); setCode(""); } }}>
                <div className="field"><label htmlFor="tf-new">Kód z aplikácie</label><input id="tf-new" inputMode="numeric" autoComplete="one-time-code" required placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} style={{ letterSpacing: "0.12em", fontSize: 18 }} /></div>
                <div className="toolbar"><button className="btn" disabled={busy}>Zapnúť</button><button type="button" className="btn ghost" onClick={() => setSetup(null)}>Zrušiť</button></div>
              </form>
            </div>
          </div>
        </>
      ) : (
        <>
          <p style={{ marginTop: 0, fontSize: 14 }}>Voliteľné. Okrem hesla budete pri prihlásení zadávať aj kód z aplikácie v telefóne – aj keby niekto zistil vaše heslo, bez telefónu sa neprihlási.</p>
          <button className="btn" disabled={busy} onClick={async () => { const j = await call("POST"); if (j) setSetup(j); }}>Zapnúť dvojstupňové overenie</button>
        </>
      )}
      {msg && <div className={msg.ok ? "okmsg" : "err"}>{msg.text}</div>}
    </div>
  );
}
