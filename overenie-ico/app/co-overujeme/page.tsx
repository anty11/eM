import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { REGISTERS } from "../components/site/content";
import { CtaBand, PageHero, PartnerAmlNote, SecHead, SegBar } from "../components/site/ui";

export const metadata: Metadata = {
  title: "Preverenie partnera – čo overujeme",
  description: "Dvadsaťjeden registrov a zdrojov, ktoré Obozretne preverí pri jednom zadaní IČO: obchodný register, Finančná správa, Sociálna poisťovňa, závierky, konkurzy, RPVS, sankčné zoznamy, PEP, médiá a bankové účty.",
};

export default function WhatPage() {
  const third = Math.ceil(REGISTERS.length / 3);
  // krátky názov (pred pomlčkou) a zdroj na jednom-dvoch riadkoch, aby sa celý zoznam zmestil na jednu obrazovku
  const item = (r: (typeof REGISTERS)[number], i: number) => {
    return (
      <div className="r" key={r.name} title={r.name}>
        <span className="k">{String(i + 1).padStart(2, "0")}</span>
        <b>{r.short || r.name}</b>
        <small>{r.src}</small>
      </div>
    );
  };
  return (
    <div className="n-site">
      <SiteHeader active="what" />
      <PageHero eyebrow="Preverenie partnera" title="Dvadsaťjeden zdrojov," accent="jeden výsledok."
        lead="Preverenie partnera (test obozretnosti) pre každú firmu pred obchodom s dodávateľom alebo odberateľom. Každý nález má v protokole odkaz na oficiálny zdroj." />
      <section style={{ paddingTop: 0 }}>
        <div className="n-wrap"><PartnerAmlNote on="partner" /></div>
      </section>
      <section style={{ paddingTop: 40 }}>
        <div className="n-wrap n-list3">
          <div>{REGISTERS.slice(0, third).map((r, i) => item(r, i))}</div>
          <div>{REGISTERS.slice(third, 2 * third).map((r, i) => item(r, i + third))}</div>
          <div>{REGISTERS.slice(2 * third).map((r, i) => item(r, i + 2 * third))}</div>
        </div>
      </section>
      <section className="n-sec last">
        <div className="n-wrap">
          <SecHead title="Ako čítať" accent="výsledok." />
          <div className="n-cards">
            <div>
              <SegBar score={84} />
              <h3>Výsledok a skóre</h3>
              <p>Každý nález má bodovú váhu. <b>Bez rizikových zistení</b> od 85 bodov, <b>S výhradou</b> 60 – 84, inak <b>Rizikové zistenia</b>. Daňový dlh, konkurz, záporné imanie, chýbajúce závierky za dve obdobia alebo odsúdenie firmy za daňový trestný čin za posledných 5 rokov znamenajú Rizikové zistenia bez ohľadu na body. Hodnotenie nie je záväzné ani odporúčaním – o spolupráci rozhodujete vy. Neoverené položky nikdy nejdú v neprospech partnera.</p>
            </div>
            <div>
              <h3>Kľúčové otázky</h3>
              <p>Podala závierku a daňové priznanie? Je vedené konanie o zrušení či likvidácii? Typ a vek spoločnosti, predmet podnikania, posledná zmena vlastníka a štatutára, spoľahlivý platiteľ DPH, nedoplatky na daniach a odvodoch – odpovede sú na začiatku protokolu.</p>
            </div>
            <div>
              <h3>Indikátory rizika obchodu</h3>
              <p>Podľa Bulletinu Slovenskej komory daňových poradcov 03/2024: predmet obchodu oproti predmetu podnikania, účet partnera v zozname Finančnej správy, cena, platby v hotovosti, preprava, sprostredkovatelia, tlak na čas. Posúdi ich poverený zamestnanec a zapíšu sa do protokolu.</p>
            </div>
          </div>
          <p className="n-note"><b>České firmy:</b> ak IČO nie je v Registri právnických osôb SR, ale je v ARES, preveríme ho podľa českých registrov – identifikácia a štatutári (ARES, obchodný rejstřík), spoľahlivosť platiteľa DPH a zverejnené účty (MF ČR), insolvenčný register (ISIR), sankčné zoznamy, PEP a médiá; závierky a exekúcie s odkazom na zdroj.</p>
          <p className="n-note">Ak IČO neexistuje ani v Registri právnických osôb, ani v ARES, preverenie sa zastaví – bez identifikácie subjektu sa v ďalších kontrolách nepokračuje a nič sa nezapíše do databázy preverení.</p>
        </div>
      </section>
      <CtaBand title="Preverte prvého" accent="partnera ešte dnes." text="Jednorazové overenie bez zmluvy, alebo balík na zmluvu pre celú firmu."
        primary={{ href: "/objednavka", label: "Cenník a objednávka" }} secondary={{ href: "/ako-to-funguje", label: "Ako to funguje →" }} />
      <SiteFooter />
    </div>
  );
}
