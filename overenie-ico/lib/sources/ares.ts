import { fetchWithTimeout } from "../http";

/**
 * ARES (Administratívny register ekonomických subjektov ČR, MF ČR) – verejné REST rozhranie, bez registrácie, bezplatne
 * (limit: nad 500 dopytov za minútu môže MF ČR obmedziť). Používa sa na české právnické osoby v štruktúre slovenského klienta:
 * obchodné meno, štatutári a spoločníci z obchodného registra ČR (veřejný rejstřík, „VR“) – vlastnícka štruktúra a návrh KUV
 * o úroveň nižšie aj cez českú materskú spoločnosť.
 * Endpoint: GET https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty-vr/{ičo} → { icoId, zaznamy: [ZaznamVr] };
 * 404 = subjekt nie je vo VR. Kľúče odpovede sa čítajú opatrne (dokumentácia MF ČR neuvádza všetky polia) – overenie: Diagnostika → ARES.
 */
export const aresBase = () => process.env.ARES_BASE_URL || "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest";

export const ARES_OFFICE = "Obchodný register ČR (ARES)";

export interface AresPerson {
  name: string;
  entity: boolean;
  ico?: string;
  dob?: string;
  country?: string;
}
export interface AresCompany {
  ico: string;
  name?: string;
  statutory: (AresPerson & { role: string })[];
  owners: (AresPerson & { share?: number })[];
  source: string;
  at: string;
}

const val = (x: any): string | undefined => {
  if (x === undefined || x === null) return undefined;
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return val(x.find((y) => !y?.datumVymazu) ?? x[0]);
  if (typeof x === "object") return val(x.hodnota ?? x.nazev ?? x.obchodniJmeno);
  return undefined;
};
const current = (xs: any): any[] => (Array.isArray(xs) ? xs.filter((x) => !x?.datumVymazu) : []);

/** Člen orgánu, ktorému členstvo alebo funkcia zanikla, sa nepočíta. */
const active = (c: any) => !c?.clenstvi?.clenstvi?.zanikClenstvi && !c?.clenstvi?.funkce?.zanikFunkce;

function person(o: any): AresPerson | null {
  if (!o) return null;
  const fo = o.fyzickaOsoba;
  const po = o.pravnickaOsoba;
  if (fo) {
    const name = [fo.titulPredJmenem, fo.jmeno, fo.prijmeni].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    return name ? { name, entity: false, dob: fo.datumNarozeni, country: fo.adresa?.kodStatu || fo.bydliste?.kodStatu || o.adresa?.kodStatu } : null;
  }
  if (po) {
    const name = val(po.obchodniJmeno) || val(po.nazev);
    return name ? { name, entity: true, ico: po.ico || po.icoId, country: po.adresa?.kodStatu || o.adresa?.kodStatu } : null;
  }
  return null;
}

/** Podiel v percentách z `velikostPodilu` (typObnos PROCENTA / ZLOMEK), inak undefined. */
function shareOf(podil: any[] | undefined): number | undefined {
  for (const p of current(podil)) {
    const v = p?.velikostPodilu;
    if (!v) continue;
    const typ = String(v.typObnos || "").toUpperCase();
    const raw = String(v.hodnota ?? "").replace(",", ".");
    if (typ.includes("PROC") || /%/.test(raw)) {
      const n = parseFloat(raw);
      if (Number.isFinite(n)) return n;
    }
    const fr = raw.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (fr && Number(fr[2])) return Math.round((Number(fr[1]) / Number(fr[2])) * 1000) / 10;
  }
  return undefined;
}

/** Spracovanie odpovede ARES VR (samostatne kvôli testom). */
export function parseAresVr(ico: string, j: any): AresCompany | null {
  const zaznamy: any[] = Array.isArray(j?.zaznamy) ? j.zaznamy : [];
  const z = zaznamy.find((x) => x?.primarniZaznam) || zaznamy[0];
  if (!z) return null;
  const statutory: AresCompany["statutory"] = [];
  for (const org of current(z.statutarniOrgany)) {
    const role = val(org.nazevOrganu) || "štatutárny orgán";
    for (const c of current(org.clenoveOrganu).filter(active)) {
      const p = person(c);
      if (p) statutory.push({ ...p, role: val(c.clenstvi?.funkce?.nazev) || val(c.nazevAngazma) || role });
    }
  }
  const owners: AresCompany["owners"] = [];
  // akciová spoločnosť: jediný akcionár je zapísaný v `akcionari` (ostatných OR ČR neuvádza)
  for (const a of current(z.akcionari)) {
    for (const m of [a, ...current(a.clenoveOrganu || [])]) {
      const p = person(m.osoba || m.Osoba || m);
      if (p && !owners.some((o) => o.name === p.name)) owners.push({ ...p, share: 100 });
    }
  }
  for (const grp of current(z.spolecnici)) {
    for (const s of current(grp.spolecnik)) {
      const p = person(s.osoba || s.Osoba || s);
      if (p) owners.push({ ...p, share: shareOf(s.podil) });
    }
  }
  return { ico, name: val(z.obchodniJmeno), statutory, owners, source: "ARES – obchodný register ČR (veřejný rejstřík)", at: new Date().toISOString() };
}

/** Česká spoločnosť z ARES VR; null = nie je vo VR (404) alebo nedostupné. `error` pri chybe na diagnostiku. */
export async function aresCompany(ico: string): Promise<{ company: AresCompany | null; status: number; error?: string; raw?: unknown }> {
  const id = String(ico || "").replace(/\D/g, "").padStart(8, "0");
  if (!/^\d{8}$/.test(id)) return { company: null, status: 0, error: "neplatné IČO" };
  try {
    const r = await fetchWithTimeout(`${aresBase()}/ekonomicke-subjekty-vr/${id}`, { headers: { Accept: "application/json" }, timeoutMs: 10000 });
    if (r.status === 404) return { company: null, status: 404 };
    if (!r.ok) return { company: null, status: r.status, error: `HTTP ${r.status}` };
    const j = await r.json();
    return { company: parseAresVr(id, j), status: r.status, raw: j };
  } catch (e) {
    return { company: null, status: 0, error: (e as Error).message.slice(0, 160) };
  }
}

/** Profil v tvare RPO z ARES (na AML preverenie českej právnickej osoby ako klienta). */
export function aresProfile(c: AresCompany): import("../types").CompanyProfile {
  return {
    ico: c.ico,
    name: c.name,
    address: "Česká republika",
    registrationOffice: ARES_OFFICE,
    statutory: c.statutory.map((x) => ({ name: x.name, role: x.role, entity: x.entity || undefined }) as any),
    owners: c.owners.map((x) => ({ name: x.name, role: "spoločník", share: x.share, ico: x.ico, country: x.country || (x.entity ? undefined : undefined), entity: x.entity || undefined }) as any),
  };
}

/** Je krajina Česko? (kód, názov alebo skratka z registra) */
export const isCzech = (country?: string) => Boolean(country && /^(cz|cze|203)$|česk|cesk|czech/i.test(String(country).trim()));
