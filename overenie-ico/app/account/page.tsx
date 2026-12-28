"use client";

import { useState } from "react";
import { withOrg } from "../components/org";
import Header, { useMe } from "../components/Header";
import TeamPanel, { ROLE_LABEL } from "../components/TeamPanel";
import TwoFactorCard from "../components/TwoFactorCard";
import UsageBar from "../components/UsageBar";
import PasswordInput from "../components/PasswordInput";

export default function AccountPage() {
  const me = useMe();
  const [oldPassword, setOld] = useState("");
  const [newPassword, setNew] = useState("");
  const [newPassword2, setNew2] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== newPassword2) return setMsg({ ok: false, text: "Nové heslá sa nezhodujú." });
    const r = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oldPassword, newPassword }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      setOld(""); setNew(""); setNew2("");
      setMsg({ ok: true, text: "Heslo bolo zmenené. Ostatné prihlásenia boli odhlásené." });
    } else setMsg({ ok: false, text: j.error || "Zmena hesla zlyhala." });
  }

  return (
    <>
      <Header me={me} active="account" />
      <main className="wrap">
        <section className="hero" style={{ paddingBottom: 0 }}>
          <h1>Môj účet</h1>
          <p>{me ? `${me.name ? `${me.name} · ` : ""}${me.email} · ${me.role === "admin" ? "správca platformy" : `${me.orgName || "firma"} · ${ROLE_LABEL[me.orgRole || "preverovatel"].toLowerCase()}`} ${me.planName ? ` · balík ${me.planName}` : ""}` : "…"}</p>
        </section>

        {me && me.role !== "admin" && me.planName && (
          <section className="card">
            <h2>Využitie balíka</h2>
            <UsageBar />
            <p className="hint">Preverenia nad limit balíka sa doúčtujú v nasledujúcej faktúre; nevyčerpané sa neprenášajú.</p>
          </section>
        )}

        {me && me.role !== "admin" && <TeamPanel meEmail={me.email} manager={me.orgRole === "spravca"} />}

        <section className="card">
          <h2>Preverenia a záznamy</h2>
          <p className="hint" style={{ margin: 0 }}>
            Preverené spoločnosti, archív protokolov, AML záznamy a rozpracované koncepty nájdete v časti <a href="/app/prehlad">Prehľad</a>.
          </p>
        </section>

        {me && (me.role === "admin" || me.orgRole === "spravca") && (
          <section className="card">
            <h2>Export údajov</h2>
            <p className="hint">
              Všetky údaje firmy v jednom súbore ZIP: preverené firmy, zapečatené protokoly, záznamy AML, program vlastnej činnosti a školenia,
              dotazníky klientov, Strážca a protokol činností. Hodí sa na vlastnú archiváciu, pre audítora alebo pri ukončení spolupráce.
              Prílohy k záznamom AML stiahnete priamo zo záznamu.
            </p>
            <a className="btn" href={withOrg("/api/account/export")} download>Stiahnuť všetky údaje (ZIP)</a>
          </section>
        )}

        <div className="card" style={{ maxWidth: 480 }}>
          <h2>Zmena hesla</h2>
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="o">Súčasné heslo</label>
              <PasswordInput id="o" autoComplete="current-password" required value={oldPassword} onChange={(e) => setOld(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="n">Nové heslo (aspoň 10 znakov)</label>
              <PasswordInput id="n" autoComplete="new-password" minLength={10} required value={newPassword} onChange={(e) => setNew(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="n2">Nové heslo znova</label>
              <PasswordInput id="n2" autoComplete="new-password" required value={newPassword2} onChange={(e) => setNew2(e.target.value)} />
            </div>
            <button className="btn">Zmeniť heslo</button>
            {msg && <div className={msg.ok ? "okmsg" : "err"}>{msg.text}</div>}
          </form>
        </div>
        {me && <TwoFactorCard on={me.twoFactor} recoveryLeft={me.recoveryLeft} onChange={() => location.reload()} />}
      </main>
    </>
  );
}
