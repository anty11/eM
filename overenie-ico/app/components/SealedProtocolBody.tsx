"use client";

import KeyFacts from "./KeyFacts";
import SearchLogView from "./SearchLogView";
import VerdictPanel from "./VerdictPanel";
import SealQr from "./SealQr";
import { ProtoHead, ProtoNotice, ProtoSign } from "./ProtoPrint";
import { DOMAIN } from "./site/SiteShell";
import { shortHash } from "@/lib/seal-shared";
import type { Seal } from "@/lib/seal";
import { CATEGORIES, type CategoryId, type CheckResult } from "@/lib/types";

const STATUS_LABEL: Record<string, string> = {
  ok: "Bez záznamu",
  warning: "Upozornenie",
  critical: "Negatívny záznam",
  info: "Informácia",
  pending: "Overuje sa…",
  manual: "Overiť manuálne",
  error: "Zdroj nedostupný",
};
const fmt = (iso?: string | null, time = true) => (iso ? new Date(iso).toLocaleString("sk-SK", time ? { dateStyle: "long", timeStyle: "medium" } : { dateStyle: "long" }) : "–");

/**
 * Obsah zapečateného protokolu o preverení partnera vykreslený z uloženého JSON (archív `/protokol/…` aj spoločný protokol
 * partner + AML v `/app/aml/zaznam/…`). `printHead` = tlačová hlavička s názvom protokolu.
 */
export default function SealedProtocolBody({ seal, doc, printHead = true }: { seal: Seal; doc: any; printHead?: boolean }) {
  const p = doc?.profile || {};
  const v = doc?.verdict || {};
  const checks: CheckResult[] = doc?.checks || [];
  const grouped = (Object.keys(CATEGORIES) as CategoryId[]).map((c) => [c, checks.filter((x) => x.category === c)] as const).filter(([, l]) => l.length);
  return (
    <>
      {printHead && <ProtoHead name={p.name} ico={p.ico || doc.ico} address={p.address} scanId={doc.scanId || seal.scanId} scannedAt={doc.scannedAt} author={doc.author || seal.by} orgName={seal.orgName} asOf={doc.asOf} />}
      {v.level ? (
        <VerdictPanel verdict={v} checks={checks} profile={{ ...p, ico: p.ico || doc.ico }} scannedAt={doc.scannedAt} scanId={doc.scanId} asOf={doc.asOf} incomplete={doc.incomplete} />
      ) : null}

      <KeyFacts facts={doc.keyFacts || []} />

      <section className="card">
        <h2>Identifikácia subjektu</h2>
        <p className="company-name">{p.name || "Neznámy subjekt"}</p>
        <dl className="profile kv">
          <div><dt>IČO</dt><dd>{p.ico || doc.ico}</dd></div>
          <div><dt>DIČ</dt><dd>{p.dic || "–"}</dd></div>
          <div><dt>IČ DPH</dt><dd>{p.icDph || "–"}</dd></div>
          <div><dt>Právna forma</dt><dd>{p.legalForm || "–"}</dd></div>
          <div><dt>Sídlo</dt><dd>{p.address || "–"}</dd></div>
          <div><dt>Deň vzniku</dt><dd>{p.established || "–"}</dd></div>
          <div style={{ gridColumn: "1 / -1" }}>
            <dt>Štatutárny orgán</dt>
            <dd>{p.statutory?.length ? p.statutory.map((s: any) => `${s.name} (${s.role}${s.since ? `, od ${s.since}` : ""})`).join("; ") : "–"}</dd>
          </div>
        </dl>
      </section>

      {grouped.map(([cat, items]) => (
        <section className="cat" key={cat}>
          <h3>{CATEGORIES[cat]}</h3>
          {items.map((c) => (
            <article className={`check st-${c.status}`} key={c.id}>
              <div className="head">
                <div className="name">{c.name}</div>
                <div className="src">{c.source} · {c.offCount ? "neoveruje sa automaticky" : <>{c.backup ? <b className="bk-tag">{c.backup.source === "firmapi" ? "záloha FirmAPI" : "záloha"} z {new Date(c.backup.at).toLocaleString("sk-SK", { dateStyle: "short", timeStyle: "short" })}</b> : c.automated ? "automaticky" : "manuálne"} · {new Date(c.checkedAt).toLocaleTimeString("sk-SK")}</>}</div>
              </div>
              <span className={`pill s-${c.status}`}>{c.offCount ? "Overte ručne" : STATUS_LABEL[c.status] || c.status}</span>
              <div className="sum">{c.summary}{c.offCount && c.verifyUrl ? <> <a className="verify" href={c.verifyUrl} target="_blank" rel="noreferrer">Overiť v zdroji ↗</a></> : null}</div>
              <SearchLogView search={c.search} />
              {c.findings?.length > 0 && <ul>{c.findings.map((f, i) => <li key={i} className={`f-${f.severity}`}>{f.text}</li>)}</ul>}
            </article>
          ))}
        </section>
      ))}

      {doc.deal && (doc.deal.subject || doc.deal.value || doc.deal.iban) && (
        <section className="card">
          <h2>Údaje o obchode</h2>
          <dl className="profile kv">
            <div><dt>Smer</dt><dd>{doc.deal.direction === "sell" ? "predaj" : "nákup"}</dd></div>
            <div><dt>Predmet</dt><dd>{doc.deal.subject || "–"}</dd></div>
            <div><dt>Hodnota</dt><dd>{doc.deal.value || "–"}</dd></div>
            <div><dt>IBAN</dt><dd>{doc.deal.iban || "–"}</dd></div>
          </dl>
        </section>
      )}

      <section className="card">
        <h2>Poznámky</h2>
        <div style={{ whiteSpace: "pre-wrap" }}>{doc.note?.trim() || "–"}</div>
        <div className="sign no-print" style={{ marginTop: 12 }}>
          <div>Vypracoval (poverený zamestnanec): {doc.author || seal.by}</div>
        </div>
        <ProtoNotice scanId={doc.scanId || seal.scanId} />
        <ProtoSign author={doc.author || seal.by} at={doc.scannedAt} />
        <div className="seal-print seal-box" style={{ marginTop: 12 }}>
          <SealQr scanId={seal.scanId} code={seal.code} />
          <div>
          <b>Pečať protokolu #{seal.seq}:</b> odtlačok SHA-256 {shortHash(seal.hash)} zapísaný {fmt(seal.sealedAt)} · overovací kód <b>{seal.code}</b> ·
          overenie: {DOMAIN}/overit/{seal.scanId}/{seal.code} · úplný odtlačok: <span className="mono">{seal.hash}</span>
          {doc.appVersion ? ` · verzia aplikácie ${doc.appVersion}` : ""}
          </div>
        </div>
      </section>
    </>
  );
}
