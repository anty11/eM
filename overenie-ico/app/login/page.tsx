"use client";

import { clearClientData } from "../components/org";
import { useEffect, useState } from "react";
import { Wordmark } from "../components/Logo";
import { FIRMS } from "../components/site/SiteShell";
import { ListsUpdated } from "../components/site/live";
import PasswordInput from "../components/PasswordInput";

type Mode = "login" | "code" | "forgot" | "reset" | "2fa";

const TITLE: Record<Mode, string> = { login: "Prihlásenie", code: "Nastavenie hesla", forgot: "Zabudnuté heslo", reset: "Nové heslo", "2fa": "Overenie v dvoch krokoch" };
const LEAD: Record<Mode, string> = {
  login: "Prístup majú len používatelia pridaní správcom vašej firmy alebo prevádzkovateľom.",
  code: "Zadajte jednorazový kód z pozvánky (alebo od správcu) a zvoľte si heslo.",
  forgot: "Zadajte e-mail účtu. Pošleme naň kód na nastavenie nového hesla – súčasné heslo platí, kým si nenastavíte nové.",
  reset: "Zadajte kód z e-mailu (platí 1 hodinu) a zvoľte si nové heslo.",
  "2fa": "Otvorte overovaciu aplikáciu v telefóne a zadajte aktuálny kód. Ak telefón nemáte, použite jeden zo záložných kódov.",
};
const BUTTON: Record<Mode, string> = { login: "Prihlásiť sa", code: "Nastaviť heslo a prihlásiť", forgot: "Poslať kód", reset: "Nastaviť nové heslo", "2fa": "Overiť a prihlásiť" };

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [ticket, setTicket] = useState("");
  const [otp, setOtp] = useState("");

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (p.get("email")) setEmail(p.get("email")!);
    if (p.get("mode") === "code") setMode("code");
    if (p.get("mode") === "reset") setMode("reset");
  }, []);

  function next() {
    const n = new URLSearchParams(location.search).get("next");
    clearClientData();
    location.href = n && n.startsWith("/") && !n.startsWith("//") ? n : "/app";
  }

  const post = async (url: string, body: object) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { r, j: await r.json().catch(() => ({})) };
  };

  function go(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const setting = mode === "code" || mode === "reset";
    if (setting && password !== password2) return setError("Heslá sa nezhodujú.");
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { r, j } = await post("/api/auth/forgot", { email });
        if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
        if (j.mail) {
          setMode("reset");
          setInfo(j.message);
        } else setInfo(j.message);
        return;
      }
      if (mode === "2fa") {
        const { r, j } = await post("/api/auth/2fa", { ticket, code: otp });
        if (r.status === 401 && /vypršalo/.test(j.error || "")) {
          setMode("login");
          setOtp("");
        }
        if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
        return next();
      }
      const { r, j } = await post(mode === "login" ? "/api/auth/login" : "/api/auth/setup", mode === "login" ? { email, password } : { email, code, password });
      if (r.status === 409 && mode === "login") {
        setMode("code");
        setPassword("");
        throw new Error(j.error);
      }
      if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
      if (j.twoFactor) {
        setTicket(j.ticket);
        setOtp("");
        setMode("2fa");
        return;
      }
      next();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-split">
      <aside className="auth-brand">
        <a href="/" aria-label="Obozretne – úvod" style={{ textDecoration: "none" }}><Wordmark size={30} onDark /></a>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <span className="auth-eyebrow">Klientska sekcia</span>
          <h1>Vitajte<br /><span className="acc">späť.</span></h1>
          <p>Preverenie partnera, AML záznam, databáza preverení a archív protokolov vašej firmy na jednom mieste.</p>
        </div>
        <div className="auth-foot">
          <ListsUpdated />
          <span>Odborná záštita: {FIRMS.lexnera.legal} a {FIRMS.urban.legal}</span>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-box">
          <div>
            <h2>{TITLE[mode]}</h2>
            <p className="lead">{LEAD[mode]}</p>
          </div>
          {mode !== "2fa" && mode !== "forgot" && mode !== "reset" && <div className="auth-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "on" : ""} onClick={() => go("login")}>Prihlásenie</button>
            <button type="button" role="tab" aria-selected={mode === "code"} className={mode === "code" ? "on" : ""} onClick={() => go("code")}>Prvé prihlásenie / nový kód</button>
          </div>}
          <form onSubmit={submit}>
            {mode !== "2fa" && (
              <div className="field">
                <label htmlFor="email">E-mail</label>
                <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={mode !== "reset"} />
              </div>
            )}
            {(mode === "code" || mode === "reset") && (
              <div className="field">
                <label htmlFor="code">{mode === "reset" ? "Kód z e-mailu" : "Jednorazový kód"}</label>
                <input id="code" autoComplete="one-time-code" required placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} style={{ letterSpacing: "0.08em" }} autoFocus={mode === "reset"} />
              </div>
            )}
            {mode === "2fa" && (
              <div className="field">
                <label htmlFor="otp">Kód z aplikácie (6 číslic) alebo záložný kód</label>
                <input id="otp" inputMode="text" autoComplete="one-time-code" required autoFocus placeholder="123 456" value={otp} onChange={(e) => setOtp(e.target.value)} style={{ letterSpacing: "0.12em", fontSize: 20 }} />
              </div>
            )}
            {(mode === "login" || mode === "code" || mode === "reset") && (
              <div className="field">
                <label htmlFor="pw">{mode === "login" ? "Heslo" : "Nové heslo (aspoň 10 znakov)"}</label>
                <PasswordInput id="pw" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? undefined : 10} value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            )}
            {(mode === "code" || mode === "reset") && (
              <div className="field">
                <label htmlFor="pw2">Nové heslo znova</label>
                <PasswordInput id="pw2" autoComplete="new-password" required value={password2} onChange={(e) => setPassword2(e.target.value)} />
              </div>
            )}
            <button className="btn auth-submit" disabled={busy}>{busy ? "Moment…" : BUTTON[mode]}</button>
            {info && <div className="okmsg">{info}</div>}
            {error && <div className="err">{error}</div>}
          </form>
          {mode === "login" && <p className="hint"><button type="button" className="linkbtn" onClick={() => go("forgot")}>Zabudli ste heslo?</button></p>}
          {(mode === "forgot" || mode === "reset" || mode === "2fa") && <p className="hint"><button type="button" className="linkbtn" onClick={() => go("login")}>← Späť na prihlásenie</button></p>}
          <div className="auth-verify"><span>Máte v ruke protokol a chcete overiť jeho pravosť?</span><a href="/overit">Overiť protokol →</a></div>
        </div>
      </main>
    </div>
  );
}
