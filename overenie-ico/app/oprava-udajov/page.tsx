import type { Metadata } from "next";
import { OPERATOR, SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { PageHero } from "../components/site/ui";

export const metadata: Metadata = {
  title: "Oprava údajov a námietky – pre preverené firmy a osoby",
  description: "Ste firma alebo osoba, ktorej sa týka výstup Obozretne? Ako požiadať o prešetrenie záznamu, opravu chyby alebo výmaz – odpoveď do 30 dní.",
  alternates: { canonical: "/oprava-udajov" },
};

/** Postup pri námietke preverenej firmy alebo menovca (VOP čl. 6). Texty skontroluje advokát. */
export default function CorrectionPage() {
  const mail = OPERATOR.email;
  return (
    <div className="n-site">
      <SiteHeader />
      <PageHero eyebrow="Oprava údajov" title="Týka sa vás výstup" accent="z Obozretne?"
        lead="Obozretne nevytvára vlastné hodnotenia firiem ani osôb. Zobrazuje záznamy verejných registrov a zoznamov tak, ako boli k času preverenia, a z nich vypočíta orientačné skóre. Ak si myslíte, že je záznam chybný alebo sa týka niekoho iného, napíšte nám." />
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <article className="n-article" style={{ maxWidth: 760 }}>
            <h2>Ako postupovať</h2>
            <ol>
              <li><b>Napíšte na <a href={`mailto:${mail}?subject=Námietka k údajom`}>{mail}</a></b> s predmetom „Námietka k údajom“. Uveďte IČO alebo meno, ktorého sa to týka, a čo považujete za nesprávne (napr. „nie som dlžníkom“, „nie som politicky exponovaná osoba, ide o menovca“).</li>
              <li><b>Do 30 dní záznam prešetríme.</b> Overíme ho priamo v zdroji (register, zoznam), z ktorého pochádza, a skontrolujeme, či ho aplikácia správne priradila.</li>
              <li><b>Odpovieme vám</b> s výsledkom:
                <ul>
                  <li>ak chybu spôsobilo spracovanie v aplikácii (napr. nesprávne priradený menovec), opravíme ju a zabránime jej opakovaniu,</li>
                  <li>ak je nesprávny záznam priamo v registri, opraviť ho môže len jeho správca (napr. Finančná správa, Sociálna poisťovňa, súd) – povieme vám, na koho sa obrátiť; po oprave v registri sa zmena prejaví pri ďalšom preverení,</li>
                  <li>ak je záznam v registri správny, vysvetlíme, odkiaľ pochádza.</li>
                </ul>
              </li>
            </ol>
            <h2>Čo treba vedieť</h2>
            <ul>
              <li>Každý protokol je zapečatený k času preverenia – zachytáva stav registrov v danom okamihu. Neskoršia oprava v registri starší protokol nemení, nové preverenie už ukáže opravený stav.</li>
              <li>Pri menovcoch v sankčných zoznamoch a zozname politicky exponovaných osôb aplikácia zobrazuje <b>možnú zhodu</b>, ktorú musí používateľ posúdiť (napr. podľa dátumu narodenia). Nie je to tvrdenie, že ide o vás.</li>
              <li>Vaše práva podľa GDPR (prístup, oprava, námietka, výmaz) a spôsob ich uplatnenia sú v dokumente <a href="/ochrana-osobnych-udajov">Ochrana osobných údajov</a>.</li>
            </ul>
          </article>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
