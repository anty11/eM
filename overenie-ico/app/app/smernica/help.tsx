import type { ReactNode } from "react";
import Help from "../../components/Help";

/** Vysvetlivky „i“ k políčkam smernice – kľúčom je presný text popisu (kontroluje policy.test.ts). */
export const POLICY_HELP: Record<string, ReactNode> = {
  "Obchodné meno": <>Vaša firma, ktorá smernicu prijíma. Začnite písať názov a vyberte ju zo zoznamu, ostatné sa doplní z registra.</>,
  "IČO": <>IČO vašej firmy. Po zadaní ôsmich číslic sa názov, sídlo a štatutárny orgán doplnia z registra.</>,
  "Sídlo alebo miesto podnikania": <>Podľa registra. Doplní sa samo, len ho skontrolujte.</>,
  "Kto smernicu podpisuje (meno, funkcia)": <>Osoby, ktoré konajú za firmu podľa obchodného registra. Viac ľudí oddeľte bodkočiarkou – každý dostane vlastný riadok na podpis. Ak stačí jeden konateľ, ostatných vymažte.</>,
  "Právna forma": <>Podľa nej sa v texte zmení „štatutárny orgán“ na „podnikateľ“. Z registra sa nastaví sama.</>,
  "Kto preveruje partnerov": <>Mená alebo funkcie ľudí, ktorí budú v Obozretne robiť preverenia – napríklad „asistentka, nákupca“.</>,
  "Kto rozhoduje o obchodoch": <>Komu sa výsledok preverenia postúpi a kto rozhodne, či sa obchod uzavrie – napríklad „vedúci nákupu“ alebo „konateľ“. <b>Povinné.</b></>,
  "Kto zodpovedá za dodržiavanie": <>Kto raz ročne skontroluje, či sa smernica dodržiava. V malej firme zvyčajne konateľ.</>,
  "Preverovať od hodnoty obchodu (€ bez DPH)": <>Nižšie obchody s novým partnerom sa nemusia preverovať. Ak chcete preverovať každý obchod, napíšte 0. Nastavte sumu, ktorú budete naozaj dodržiavať.</>,
  "Stálych partnerov preveriť znova": <>Ako často sa preverenie opakuje pri partneroch, s ktorými obchodujete dlhodobo.</>,
  "Účinnosť od": <>Odkedy smernica platí. Deň podpisu alebo neskorší deň, nie skorší.</>,
  "Dátum podpisu": <>Deň, keď smernicu naozaj podpíšete. Môžete ho nechať prázdny a dopísať rukou.</>,
  "Miesto podpisu": <>Mesto, kde smernicu podpíšete.</>,
  "Verzia": <>Číslo, podľa ktorého spoznáte najnovší dokument. Začnite 1.0 a pri zmene ho zvýšte.</>,
};

export function L({ t, htmlFor }: { t: string; htmlFor?: string }) {
  return <label htmlFor={htmlFor}>{t}{POLICY_HELP[t] ? <Help title={t}>{POLICY_HELP[t]}</Help> : null}</label>;
}
