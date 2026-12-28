"use client";

/**
 * Firma, v mene ktorej pracuje správca platformy (uložená v prehliadači). Používatelia firiem ju nepotrebujú –
 * server pre nich parameter `org` ignoruje a vždy použije ich vlastnú firmu.
 */
const KEY = "oi_org";

export function selectedOrg(): string {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}

export function setSelectedOrg(id: string) {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {}
}

/** Doplní `org=` do adresy API, ak je zvolená firma. */
export function withOrg(url: string): string {
  const o = selectedOrg();
  if (!o) return url;
  return `${url}${url.includes("?") ? "&" : "?"}org=${encodeURIComponent(o)}`;
}

/**
 * Údaje rozpracované v prehliadači (posledné preverenie, AML koncept v karte, nedávne hľadania, meno autora) patria jednému
 * používateľovi a jednej firme. Pri prihlásení, odhlásení a zmene účtu alebo zvolenej firmy sa zmažú, aby sa v tom istom
 * prehliadači neukázali dáta inej firmy (napr. po odhlásení správcu a prihlásení klienta).
 */
const OWNER = "obozretne:owner";
const LOCAL_KEYS = ["recent", "author"];
export function clearClientData(keepOrg = false) {
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith("obozretne:")) sessionStorage.removeItem(k);
    for (const k of Object.keys(localStorage)) if (k.startsWith("obozretne:") || LOCAL_KEYS.includes(k)) localStorage.removeItem(k);
    if (!keepOrg) localStorage.removeItem(KEY);
  } catch {}
}
/** Vráti true, ak sa vlastník údajov v prehliadači zmenil (údaje boli zmazané a stránku treba načítať znova). */
export function claimClientData(owner: string): boolean {
  try {
    const prev = localStorage.getItem(OWNER);
    if (prev === owner) return false;
    clearClientData(true);
    localStorage.setItem(OWNER, owner);
    return prev !== null;
  } catch {
    return false;
  }
}
