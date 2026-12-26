import type { Metadata } from "next";
import { headers } from "next/headers";
import { DOMAIN, PRODUCT, SiteFooter, SiteHeader } from "../../../../components/site/SiteShell";
import { verifyRateLimited, shortHash } from "@/lib/seal";
import { verifyAmlPublic } from "@/lib/aml/record";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Overenie záznamu AML", robots: { index: false, follow: false } };

const fmt = (iso: string) => new Date(iso).toLocaleString("sk-SK", { dateStyle: "long", timeStyle: "medium", timeZone: "Europe/Bratislava" });
const day = (iso: string) => new Date(iso).toLocaleDateString("sk-SK");

/**
 * Verejné overenie záznamu o vykonaní starostlivosti (AML): číslo záznamu + overovací kód z tlačeného záznamu.
 * Ukáže len to, že záznam existuje, kedy a ktorou firmou bol vyhotovený, verziu a odtlačok – žiadne výsledky preverenia,
 * úroveň rizika ani osobné údaje (zverejnenie by mohlo upozorniť klienta, § 18 zákona č. 297/2008 Z. z.).
 */
export default async function AmlVerifyPage({ params }: { params: Promise<{ id: string; code: string }> }) {
  const { id: rawId, code: rawCode } = await params;
  const id = decodeURIComponent(rawId).toUpperCase();
  const code = decodeURIComponent(rawCode);
  const ip = ((await headers()).get("x-forwarded-for") || "").split(",")[0].trim() || "neznáma";
  const limited = await verifyRateLimited(ip);
  const v = limited ? null : await verifyAmlPublic(id, code);
  return (
    <div className="n-site">
      <SiteHeader />
      <section className="n-sec last" style={{ paddingTop: 64 }}>
        <div className="n-wrap">
          <div className="n-article">
            <span className="n-eyebrow">Overenie záznamu AML</span>
            <h1>Záznam č. {id}</h1>
            {!v ? (
              <div className="n-formcard" style={{ marginTop: 24 }}>
                <div className="n-err">
                  {limited ? "Príliš veľa pokusov z tejto adresy. Skúste to o hodinu." : "Záznam s týmto číslom a overovacím kódom sa nenašiel. Skontrolujte číslo záznamu a kód v pätičke tlačeného záznamu."}
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "18px 22px", background: v.intact ? "var(--b-ok-soft)" : "#fdecea", border: `1px solid ${v.intact ? "var(--b-ok)" : "#b3261e"}`, margin: "8px 0 20px" }}>
                  <span aria-hidden style={{ width: 40, height: 40, flex: "none", background: v.intact ? "var(--b-ok)" : "#b3261e", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 800 }}>{v.intact ? "✓" : "!"}</span>
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <b style={{ fontSize: 20, color: v.intact ? "#0f4a2c" : "#7a1a14" }}>{v.intact ? "Záznam je v systéme a jeho obsah je nezmenený" : "Obsah záznamu nezodpovedá odtlačku"}</b>
                    <span style={{ fontSize: 15, color: v.intact ? "var(--b-ok)" : "#b3261e" }}>Porovnajte odtlačok nižšie s odtlačkom v tlačenom zázname.</span>
                  </span>
                </div>
                <p className="n-lead" style={{ marginTop: 14 }}>
                  Záznam o vykonaní starostlivosti vo vzťahu ku klientovi {v.client ? <>(<b>{v.client}</b>)</> : "(fyzická osoba – údaje sa neuvádzajú)"} vyhotovila v aplikácii {PRODUCT}{" "}
                  {v.orgName ? <>spoločnosť <b>{v.orgName}</b></> : "povinná osoba"} <b>{fmt(v.createdAt)}</b>.
                  {v.version && v.version > 1 ? <> Ide o <b>{v.version}. verziu</b> (aktualizáciu) záznamu{v.previousId ? <> – predchádzajúca verzia {v.previousId}</> : null}.</> : null}
                  {v.approvedAt ? <> Súhlas štatutárneho orgánu bol v aplikácii potvrdený {fmt(v.approvedAt)}.</> : null}
                  {v.ended ? <> Obchodný vzťah bol ukončený {day(v.ended)}; od tohto dňa plynie 5-ročná lehota uchovávania.</> : null}
                </p>
                <div className="n-tablewrap" style={{ marginTop: 24 }}>
                  <table className="n-table" style={{ minWidth: 0 }}>
                    <tbody>
                      <tr><td className="feat">Vyhotovené</td><td className="feat">{fmt(v.createdAt)}</td></tr>
                      <tr><td className="feat">Odtlačok SHA-256</td><td className="feat"><code style={{ fontSize: 12, wordBreak: "break-all" }}>{v.hash}</code><small>v zázname: {shortHash(v.hash)}</small></td></tr>
                      {v.partner && <tr><td className="feat">Spoločný protokol</td><td className="feat">obsahuje zapečatený protokol o preverení partnera č. {v.partner.scanId} (pečať #{v.partner.seq})</td></tr>}
                    </tbody>
                  </table>
                </div>
                <p style={{ fontSize: 13, color: "var(--b-muted)", marginTop: 20 }}>
                  Odtlačok je SHA-256 z úplného obsahu záznamu (identifikácia, preverenie v zoznamoch, dotazník, posúdenie zhôd, hodnotenie rizika, doklady,
                  meno vypracovateľa) a je zapísaný v okamihu uloženia. Výsledky preverenia a hodnotenie rizika sa na tejto stránke zámerne neuvádzajú.
                  Čas je serverový čas prevádzkovateľa. Adresa na overenie: {DOMAIN}/overit/aml/{v.id}/{v.code}
                </p>
              </>
            )}
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
