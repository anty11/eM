import type { CompanyProfile } from "@/lib/types";

/**
 * Vlastnícka štruktúra v preverení partnera: spoločnosť → spoločníci s podielom (z vkladov, ak ich register uvádza).
 * Návrh konečného užívateľa výhod: fyzická osoba s podielom ≥ 25 %, inak štatutárny orgán (rovnaké pravidlo ako AML záznam,
 * lib/aml/record.ts). Je to len návrh z registra – záväzný je zápis v RPVS a vyhlásenie klienta.
 */
export default function OwnershipTree({ profile }: { profile: Partial<CompanyProfile> }) {
  const owners = profile.owners || [];
  if (!owners.length) return null;
  const persons = owners.filter((o) => !o.entity && !o.ico);
  const kuv = persons.filter((o) => (o.share ?? 0) >= 25);
  const fallback = !kuv.length ? (profile.statutory || []).filter((s) => !s.entity).map((s) => s.name) : [];
  const isKuv = (name: string) => kuv.some((k) => k.name === name);
  return (
    <div>
      <div className="own-tree" role="group" aria-label="Vlastnícka štruktúra">
        <span className="own-co">{profile.name || "Spoločnosť"}</span>
        <div className="own-kids">
          {owners.map((o) => (
            <span key={o.name + (o.ico || "")} className={`own-kid${isKuv(o.name) ? " kuv" : ""}`}>
              <b>{o.name}</b>
              {typeof o.share === "number" ? `${o.share.toLocaleString("sk-SK", { maximumFractionDigits: 2 })} %` : "podiel neuvedený"}
              {o.ico ? ` · IČO ${o.ico}` : ""}
            </span>
          ))}
        </div>
      </div>
      <div className="own-note">
        Návrh konečného užívateľa výhod: <b>{kuv.length ? kuv.map((k) => k.name).join(", ") : fallback.length ? `${fallback.join(", ")} (štatutár – žiadna osoba nemá 25 % a viac)` : "nedá sa určiť z registra"}</b>. Overte zápis v RPVS.
      </div>
    </div>
  );
}
