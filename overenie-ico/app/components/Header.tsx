"use client";

import { useEffect, useState } from "react";
import { Wordmark } from "./Logo";
import { claimClientData, clearClientData, selectedOrg, setSelectedOrg } from "./org";

export interface Me {
  email: string;
  role: "admin" | "user";
  mode?: "firma" | "advokat";
  name?: string;
  orgId?: string;
  orgName?: string;
  orgRole?: "spravca" | "preverovatel" | "citatel";
  twoFactor?: boolean;
  recoveryLeft?: number;
  /** doplnky za poplatok aktivované pre firmu */
  addons?: { program?: boolean; priority?: boolean; bulk?: boolean; watch?: boolean; retro?: boolean; policy?: boolean };
  planName?: string;
  /** účet na jednorazové overenia (bez balíka) */
  oneOff?: boolean;
}

interface OrgRow { id: string; name: string; mode: "firma" | "advokat"; disabled?: boolean; used: number; seats: number }

/** Výber firmy, v mene ktorej správca platformy pracuje (preverenia, databáza, kontakty). */
export function OrgPicker() {
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [sel, setSel] = useState("");
  useEffect(() => {
    setSel(selectedOrg());
    fetch("/api/admin/orgs").then((r) => r.json()).then((j) => Array.isArray(j) && setOrgs(j)).catch(() => {});
  }, []);
  return (
    <select
      className="org-pick no-print"
      value={sel}
      onChange={(e) => { clearClientData(true); setSelectedOrg(e.target.value); location.reload(); }}
      title="Firma, v mene ktorej pracujete"
    >
      <option value="">– zvoľte firmu –</option>
      {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}{o.disabled ? " (pozastavená)" : ""}</option>)}
    </select>
  );
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.status === 401 ? (location.href = "/login", null) : r.json()))
      .then((j) => {
        if (!j) return;
        // rozpracované údaje v prehliadači patria len tomuto používateľovi a firme (správca: zvolenej firme)
        if (claimClientData(`${j.email}|${j.orgId || ""}|${j.role === "admin" ? selectedOrg() : ""}`)) return location.reload();
        setMe(j);
      })
      .catch(() => {});
  }, []);
  return me;
}

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" });
  clearClientData();
  location.href = "/login";
}

export default function Header({ me, active }: { me?: Me | null; active?: "check" | "admin" | "account" | "aml" | "watch" | "overview" }) {
  const item = (key: string, href: string, label: string) => (
    <a href={href} className={active === key ? "on" : undefined} aria-current={active === key ? "page" : undefined}>{label}</a>
  );
  return (
    <header className="top">
      <div className="wrap">
        <a className="brand" href="/" style={{ textDecoration: "none", color: "inherit" }} aria-label="Obozretne – úvodná stránka webu">
          <Wordmark size={24} />
        </a>
        {me ? (
          <nav className="nav no-print">
            {item("check", "/app", "Preverenie")}
            {item("aml", "/app/aml", "AML")}
            {item("overview", "/app/prehlad", "Prehľad")}
            {!me.oneOff && item("watch", "/app/strazca", "Strážca")}
            {me.role === "admin" && item("admin", "/admin", "Administrácia")}
            <span className="nav-end">
              {me.role === "admin" ? <OrgPicker /> : me.orgName && <span className="who org" title="Vaša spoločnosť">{me.orgName}</span>}
              <a href="/account" className="who" title="Môj účet">{me.name || me.email}</a>
              <button className="linkbtn" onClick={logout}>Odhlásiť</button>
            </span>
          </nav>
        ) : (
          <a href="/" className="who" style={{ fontSize: 14 }}>← obozretne.sk</a>
        )}
      </div>
    </header>
  );
}
