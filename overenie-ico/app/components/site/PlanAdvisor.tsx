"use client";

import { useMemo, useState } from "react";
import { advise } from "@/lib/advisor";
import { ADDON_RETRO_PRICE, ADDON_WATCH_PRICE } from "@/lib/plans";
import { eur } from "./pricing";

const P_STEPS = [0, 1, 2, 5, 10, 25, 50, 75, 100, 150];
const A_STEPS = [0, 1, 2, 5, 10, 20, 40];

/** „Ktorý balík potrebujem?“ – tri otázky a odporúčanie s cenou a odkazom na objednávku. */
export default function PlanAdvisor() {
  const [pi, setPi] = useState(4);
  const [ai, setAi] = useState(0);
  const [users, setUsers] = useState(1);
  const [watch, setWatch] = useState(false);
  const [retro, setRetro] = useState(false);
  const [bulk, setBulk] = useState(false);
  const partners = P_STEPS[pi];
  const aml = A_STEPS[ai];
  const a = useMemo(() => advise({ partners, aml, users, watch, retro, bulk }), [partners, aml, users, watch, retro, bulk]);
  const eur = (n: number) => `${n.toLocaleString("sk-SK", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  return (
    <div className="n-advisor">
      <div className="q">
        <label>Koľko partnerov mesačne preveríte? <b>{partners === 150 ? "viac ako 100" : partners}</b></label>
        <input type="range" min={0} max={P_STEPS.length - 1} value={pi} onChange={(e) => setPi(Number(e.target.value))} aria-label="Počet preverení partnerov mesačne" />
        <label><span>Koľko AML klientov mesačne overíte? <small>(len povinné osoby)</small></span><b>{aml === 40 ? "viac ako 20" : aml}</b></label>
        <input type="range" min={0} max={A_STEPS.length - 1} value={ai} onChange={(e) => setAi(Number(e.target.value))} aria-label="Počet AML overení mesačne" />
        <label>Koľko ľudí s tým bude pracovať?</label>
        <div className="n-segctl">{[1, 2, 3, 5, 10].map((u) => <button type="button" key={u} className={users === u ? "on" : undefined} onClick={() => setUsers(u)}>{u === 10 ? "6+" : u === 5 ? "4–5" : u}</button>)}</div>
        <label>Čo ešte potrebujete? <small>(Strážca a spätné preverenie sú v cene od Balíka Plus)</small></label>
        <label className="n-cb"><input type="checkbox" checked={watch} onChange={(e) => setWatch(e.target.checked)} /><span><b>Strážca</b> <em className="pr">+{ADDON_WATCH_PRICE} € mesačne</em><br />sledovanie stálych partnerov (zmena konateľa, nový dlh, konkurz)</span></label>
        <label className="n-cb"><input type="checkbox" checked={retro} onChange={(e) => setRetro(e.target.checked)} /><span><b>Spätné preverenie</b> <em className="pr">+{eur(ADDON_RETRO_PRICE)} mesačne</em><br />stav partnera k dátumu začiatku spolupráce (napr. pri daňovej kontrole)</span></label>
        <label className="n-cb"><input type="checkbox" checked={bulk} onChange={(e) => setBulk(e.target.checked)} /><span><b>Hromadné preverenie</b> <em className="pr">v Balíku Pro a Premium</em><br />celý zoznam partnerov z Excelu naraz</span></label>
      </div>
      <div className="r" aria-live="polite">
        <span className="n-eyebrow">Odporúčame</span>
        <h3>{a.title}</h3>
        <p className="price">{a.plan === "jednorazove" ? (a.monthly ? `${eur(a.monthly)} spolu` : "platíte len za overenie") : `${a.from ? "od " : ""}${eur(a.monthly)} mesačne`}</p>
        {a.plan !== "jednorazove" && a.oneOffCost > a.monthly && (
          <p className="save"><span>Jednorazovo by ste zaplatili <b>{eur(a.oneOffCost)}</b> mesačne.</span><span>S balíkom ušetríte {a.from ? "až " : ""}<b>{eur(Math.round((a.oneOffCost - a.monthly) * 100) / 100)}</b> mesačne.</span></p>
        )}
        <ul>{a.why.map((w) => <li key={w}>{w}</li>)}</ul>
        <a className="n-btn" href={a.href}>{a.plan === "jednorazove" ? "Objednať overenie" : "Objednať tento balík"} →</a>
        <small>Ceny bez DPH. {a.plan !== "jednorazove" && !a.from ? <>Pri platbe na rok vopred platíte len 10 mesiacov – {eur(a.monthly * 10)} namiesto {eur(a.monthly * 12)} ročne.</> : "Pri platbe na rok vopred platíte len 10 mesiacov z 12."}</small>
      </div>
    </div>
  );
}
