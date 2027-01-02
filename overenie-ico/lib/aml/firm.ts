import { companyKey } from "../sources/fs";
import { orsrIdentify } from "../sources/orsr";
import { runOne } from "../scan";
import { suggestCompanies, type Suggestion } from "../suggest";
import type { CheckResult, CompanyProfile } from "../types";

/**
 * Údaje povinnej osoby do programu vlastnej činnosti z Registra právnických osôb (záloha orsr.sk): obchodné meno, IČO, sídlo a štatutárny
 * orgán. Podľa IČO; ak ho firma v aplikácii nemá uložené, podľa obchodného mena – len keď sa celé meno vrátane právnej formy zhoduje
 * práve s jednou existujúcou firmou (inak sa nič nehádá a používateľ si firmu vyberie).
 */
export interface FirmData { ico: string; name: string; address?: string; statutory?: string; terminated?: string; /** právna forma a spôsob konania podľa obchodného registra (len na vyžiadanie – smernica) */ sole?: boolean; acting?: string; by: "ico" | "name" }

const digits = (v?: string) => String(v || "").replace(/\D/g, "");

/** „JUDr. Jana Nová, konateľ; Peter Starý, konateľ“ – do poľa programu (najviac 400 znakov, mená sa nekrátia). */
export function statutoryLine(list: { name: string; role?: string }[] = []): string | undefined {
  const seen = new Set<string>();
  let out = "";
  for (const s of list) {
    const name = (s.name || "").replace(/\s+/g, " ").trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const role = (s.role || "").replace(/\s+/g, " ").trim().toLowerCase();
    const next = `${out ? "; " : ""}${name}${role ? `, ${role}` : ""}`;
    if (out.length + next.length > 400) break;
    out += next;
  }
  return out || undefined;
}

/** Podnikateľ – fyzická osoba (živnostník, SZČO) podľa právnej formy z registra. */
export const isSole = (legalForm?: string) => /fyzick|živnost|samostatne hospod|slobodné povolan/i.test(legalForm || "");

type Deps = { acting?: (ico: string) => Promise<string | undefined>; suggest: (q: string) => Promise<{ items: Suggestion[] }>; rpo: (ico: string) => Promise<{ check: CheckResult; profile: CompanyProfile } | null> };
const live: Deps = { suggest: suggestCompanies, rpo: (ico) => runOne(ico, "rpo", {}), acting: async (ico) => (await orsrIdentify(ico, 6000).catch(() => null))?.acting };

export async function firmFromRegister(q: { ico?: string; name?: string; details?: boolean }, deps: Deps = live): Promise<{ firm?: FirmData; reason?: string }> {
  let ico = digits(q.ico);
  let by: FirmData["by"] = "ico";
  if (ico && (ico.length < 6 || ico.length > 8)) return { reason: "IČO má 6 až 8 číslic." };
  if (!ico) {
    const name = (q.name || "").trim();
    if (!name) return { reason: "Zadajte IČO alebo obchodné meno." };
    const { items } = await deps.suggest(name);
    const same = items.filter((x) => !x.terminated && companyKey(x.name) === companyKey(name));
    if (new Set(same.map((x) => x.ico)).size !== 1) return { reason: "Podľa názvu sa firma nedala jednoznačne určiť – zadajte IČO alebo ju vyberte zo zoznamu." };
    ico = same[0].ico;
    by = "name";
  }
  const r = await deps.rpo(ico.padStart(8, "0"));
  const p = r?.profile;
  if (!p?.name || p.notFound) return { reason: r?.check.status === "error" ? "Register teraz neodpovedá – údaje vyplňte ručne alebo to skúste neskôr." : "IČO sa v registri nenašlo." };
  const sole = q.details ? isSole(p.legalForm) : undefined;
  const acting = q.details && !sole ? await deps.acting?.(p.ico).catch(() => undefined) : undefined;
  return { firm: { ...(q.details ? { sole, acting } : {}), ico: p.ico, name: p.name, address: p.address || undefined, statutory: statutoryLine(p.statutory), terminated: p.terminated || undefined, by } };
}
