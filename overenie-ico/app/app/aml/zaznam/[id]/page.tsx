"use client";

import { use, useEffect, useState } from "react";
import { foPurposeLabel } from "@/lib/aml/purpose";
import Header, { useMe } from "../../../../components/Header";
import { withOrg } from "../../../../components/org";
import { DOC_STATUS_LABEL } from "@/lib/aml/docs";
import DocUpload, { FileList, useFilesEnabled } from "../../../../components/DocUpload";
import { ACTING_LABEL, BUSINESS_LABEL, COUNTRY_LABEL, FUNDS_LABEL, ID_METHOD_LABEL } from "@/lib/aml/risk";
import { shortHash } from "@/lib/seal-shared";
import SealedProtocolBody from "../../../../components/SealedProtocolBody";
import SealQr, { amlVerifyUrl } from "../../../../components/SealQr";
import { DOMAIN } from "../../../../components/site/SiteShell";
import { LEVEL_LABEL } from "@/lib/scoring";

type Match = { subject: string; roles: string[]; strength: string; type: string; list: string; name: string; dob?: string[]; citizenship?: string[]; positions?: string[]; listedOn?: string };

const LEVEL_CLASS: Record<string, string> = { forbidden: "s-critical", pending: "s-manual", high: "s-critical", medium: "s-warning", low: "s-ok" };
const PEP_DECL: Record<string, string> = { no: "nie je politicky exponovanou osobou", pep: "JE politicky exponovanou osobou", family: "JE rodinným príslušníkom PEP", associate: "JE blízkou osobou PEP" };
const d = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sk-SK") : "–");
const addYears = (iso: string, y: number) => { const x = new Date(iso); x.setFullYear(x.getFullYear() + y); return x.toISOString().slice(0, 10); };
const dt = (iso?: string) => (iso ? new Date(iso).toLocaleString("sk-SK", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");

/**
 * Záznam o vykonaní starostlivosti vo vzťahu ku klientovi (AML) – na tlač / PDF. Ak má záznam pripojený zapečatený protokol
 * preverenia partnera (`partner`), je to spoločný protokol: súhrn, časť A – preverenie partnera (z archívu pečatí), časť B – AML.
 */
export default function AmlRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const me = useMe();
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState("");
  const [pdoc, setPdoc] = useState<{ seal: any; doc: any; intact: boolean } | null>(null);
  const [perr, setPerr] = useState("");
  const [endForm, setEndForm] = useState<{ open: boolean; date: string; reason: string }>({ open: false, date: new Date().toISOString().slice(0, 10), reason: "" });
  const [actErr, setActErr] = useState("");
  const [declLink, setDeclLink] = useState("");
  const filesOn = useFilesEnabled();
  async function act(body: Record<string, unknown>) {
    setActErr("");
    const x = await fetch(withOrg(`/api/aml/records/${encodeURIComponent(id)}`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await x.json().catch(() => ({}));
    if (!x.ok) return setActErr(j.error || `Chyba ${x.status}`);
    if (body.action === "declaration") {
      const url = `${window.location.origin}/vyhlasenie/${j.token}`;
      setDeclLink(url);
      navigator.clipboard?.writeText(url).catch(() => undefined);
      setR((o: any) => ({ ...o, declarations: [{ token: j.token, expiresAt: j.expiresAt, status: "open", createdAt: new Date().toISOString(), createdBy: me?.name || me?.email, differs: [] }, ...(o.declarations || [])] }));
      return;
    }
    setR((o: any) => ({ ...o, ...(body.action === "end" ? { ended: j } : { approvalSigned: j }) }));
    setEndForm((f) => ({ ...f, open: false }));
  }
  useEffect(() => {
    if (!r?.partner) return;
    fetch(withOrg(`/api/protocol/archive/doc?scanId=${encodeURIComponent(r.partner.scanId)}&seq=${r.partner.seq}`))
      .then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); setPdoc(j); })
      .catch((e) => setPerr(e.message));
  }, [r]);
  useEffect(() => {
    if (!me) return;
    fetch(withOrg(`/api/aml/records/${encodeURIComponent(id)}`))
      .then(async (x) => { const j = await x.json(); if (!x.ok) throw new Error(j.error || `Chyba ${x.status}`); setR(j); })
      .catch((e) => setErr(e.message));
  }, [me, id]);

  if (err) return (<><Header me={me} active="aml" /><main className="wrap"><div className="err">{err}</div></main></>);
  if (!r) return (<><Header me={me} active="aml" /><main className="wrap"><p className="hint">Načítavam…</p></main></>);
  const sc = r.screening;
  const res = r.resolutions || {};
  const sm: Match[] = sc.sanctions?.data?.matches || [];
  const pm: Match[] = sc.pep?.data?.matches || [];
  const extrasFor = (key: string) => ((r.extras || []) as any[]).filter((x) => x.docKey === key);
  const missingNow: string[] = (r.docs?.required || []).filter((dc: any) => (r.docs?.missing || []).includes(dc.label) && !extrasFor(dc.key).length).map((dc: any) => dc.label);
  const pt = r.partner as undefined | { scanId: string; seq: number; code: string; hash: string; sealedAt: string; scannedAt: string; verdict: string; score: number };
  const resText = (k: string, strong?: boolean) => (strong ? "ZHODA" : res[k] === "cleared" ? "posúdené: iná osoba (menovec)" : res[k] === "confirmed" ? "POTVRDENÉ: tá istá osoba" : "neposúdené");

  return (
    <>
      <Header me={me} active="aml" />
      <main className="wrap aml-doc">
        <div className="no-print aml-doc-actions">
          <a href="/app/aml" className="btn ghost">← AML preverenie</a>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {sc.input.type === "PO" && <a className="btn ghost" href={`/app/aml/zaznam/${id}/vypis`}>Výpis z registrov</a>}
            <a className="btn ghost" href={`/app/aml/zaznam/${id}/vyhlasenie`}>Vyhlásenie klienta na podpis</a>
            {!r.ended && <button className="btn ghost" onClick={() => act({ action: "declaration" })}>Online vyhlásenie klienta</button>}
            {!r.ended && <a className="btn ghost" href={`/app/aml?update=${id}`}>Aktualizovať</a>}
            {!r.ended && <button className="btn ghost" onClick={() => setEndForm((f) => ({ ...f, open: !f.open }))}>Ukončiť vzťah</button>}
            <button className="btn" onClick={() => window.print()}>{pt ? "Vytlačiť spoločný protokol / PDF" : "Vytlačiť / uložiť PDF"}</button>
          </span>
        </div>
        {endForm.open && (
          <div className="card no-print">
            <h2>Ukončenie obchodného vzťahu</h2>
            <div className="aml-grid">
              <div className="field"><label>Dátum skončenia vzťahu</label><input type="date" value={endForm.date} onChange={(e) => setEndForm({ ...endForm, date: e.target.value })} /></div>
              <div className="field"><label>Dôvod (voliteľné)</label><input value={endForm.reason} onChange={(e) => setEndForm({ ...endForm, reason: e.target.value })} placeholder="napr. ukončenie zmluvy, § 15" /></div>
            </div>
            <p className="hint">Záznam sa nezmení. Od dátumu skončenia beží 5-ročná lehota uchovávania (§ 19) a záznam sa už nebude ponúkať na aktualizáciu.</p>
            <button className="btn" onClick={() => act({ action: "end", ...endForm })}>Potvrdiť ukončenie</button>
          </div>
        )}
        {actErr && <div className="err no-print">{actErr}</div>}
        {declLink && (
          <div className="card no-print">
            <h2>Odkaz na online vyhlásenie klienta</h2>
            <p><code style={{ wordBreak: "break-all" }}>{declLink}</code></p>
            <p className="hint">Odkaz je skopírovaný do schránky. Pošlite ho klientovi (e-mailom, správou). Platí 14 dní a dá sa potvrdiť raz; výsledok uvidíte v časti „Online vyhlásenia klienta“ nižšie.</p>
          </div>
        )}
        <header className="aml-doc-head">
          <div>
            <div className="eyebrow">{pt ? "Spoločný protokol · preverenie partnera a starostlivosť podľa zákona č. 297/2008 Z. z." : "Záznam o vykonaní starostlivosti vo vzťahu ku klientovi podľa zákona č. 297/2008 Z. z."}</div>
            <h1>{sc.profile?.name || sc.input.name}</h1>
            <p>{sc.profile ? `IČO ${sc.profile.ico}${sc.profile.address ? ` · ${sc.profile.address}` : ""}` : [sc.input.dob ? `nar. ${d(sc.input.dob)}` : "", sc.input.nationality, sc.input.address].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="aml-doc-meta">
            <div>Č. záznamu <b>{r.id}</b></div>
            <div>Vyhotovené {dt(r.createdAt)}</div>
            <div>Povinná osoba: {r.orgName || "–"}</div>
            <div>Vypracoval: {r.author}</div>
            {(r.version || 1) > 1 && <div>Verzia {r.version} · aktualizácia záznamu <a href={`/app/aml/zaznam/${r.previousId}`}>{r.previousId}</a></div>}
            {r.ended && <div><b>Vzťah ukončený {d(r.ended.date)}</b>{r.ended.reason ? ` (${r.ended.reason})` : ""} · uchovávať do {d(addYears(r.ended.date, 5))}</div>}
          </div>
        </header>

        {pt && (
          <>
            <section className="card joint-sum">
              <h2>Súhrn kompletného preverenia</h2>
              <div className="joint-grid">
                <div>
                  <div className="joint-k">A · Obchodný partner</div>
                  <div className="joint-v"><b>{pt.score}</b>/100</div>
                  <div className={`pill s-${pt.verdict === "recommended" ? "ok" : pt.verdict === "caution" ? "warning" : "critical"}`}>{LEVEL_LABEL[pt.verdict as keyof typeof LEVEL_LABEL] || pt.verdict}</div>
                  <p className="hint">Preverenie {dt(pt.scannedAt)} · pečať #{pt.seq} {dt(pt.sealedAt)}</p>
                </div>
                <div>
                  <div className="joint-k">B · AML – riziko klienta</div>
                  <div className="joint-v"><span className={`pill ${LEVEL_CLASS[r.risk.level]}`}>{r.risk.label}</span></div>
                  <p style={{ margin: "6px 0 0" }}>{r.risk.decision}</p>
                  {r.risk.nextReview && <p className="hint">Ďalšie preverenie najneskôr {d(r.risk.nextReview)}</p>}
                </div>
                <div className="joint-seal">
                  <SealQr scanId={pt.scanId} code={pt.code} size={84} />
                  <div className="hint" style={{ margin: 0 }}>
                    Overenie pravosti protokolu partnera: {DOMAIN}/overit/{pt.scanId}/{pt.code}<br />
                    Odtlačok pečate {shortHash(pt.hash)} · záznam AML {shortHash(r.hash)} (zahŕňa pečať partnera)
                  </div>
                </div>
              </div>
            </section>

            <h2 className="joint-part">Časť A – Protokol o preverení obchodného partnera</h2>
            {perr && <div className="err">Protokol partnera sa nepodarilo načítať: {perr}</div>}
            {!pdoc && !perr && <p className="hint">Načítavam zapečatený protokol partnera…</p>}
            {pdoc && !pdoc.intact && <div className="err">Obsah protokolu partnera sa nezhoduje s pečaťou.</div>}
            {pdoc && <SealedProtocolBody seal={pdoc.seal} doc={pdoc.doc} printHead={false} />}
            <h2 className="joint-part joint-break">Časť B – Záznam o vykonaní starostlivosti vo vzťahu ku klientovi (AML)</h2>
          </>
        )}

        <section className={`card aml-risk lvl-${r.risk.level}`}>
          <h2>Výsledok</h2>
          <div className="aml-risk-head"><span className={`pill ${LEVEL_CLASS[r.risk.level]}`}>{r.risk.label}</span>{r.risk.nextReview && <span className="hint" style={{ margin: 0 }}>ďalšie preverenie najneskôr {d(r.risk.nextReview)}</span>}</div>
          <p><b>{r.risk.decision}</b> {r.risk.care}</p>
          {r.risk.factors.length > 0 && <ul>{r.risk.factors.map((f: any, i: number) => <li key={i} className={`f-${f.level}`}>{f.text}</li>)}</ul>}
          {r.risk.missing?.length > 0 && <p className="err">Chýbajúce údaje: {r.risk.missing.join(", ")}.</p>}
        </section>

        <section className="card">
          <h2>1. Identifikácia klienta (§ 7, § 10 ods. 1 písm. a, b)</h2>
          <table className="mini"><tbody>
            <tr><th>Typ</th><td>{sc.input.type === "PO" ? "právnická osoba / podnikateľ" : "fyzická osoba"}</td></tr>
            {sc.profile ? (
              <>
                <tr><th>Obchodné meno</th><td>{sc.profile.name}</td></tr>
                <tr><th>IČO, sídlo</th><td>{sc.profile.ico}{sc.profile.address ? `, ${sc.profile.address}` : ""}</td></tr>
                <tr><th>Právna forma, vznik</th><td>{[sc.profile.legalForm, sc.profile.established ? `vznik ${d(sc.profile.established)}` : ""].filter(Boolean).join(", ") || "–"}</td></tr>
                {r.answers.realAddress && <tr><th>Skutočné miesto výkonu činnosti</th><td>{r.answers.realAddress}</td></tr>}
                <tr><th>Členovia štatutárneho orgánu</th><td>{(sc.profile.statutory || []).map((p: any) => `${p.name} (${p.role})`).join("; ") || "–"}</td></tr>
                <tr><th>Spoločníci</th><td>{(sc.profile.owners || []).map((p: any) => p.name).join("; ") || "–"}</td></tr>
                <tr><th>Zdroj</th><td>{sc.profile.registrationOffice === "Obchodný register ČR (ARES)" ? "ARES – obchodný register ČR (MF ČR)" : "Register právnických osôb (ŠÚ SR)"}, stav k {dt(sc.at)}</td></tr>
              </>
            ) : (
              <>
                <tr><th>Meno a priezvisko</th><td>{sc.input.name}</td></tr>
                <tr><th>Rodné číslo</th><td>{r.answers.acting?.role === "client" && r.answers.acting.birthNumber ? r.answers.acting.birthNumber : r.answers.acting?.noBirthNumber ? "nepridelené" : "–"}</td></tr>
                <tr><th>Dátum narodenia</th><td>{d(sc.input.dob)}</td></tr>
                <tr><th>Štátna príslušnosť</th><td>{sc.input.nationality || "–"}</td></tr>
                <tr><th>Trvalý pobyt</th><td>{sc.input.address || "–"}</td></tr>
                <tr><th>Doklad totožnosti</th><td>{sc.input.idDocument || "–"}</td></tr>
                {r.answers.entrepreneur?.on && <tr><th>Podnikateľ</th><td>IČO {r.answers.entrepreneur.ico || "–"}, miesto podnikania {r.answers.entrepreneur.address || "–"}{r.answers.entrepreneur.realAddress ? `, skutočné miesto výkonu ${r.answers.entrepreneur.realAddress}` : ""}{r.answers.entrepreneur.register ? `; ${r.answers.entrepreneur.register}` : ""}</td></tr>}
                {sc.input.purpose && <tr><th>Dôvod overenia</th><td>{foPurposeLabel(sc.input.purpose)}</td></tr>}
              </>
            )}
            <tr><th>Overenie totožnosti (§ 8)</th><td>{r.answers.idMethod ? ID_METHOD_LABEL[r.answers.idMethod as keyof typeof ID_METHOD_LABEL] : r.answers.faceToFace ? "áno / eID / kvalifikovaný podpis" : "nie – identifikácia na diaľku"}</td></tr>
            {r.answers.acting && (
              <tr><th>Osoba konajúca za klienta</th><td>{ACTING_LABEL[r.answers.acting.role as keyof typeof ACTING_LABEL]}{r.answers.acting.name ? ` – ${r.answers.acting.name}` : ""}{r.answers.acting.dob ? `, nar. ${d(r.answers.acting.dob)}` : ""}{r.answers.acting.role !== "client" && r.answers.acting.birthNumber ? `, RČ ${r.answers.acting.birthNumber}` : r.answers.acting.role !== "client" && r.answers.acting.noBirthNumber ? ", RČ nepridelené" : ""}{r.answers.acting.idDocument ? `, doklad ${r.answers.acting.idDocument}` : ""}{r.answers.acting.idValidUntil ? ` (platný do ${d(r.answers.acting.idValidUntil)})` : ""}{r.answers.acting.authority ? `; oprávnenie: ${r.answers.acting.authority}` : ""}</td></tr>
            )}
            {r.answers.ownBehalf && <tr><th>Koná vo vlastnom mene</th><td>{r.answers.ownBehalf === "yes" ? "áno" : `NIE – koná v mene: ${r.answers.onBehalfOf || "neuvedené"}`}</td></tr>}
          </tbody></table>
        </section>

        <section className="card">
          <h2>2. Koneční užívatelia výhod (§ 6a, § 10 ods. 1 písm. b)</h2>
          <table className="mini"><tbody>
            <tr><th>Podľa RPVS</th><td>{sc.kuv?.length ? sc.kuv.join("; ") : sc.profile ? "subjekt nie je zapísaný v RPVS" : "–"}</td></tr>
            {sc.ownership && (
              <>
                <tr><th>Priami spoločníci</th><td>{sc.ownership.direct.map((p: any) => `${p.name}${typeof p.share === "number" ? ` ${p.share} %` : ""}${p.entity ? " (PO)" : ""}`).join("; ") || "–"}</td></tr>
                {sc.ownership.indirect.length > 0 && <tr><th>Nepriami spoločníci</th><td>{sc.ownership.indirect.map((x: any) => `${x.name}${typeof x.share === "number" ? ` ${x.share} %` : ""} v ${x.via}${typeof x.effective === "number" ? ` → ${x.effective} %` : ""}${x.source === "ARES" ? " (ARES, OR ČR)" : ""}`).join("; ")}</td></tr>}
                <tr><th>Návrh KUV z registra</th><td>{sc.ownership.kuvProposal.map((k: any) => `${k.name}${typeof k.share === "number" ? ` (${k.share} %)` : ""} – ${k.basis}`).join("; ") || "–"}</td></tr>
                {sc.ownership.unresolved.length > 0 && <tr><th>Na dohľadanie</th><td>{sc.ownership.unresolved.join("; ")}</td></tr>}
              </>
            )}
            <tr><th>Zistenie a overenie</th><td>{r.answers.kuvVerified ? "overené" : "NEOVERENÉ"}{r.answers.kuvNote ? ` – ${r.answers.kuvNote}` : ""}</td></tr>
          </tbody></table>
        </section>

        <section className="card">
          <h2>3. Sankčné zoznamy</h2>
          <p>{sc.sanctions.summary}</p>
          {sm.length > 0 && <ul>{sm.map((m: any, i) => <li key={i}><b>{m.subject}</b> ↔ „{m.name}“ – {m.list}{m.dob?.length ? `, nar. ${m.dob[0]}` : ""}{typeof m.score === "number" ? `, zhoda mena ${Math.round(m.score * 100)} %` : ""} — <b>{resText(`sanctions:${i}`, m.strength === "strong")}</b></li>)}</ul>}
          <p className="hint">Porovnávané mená: {sc.subjects.map((s: any) => `${s.name} (${s.roles.join(", ")})`).join("; ")}.</p>
        </section>

        <section className="card">
          <h2>4. Politicky exponované osoby (§ 6, § 12 ods. 2 písm. c)</h2>
          <p>{sc.pep.summary}</p>
          {pm.length > 0 && <ul>{pm.map((m, i) => <li key={i}><b>{m.subject}</b> ↔ „{m.name}“{m.positions?.length ? ` – ${m.positions.slice(0, 2).join("; ")}` : ""} — <b>{resText(`pep:${i}`)}</b></li>)}</ul>}
          <p>Čestné vyhlásenie klienta: <b>{PEP_DECL[r.answers.pepDeclared]}</b>.</p>
        </section>

        <section className="card">
          <h2>5. Negatívne správy v médiách</h2>
          {!sc.media ? (
            <p>Médiá sa nepodarilo prehľadať.</p>
          ) : (
            <>
              <p>
                {sc.media.articles.length ? `Nájdené správy s výrazmi trestnej činnosti: ${sc.media.articles.length}` : "Bez negatívnych správ"} (Google News, Bing News, slovensky aj anglicky, posledných 10 rokov; prehľadané: {sc.media.queried.join(", ")}).
                {Object.keys(sc.media.counts).length > 0 && ` Kategórie: ${Object.entries(sc.media.counts).map(([c, n]) => `${c} ${n}`).join(", ")}.`}
              </p>
              {sc.media.articles.length > 0 && (
                <ul>
                  {sc.media.articles.map((a: any, i: number) => (
                    <li key={i}>
                      {a.date ? `${d(a.date)} · ` : ""}{a.source ? `${a.source} · ` : ""}<a href={a.link}>{a.title}</a> ({a.about}; {a.categories.join(", ")}) — <b>{res[`media:${i}`] === "cleared" ? "netýka sa klienta" : res[`media:${i}`] === "confirmed" ? "TÝKA SA KLIENTA" : "neposúdené"}</b>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        <section className="card">
          <h2>6. Obchodný vzťah (§ 10 ods. 1 písm. c, e)</h2>
          <table className="mini"><tbody>
            <tr><th>Účel a povaha</th><td>{r.answers.purpose || "–"}</td></tr>
            <tr><th>Predmet</th><td>{BUSINESS_LABEL[r.answers.businessType as keyof typeof BUSINESS_LABEL]}</td></tr>
            <tr><th>Hodnota / objem</th><td>{typeof r.answers.value === "number" ? `${r.answers.value.toLocaleString("sk-SK")} €` : "–"}</td></tr>
            <tr><th>Hotovosť ≥ 10 000 €</th><td>{r.answers.cash ? "áno" : "nie"}</td></tr>
            <tr><th>Krajina klienta</th><td>{COUNTRY_LABEL[r.answers.country as keyof typeof COUNTRY_LABEL]}</td></tr>
            {r.answers.relation && <tr><th>Druh vzťahu</th><td>{r.answers.relation === "occasional" ? "príležitostný obchod" : "obchodný vzťah"}</td></tr>}
            <tr><th>Pôvod prostriedkov</th><td>{[r.answers.fundsType ? FUNDS_LABEL[r.answers.fundsType as keyof typeof FUNDS_LABEL].label : "", r.answers.sourceOfFunds].filter(Boolean).join(" – ") || "–"}{r.answers.fundsEvidence ? `; doklad: ${r.answers.fundsEvidence}` : ""}{r.answers.fundsVerified ? " (doklad overený a založený)" : ""}</td></tr>
            {r.answers.approval?.name && <tr><th>Súhlas štatutárneho orgánu (§ 12)</th><td>{r.answers.approval.name}{r.answers.approval.date ? `, ${d(r.answers.approval.date)}` : ""}{r.approvalSigned ? ` · potvrdené v aplikácii: ${r.approvalSigned.name}, ${dt(r.approvalSigned.at)}` : ""}</td></tr>}
            {r.answers.simplified?.on && r.answers.simplified.reason && <tr><th>Zjednodušená starostlivosť (§ 11)</th><td>{r.answers.simplified.reason}</td></tr>}
            {r.answers.refusal && <tr><th>Starostlivosť nevykonaná (§ 15)</th><td>{r.answers.refusal.reason}{r.answers.refusal.unusualAssessed ? `; posúdenie NOO: ${r.answers.refusal.unusualNote || "vykonané"}` : "; posúdenie NOO nezaznamenané"}</td></tr>}
          </tbody></table>
          {r.risk.level === "high" && !r.approvalSigned && (
            <p className="no-print" style={{ marginTop: 8 }}>
              <button className="btn ghost" onClick={() => act({ action: "approve" })}>Potvrdiť súhlas štatutárneho orgánu (prihlásený používateľ)</button>{" "}
              <span className="hint">Potvrdiť musí iná osoba ako tá, ktorá záznam vypracovala. Zapíše sa meno, e-mail, čas a odtlačok záznamu.</span>
            </p>
          )}
        </section>

        {r.docs?.required?.length > 0 && (
          <section className="card">
            <h2>7. Doklady do spisu klienta {missingNow.length ? <span className="pill s-warning">dokumentácia neúplná – chýba {missingNow.length}</span> : <span className="pill s-ok">kompletné</span>}</h2>
            <table className="mini"><tbody>
              {r.docs.required.map((dc: any) => {
                const st = r.answers.docs?.[dc.key];
                return (
                  <tr key={dc.key}>
                    <th>{dc.label}{dc.required ? "" : " (odporúčané)"}</th>
                    <td>
                      {st ? DOC_STATUS_LABEL[st.status as keyof typeof DOC_STATUS_LABEL] : "neoznačené"}{st?.note ? ` – ${st.note}` : ""}{dc.generated === "vypis" ? " · vytvorí aplikácia (Výpis z registrov)" : dc.generated === "vyhlasenie" ? " · formulár na podpis alebo online vyhlásenie klienta" : ""}
                      {" "}<FileList files={st?.files} />
                      {extrasFor(dc.key).length > 0 && <> · doplnené po uložení: <FileList files={extrasFor(dc.key)} /></>}
                      {!r.ended && <span className="no-print" style={{ marginLeft: 8 }}><DocUpload scope={r.id} docKey={dc.key} enabled={filesOn} label="Doplniť" onUploaded={(f) => setR((o: any) => ({ ...o, extras: [{ ...f, docKey: dc.key }, ...(o.extras || [])] }))} /></span>}
                    </td>
                  </tr>
                );
              })}
            </tbody></table>
          </section>
        )}

        {r.intake?.submitted && (() => {
          const ia = r.intake.submitted.answer;
          return (
            <section className="card">
              <h2>Dotazník klienta vopred</h2>
              <p style={{ fontSize: 14 }}>
                <b>Vyplnené {dt(r.intake.submitted.at)}</b> · potvrdil {ia.signerName}{ia.signerRole ? ` (${ia.signerRole})` : ""}{ia.place ? `, ${ia.place}` : ""} · odtlačok {shortHash(r.intake.submitted.hash)} · IP {r.intake.submitted.ip} · odkaz vytvoril {r.intake.createdBy} {dt(r.intake.createdAt)}
              </p>
              <table className="mini"><tbody>
                {ia.clientType === "PO" ? <tr><th>Klient</th><td>{ia.company || ""} IČO {ia.ico}</td></tr> : <tr><th>Klient</th><td>{ia.name}, nar. {d(ia.dob)}{ia.nationality ? `, ${ia.nationality}` : ""}{ia.address ? `, ${ia.address}` : ""} · doklad {ia.idDocument}{ia.idValidUntil ? ` (platný do ${d(ia.idValidUntil)})` : ""}</td></tr>}
                <tr><th>Za klienta koná</th><td>{ia.actingName}{ia.actingDob ? `, nar. ${d(ia.actingDob)}` : ""} – {ia.actingRole === "statutory" ? "štatutárny orgán" : ia.actingRole === "proxy" ? "splnomocnenec" : ia.actingRole === "legal_rep" ? "zákonný zástupca" : "sám za seba"}</td></tr>
                {ia.clientType === "PO" && <tr><th>Koneční užívatelia výhod</th><td>{ia.kuv.map((k: any) => [k.name, k.dob ? `nar. ${d(k.dob)}` : "", k.residence, k.nationality, k.share].filter(Boolean).join(", ")).join("; ")}</td></tr>}
                <tr><th>Účel a povaha vzťahu</th><td>{ia.purpose} · {ia.relation === "occasional" ? "jednorazový obchod" : "dlhodobá spolupráca"}{typeof ia.value === "number" ? ` · cca ${ia.value.toLocaleString("sk-SK")} €` : ""}</td></tr>
                <tr><th>Hotovosť 10 000 € a viac</th><td>{ia.cash === "yes" ? "áno" : "nie"}</td></tr>
                <tr><th>Pôvod prostriedkov</th><td>{ia.sourceOfFunds}</td></tr>
                <tr><th>Politicky exponovaná osoba</th><td>{PEP_DECL[ia.pepDeclared]}{ia.pepDetail ? ` – ${ia.pepDetail}` : ""}</td></tr>
                <tr><th>Konanie vo vlastnom mene</th><td>{ia.ownBehalf === "yes" ? "koná vo vlastnom mene a na vlastný účet" : `koná v mene: ${ia.onBehalfOf}`}</td></tr>
                {(ia.email || ia.phone) && <tr><th>Kontakt</th><td>{[ia.email, ia.phone].filter(Boolean).join(" · ")}</td></tr>}
                {ia.note && <tr><th>Poznámka klienta</th><td>{ia.note}</td></tr>}
              </tbody></table>
            </section>
          );
        })()}

        {(r.declarations || []).length > 0 && (
          <section className="card">
            <h2>Online vyhlásenia klienta</h2>
            {(r.declarations as any[]).map((dc) => (
              <div key={dc.token} className="decl-item">
                <p>
                  <b>{dc.status === "signed" ? `Potvrdené ${dt(dc.signed.at)}` : dc.status === "expired" ? "Neplatné – lehota uplynula" : `Čaká na klienta (platí do ${d(dc.expiresAt)})`}</b>
                  {" "}· odkaz vytvoril {dc.createdBy} {dt(dc.createdAt)}
                  {dc.status === "signed" && <> · potvrdil {dc.signed.answer.signerName}{dc.signed.answer.signerRole ? ` (${dc.signed.answer.signerRole})` : ""} · odtlačok {shortHash(dc.signed.hash)} · IP {dc.signed.ip}</>}
                </p>
                {dc.status === "signed" && (
                  <table className="mini"><tbody>
                    {sc.input.type === "PO" && <tr><th>Koneční užívatelia výhod</th><td>{dc.signed.answer.kuv.map((k: any) => [k.name, k.dob ? `nar. ${d(k.dob)}` : "", k.residence, k.nationality, k.share].filter(Boolean).join(", ")).join("; ")}</td></tr>}
                    <tr><th>Politicky exponovaná osoba</th><td>{PEP_DECL[dc.signed.answer.pepDeclared]}{dc.signed.answer.pepDetail ? ` – ${dc.signed.answer.pepDetail}` : ""}</td></tr>
                    <tr><th>Konanie vo vlastnom mene</th><td>{dc.signed.answer.ownBehalf === "yes" ? "koná vo vlastnom mene a na vlastný účet" : `koná v mene: ${dc.signed.answer.onBehalfOf}`}</td></tr>
                    <tr><th>Pôvod prostriedkov</th><td>{dc.signed.answer.sourceOfFunds}</td></tr>
                    {dc.signed.answer.purpose && <tr><th>Účel vzťahu</th><td>{dc.signed.answer.purpose}</td></tr>}
                    {dc.signed.answer.note && <tr><th>Poznámka klienta</th><td>{dc.signed.answer.note}</td></tr>}
                  </tbody></table>
                )}
                {dc.differs?.length > 0 && <div className="err">Vyhlásenie sa líši od dotazníka v časti: {dc.differs.join(", ")}. Posúďte rozdiel a záznam aktualizujte.</div>}
              </div>
            ))}
            <p className="hint">Online vyhlásenie je jednoduchý elektronický prejav vôle klienta (čas, IP adresa, odtlačok). Pri zvýšenom riziku odporúčame aj vlastnoručný podpis alebo kvalifikovaný elektronický podpis.</p>
          </section>
        )}

        <section className="card aml-foot">
          <p>
            Záznam vyhotovila aplikácia Obozretne {r.appVersion} na základe verejných zdrojov a údajov zadaných povereným zamestnancom.
            Nenahrádza právne posúdenie; za splnenie povinností podľa zákona č. 297/2008 Z. z. zodpovedá povinná osoba. Záznam
            uchovávajte 5 rokov od skončenia zmluvného vzťahu (§ 19). Od 10. 7. 2027 sa starostlivosť riadi aj nariadením (EÚ) 2024/1624.
          </p>
          <div className="aml-verify">
            {r.verifyCode && <SealQr url={amlVerifyUrl(r.id, r.verifyCode)} size={64} />}
            <p className="aml-hash">
              Záznam č. <b>{r.id}</b> · odtlačok SHA-256: <b>{shortHash(r.hash)}</b> · {r.intact ? "obsah nezmenený od vyhotovenia" : "POZOR: obsah nezodpovedá odtlačku"}
              {r.verifyCode && <><br />Overovací kód <b>{r.verifyCode}</b> · overenie: {DOMAIN}/overit/aml/{r.id}/{r.verifyCode} (stránka ukáže čas vyhotovenia, firmu a odtlačok, nie výsledky preverenia)</>}
            </p>
          </div>
          <p className="aml-sign">Podpis povereného zamestnanca: ______________________ &nbsp;&nbsp; Schválil (štatutárny orgán, pri zvýšenej starostlivosti): ______________________</p>
        </section>
      </main>
    </>
  );
}
