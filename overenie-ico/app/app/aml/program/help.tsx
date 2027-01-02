import type { ReactNode } from "react";
import Help from "../../../components/Help";

/** Vysvetlivky „i“ k políčkam stránky Program, školenia a hlásenia – kľúčom je presný text popisu políčka (kontroluje program.test.ts). */
export const PROGRAM_HELP: Record<string, ReactNode> = {
  // 1. program
  "Obchodné meno povinnej osoby": <>Firma, pre ktorú program platí – teda vaša firma, nie klient. Začnite písať názov a vyberte ju zo zoznamu, ostatné údaje sa doplnia z registra.</>,
  "IČO": <>IČO vašej firmy. Po zadaní ôsmich číslic sa názov, sídlo a štatutárny orgán doplnia z registra.</>,
  "Sídlo": <>Sídlo podľa obchodného registra. Doplní sa samo, len ho skontrolujte.</>,
  "Štatutárny orgán (zodpovedá za program)": <>Kto za firmu koná – v s.r.o. konateľ, v a.s. predstavenstvo. Program <b>schvaľuje a zodpovedá zaň</b>. Doplní sa z registra.</>,
  "Odvetvie – podľa neho program doplní typické neobvyklé operácie a rizikové faktory": <>Zaškrtnite všetko, čo firma naozaj robí. Program podľa toho doplní príklady podozrivých obchodov a rizík. Ak si nie ste istí, či vaša činnosť pod zákon patrí, poraďte sa s advokátom.</>,
  "Činnosť, pri ktorej je firma povinnou osobou (§ 5)": <>Jednou vetou, pri čom vám zákon ukladá overovať klientov. Nie celý predmet podnikania, len táto časť – napríklad „vedenie účtovníctva pre klientov“.</>,
  "Určená osoba – meno": <>Posudzuje podozrivé obchody, rozhoduje o ich nahlásení a komunikuje s Finančnou spravodajskou jednotkou. <b>Môže to byť konateľ</b> (v malej firme najjednoduchšie). Ak to nie je konateľ, má to byť vedúci zamestnanec s priamym prístupom k vedeniu a k dokladom o klientoch – nie externá osoba.</>,
  "Určená osoba – e-mail (prihlásenie)": <>E-mail, ktorým sa táto osoba prihlasuje do Obozretne. Podľa neho uvidí interné hlásenia, ktoré ostatní nevidia. <b>Povinné</b>, ak ste vyplnili meno.</>,
  "Určená osoba – funkcia a kontakt": <>Pracovné zaradenie a telefón, napríklad „konateľ, 0900 000 000“. Telefón sa uvádza aj v hlásení Finančnej spravodajskej jednotke.</>,
  "Zástupca – meno": <>Zastúpi určenú osobu, keď je chorá alebo na dovolenke. Ak ste vo firme sami, nechajte prázdne.</>,
  "Zástupca – e-mail": <>Prihlasovací e-mail zástupcu. Bez neho interné hlásenia neuvidí.</>,
  "Lektor odbornej prípravy": <>Kto školí vašich ľudí – napríklad určená osoba, advokát alebo externý školiteľ. Meno sa predvyplní aj pri zápise školenia.</>,
  "Celkové riziko činnosti (hodnotenie rizík § 20a)": <>Ako ľahko by sa vaša firma dala zneužiť na pranie špinavých peňazí. Zvážte, akých máte klientov, z akých krajín, aké služby robíte a či prijímate hotovosť. Výsledok zdôvodnite nižšie.</>,
  "Ďalšia revízia hodnotenia rizík": <>Kedy hodnotenie znova prejdete. Náš program počíta s revíziou <b>najmenej raz ročne</b> a pri každej väčšej zmene činnosti.</>,
  "Verzia programu": <>Číslo, podľa ktorého spoznáte najnovší dokument. Začnite 1.0 a pri každej zmene ho zvýšte.</>,
  "Účinnosť od": <>Odkedy program platí. Zvyčajne deň schválenia alebo neskorší deň, nie skorší.</>,
  "Schválil (meno, funkcia)": <>Program schvaľuje <b>štatutárny orgán</b>, v s.r.o. konateľ – napríklad „Jana Nová, konateľ“. Ten vytlačený program aj podpíše.</>,
  "Dátum schválenia": <>Deň, keď štatutár program podpísal. Uveďte skutočný dátum, nie spätný.</>,
  "Odôvodnenie hodnotenia rizík": <>Dve až tri vety, prečo ste zvolili toto riziko. Napríklad „Klienti sú slovenské firmy, ktoré poznáme osobne, hotovosť neprijímame, zahraničných klientov nemáme.“</>,
  "Registrácia v goAML (§ 21 ods. 2) – dátum": <>Deň, keď bola firma zaregistrovaná v systéme goAML, cez ktorý sa podávajú hlásenia. Ak ešte zaregistrovaná nie je, nechajte prázdne a registráciu vybavte.</>,
  "Posledná kontrola plnenia programu": <>Kedy ste si naposledy overili, že sa program naozaj dodržiava – napríklad ste prešli niekoľko záznamov klientov. Pri novom programe nechajte prázdne.</>,
  "Vlastné príklady neobvyklých operácií (každý na nový riadok, nepovinné)": <>Čo by bolo podozrivé práve u vás. Bežné príklady doplní program podľa odvetvia, sem píšte len to, čo v nich chýba.</>,
  "Vlastné rizikové faktory (každý na nový riadok, nepovinné)": <>Okolnosti, ktoré u vás riziko zvyšujú alebo znižujú – napríklad klienti zo zahraničia alebo obchody cez sprostredkovateľa.</>,
  "Miesto a spôsob uchovávania údajov": <>Kde máte doklady a záznamy o klientoch. Ak pole necháte prázdne, v programe bude text, ktorý v ňom vidíte sivým písmom.</>,
  // 2. školenia
  "Dátum": <>Deň, keď sa školenie alebo preskúšanie naozaj konalo.</>,
  "Druh": <><b>Vstupná</b> – pred tým, než človek začne pracovať s klientmi. <b>Ročná</b> – raz za kalendárny rok. <b>Mimoriadna</b> – pri zmene zákona alebo programu. <b>Len preskúšanie</b> – ak ste ľudí iba preskúšali; ročnú prípravu nenahrádza.</>,
  "Kto ju zabezpečil": <>Zapíšte sem aj školenie alebo preskúšanie, ktoré <b>nebolo od nás</b> – robili ste ho interne alebo s iným školiteľom. Na evidenciu to nemá vplyv.</>,
  "Preskúšanie zamestnancov": <>Ako ste si overili, že ľudia učivu rozumejú. Ak ste ich nepreskúšali, nechajte „bez preskúšania“.</>,
  "Kto preskúšal": <>Meno a funkcia človeka, ktorý preskúšanie viedol – môže to byť aj lektor alebo určená osoba.</>,
  "Lektor": <>Kto školil. Ak pole necháte prázdne, zapíše sa lektor z programu vyššie.</>,
  "Miesto konania": <>Kde sa školilo – sídlo firmy, iná adresa alebo „online“. Prázdne pole znamená sídlo.</>,
  "Trvanie (min)": <>Ako dlho školenie trvalo, v minútach.</>,
  "Obsah": <>O čom školenie bolo. Predvyplnená osnova zodpovedá Prílohe 4 programu; ak ste školili niečo iné, prepíšte ju.</>,
  "Účastníci – jeden na riadok: meno; funkcia; výsledok preskúšania": <>Každý človek na nový riadok, údaje oddeľte bodkočiarkou. Funkcia a výsledok preskúšania nie sú povinné; výsledok môže byť percento alebo „vyhovel(a)“. Záznam si potom vytlačte a dajte účastníkom podpísať.</>,
  // 3. hlásenia
  "Klient (meno / obchodné meno)": <>Koho sa podozrivý obchod týka. Klientovi o hlásení <b>nič nehovorte</b>, zákon to zakazuje.</>,
  "IČO alebo dátum narodenia": <>Aby sa klient nedal zameniť s niekým iným. Pri firme IČO, pri človeku dátum narodenia.</>,
  "Obchod bol": <>Či už obchod prebehol, prebieha alebo ste ho odmietli. Nahlásiť treba <b>aj odmietnutý</b> alebo nedokončený obchod.</>,
  "Číslo záznamu AML (nepovinné)": <>Ak ste klienta overovali v Obozretne, číslo záznamu (začína sa AML-). Určená osoba si ho hneď nájde.</>,
  "Obchod (predmet, hodnota, mena, spôsob platby, dátum)": <>Čo sa kupovalo alebo riešilo, za koľko, ako sa malo platiť a kedy. Stačí vecne, bez hodnotenia.</>,
  "Čo vzbudilo podozrenie": <>Zaškrtnite, čo sedí, a vlastnými slovami opíšte, čo ste si všimli. Dôkaz nepotrebujete, stačí odôvodnené podozrenie.</>,
  "Prílohy (doklady, záznam AML, protokol preverenia)": <>Vymenujte, čo k tomu máte a kde to je. Súbory sa sem nenahrávajú.</>,
  // rozhodnutie určenej osoby
  "Rozhodnutie": <>Či ide o neobvyklú obchodnú operáciu. Ak áno, hlásenie podajte v goAML bez zbytočného odkladu – Obozretne ho za vás neodošle.</>,
  "Zdržanie operácie (od – do)": <>Ak ste obchod pozastavili, odkedy a dokedy. Inak nechajte prázdne.</>,
  "Odoslané FSJ dňa": <>Deň, keď ste hlásenie odoslali cez goAML. Pri rozhodnutí „nenahlásiť“ nechajte prázdne.</>,
  "Číslo podania": <>Číslo, ktoré hláseniu pridelil systém goAML.</>,
  "Odôvodnenie": <>Prečo ste sa tak rozhodli. <b>Dôležité je najmä pri „nenahlásiť“</b> – pri kontrole ukáže, že ste vec posúdili.</>,
  "Ďalšie kroky": <>Čo bude s klientom ďalej – napríklad ukončenie spolupráce alebo dôkladnejšie overovanie.</>,
};

/** Popis políčka s vysvetlivkou. */
export function L({ t, htmlFor }: { t: string; htmlFor?: string }) {
  return <label htmlFor={htmlFor}>{t}{PROGRAM_HELP[t] ? <Help title={t}>{PROGRAM_HELP[t]}</Help> : null}</label>;
}
