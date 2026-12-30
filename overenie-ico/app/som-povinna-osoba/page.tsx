import type { Metadata } from "next";
import Newsletter from "../components/site/Newsletter";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { PageHero, SecHead } from "../components/site/ui";
import ObligedTest from "./ObligedTest";

export const metadata: Metadata = {
  title: "goAML kontrola podľa IČO – som povinná osoba podľa AML zákona?",
  description:
    "goAML kontrola zadarmo – musíte sa registrovať v goAML? Test podľa IČO a § 5 zákona č. 297/2008 Z. z.: účtovník, daňový poradca, realitná kancelária, advokát, obchod s hotovosťou nad 10 000 € a ďalší. Čo z toho vyplýva a ako si splniť povinnosti.",
  alternates: { canonical: "/som-povinna-osoba" },
};

export default function ObligedPage() {
  return (
    <div className="n-site">
      <SiteHeader />
      <PageHero eyebrow="goAML kontrola · § 5 zákona č. 297/2008 Z. z." title="Som povinná" accent="osoba?"
        lead="Zakliknite, čomu sa vaša firma venuje. Za minútu uvidíte, či sa na vás pravdepodobne vzťahuje zákon o ochrane pred legalizáciou príjmov z trestnej činnosti a čo z toho vyplýva." />
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <ObligedTest />
          <div style={{ marginTop: 64 }}>
            <SecHead title="Čo treba" accent="vedieť." side="Stručne podľa zákona č. 297/2008 Z. z. a usmernenia Finančnej spravodajskej jednotky. Text je informatívny a nenahrádza právne posúdenie." />
            <div className="n-cards obl-know">
              <div>
                <h3>Rozhoduje zápis, nie to, čo naozaj robíte</h3>
                <p>
                  FSJ vydala 14. 10. 2026 usmernenie <span style={{ whiteSpace: "nowrap" }}>č. PPZ-FSJ2-2026/074347-014</span> k registrácii v goAML. Pri väčšine finančných a účtovných činností
                  v ňom píše, že registračná povinnosť vzniká „už okamihom nadobudnutia oprávnenia na výkon činnosti … bez ohľadu na to, či danú
                  činnosť fakticky vykonávajú“.
                </p>
                <p>Skutočný výkon rozhoduje len pri exekútoroch, advokátoch a notároch (pri vymedzených právnych službách), správe majetku a službách pre obchodné spoločnosti a pri organizačnom a ekonomickom poradenstve.</p>
                <a href="https://www.minv.sk/swift_data/source/policia/fsj/kpo/UgoAML.pdf" target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>Usmernenie FSJ (PDF) ↗</a>
              </div>
              <div>
                <h3>Až pri obchode od 10&nbsp;000&nbsp;€</h3>
                <ul>
                  <li>Záložne, obchod a sprostredkovanie so starožitnosťami, umením, šperkami a drahými kovmi (§ 5 ods. 1 písm. m).</li>
                  <li>Sprostredkovanie prenájmu nehnuteľností s mesačným nájomným od 10&nbsp;000&nbsp;€.</li>
                  <li>Akýkoľvek podnikateľ, ktorý prijme alebo zaplatí v hotovosti 10&nbsp;000&nbsp;€ a viac (§ 5 ods. 3).</li>
                </ul>
              </div>
              <div>
                <h3>Registrácia v goAML je len prvý krok</h3>
                <p>Povinná osoba musí podľa AML zákona najmä:</p>
                <ul>
                  <li>mať písomný program vlastnej činnosti (§ 20) a hodnotenie rizík (§ 20a),</li>
                  <li>určiť zodpovednú osobu a školiť zamestnancov,</li>
                  <li>identifikovať a overovať klientov, zisťovať konečného užívateľa výhod a politicky exponované osoby,</li>
                  <li>preverovať klientov voči sankčným zoznamom,</li>
                  <li>hlásiť neobvyklé obchodné operácie cez goAML bez zbytočného odkladu,</li>
                  <li>uchovávať údaje 5 rokov od skončenia obchodného vzťahu.</li>
                </ul>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 64 }}>
            <SecHead title="Program vlastnej" accent="činnosti." side="Registrácia v goAML nestačí. Pri kontrole FSJ žiada program ako prvý." />
            <div className="n-cards obl-know">
              <div>
                <h3>Čo musí obsahovať</h3>
                <p>
                  Každá povinná osoba musí mať písomný program vlastnej činnosti zameranej proti legalizácii príjmov z trestnej činnosti a financovaniu
                  terorizmu (§ 20 AML zákona) – v praxi sa mu hovorí AML smernica alebo AML dokumentácia. Program musí byť v slovenčine, prispôsobený
                  vašej činnosti a schválený štatutárom – pri s.r.o. konateľom. Podľa § 20 ods. 2 AML zákona obsahuje najmä:
                </p>
                <ul>
                  <li>ako robíte starostlivosť vo vzťahu ku klientovi – identifikácia, overenie, konečný užívateľ výhod, politicky exponované osoby,</li>
                  <li>ako posudzujete riziko klientov a obchodov (nadväzuje na hodnotenie rizík podľa § 20a),</li>
                  <li>prehľad neobvyklých obchodných operácií typických pre vašu činnosť a postup od ich zistenia po nahlásenie FSJ,</li>
                  <li>postup pri zdržaní neobvyklej obchodnej operácie,</li>
                  <li>spôsob uchovávania údajov a kontrolu dodržiavania programu,</li>
                  <li>určenie zodpovednej osoby a jej kontaktné údaje a pravidlá školenia zamestnancov.</li>
                </ul>
              </div>
              <div>
                <h3>Stačí stiahnuť vzor AML smernice?</h3>
                <p>
                  Všeobecný vzor programu vlastnej činnosti je dobrý štart, ale sám nestačí. Zákon vyžaduje, aby program zodpovedal vašej činnosti,
                  klientom a rizikám – realitka, účtovník a firma so zapísaným leasingom budú mať iné neobvyklé obchodné operácie aj iné riziká.
                  Smernica skopírovaná bez úprav pri kontrole neobstojí.
                </p>
                <p>Program treba aktualizovať pri každej zmene činnosti a aj kvôli novele č.&nbsp;73/2026&nbsp;Z.&nbsp;z.</p>
                <a className="n-btn" href="/aml-baliky" style={{ alignSelf: "flex-start", marginTop: "auto" }}>Program pripravený pre vašu činnosť →</a>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 48 }}><Newsletter source="test povinnej osoby" title="Upozorníme vás na zmeny v AML" /></div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
