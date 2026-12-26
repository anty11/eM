import type { Metadata } from "next";
import type { ReactNode } from "react";
import CONTENT from "./legal-content.json";
import { LEGAL_DOCS, OPERATOR, SiteFooter, SiteHeader } from "./SiteShell";

/**
 * Právne dokumenty v päte webu. Text pochádza zo schváleného návrhu (Claude Docs „Obozretne – právne dokumenty“) uloženého
 * v `legal-content.json`; miesta v hranatých zátvorkách (napr. údaje prevádzkovateľa) sa doplnia po založení spoločnosti
 * a na webe sú zvýraznené.
 */
type Run = { t: string; b?: boolean; href?: string };
type Item = { r: Run[]; sub?: { t: "ol" | "ul"; items: Item[] } };
type Block =
  | { t: "h3" | "h4" | "p"; r: Run[] }
  | { t: "ol" | "ul"; items: Item[] }
  | { t: "table"; rows: string[][]; header: boolean };
type Doc = { title: string; subtitle: string; blocks: Block[] };
const DOCS = CONTENT as unknown as Record<string, Doc>;

export function legalMetadata(href: string): Metadata {
  const d = LEGAL_DOCS.find((x) => x.href === href);
  return { title: d?.title || "Právne dokumenty", robots: { index: false, follow: true } };
}

/** Zvýrazní miesta na doplnenie v hranatých zátvorkách. */
function marks(text: string): ReactNode {
  const parts = text.split(/(\[[^\]]{2,140}\])/g);
  return parts.map((p, i) => (/^\[.*\]$/.test(p) ? <mark key={i} className="n-todo">{p}</mark> : p));
}

function Runs({ r }: { r: Run[] }) {
  return (
    <>
      {r.map((x, i) =>
        x.href ? <a key={i} href={x.href}>{marks(x.t)}</a> : x.b ? <b key={i}>{marks(x.t)}</b> : <span key={i}>{marks(x.t)}</span>,
      )}
    </>
  );
}

function List({ l }: { l: { t: "ol" | "ul"; items: Item[] } }) {
  const items = l.items.map((it, i) => (
    <li key={i}>
      <Runs r={it.r} />
      {it.sub && <List l={it.sub} />}
    </li>
  ));
  return l.t === "ol" ? <ol>{items}</ol> : <ul>{items}</ul>;
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.t === "h3") return <h2 key={i}><Runs r={b.r} /></h2>;
        if (b.t === "h4") return <h3 key={i}><Runs r={b.r} /></h3>;
        if (b.t === "p") return <p key={i}><Runs r={b.r} /></p>;
        if (b.t === "table")
          return (
            <div key={i} className="n-legal-tbl">
              <table>
                {b.header && <thead><tr>{b.rows[0].map((c, j) => <th key={j}>{marks(c)}</th>)}</tr></thead>}
                <tbody>{(b.header ? b.rows.slice(1) : b.rows).map((row, j) => <tr key={j}>{row.map((c, k) => <td key={k}>{marks(c)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        return <List key={i} l={b as { t: "ol" | "ul"; items: Item[] }} />;
      })}
    </>
  );
}

export function LegalPage({ href }: { href: string }) {
  const d = LEGAL_DOCS.find((x) => x.href === href);
  const doc = DOCS[href];
  return (
    <div className="n-site">
      <SiteHeader />
      <section className="n-sec last" style={{ paddingTop: 44 }}>
        <div className="n-wrap">
          <article className="n-article n-legal">
            <span className="n-eyebrow">Právne dokumenty</span>
            <h1>{d?.title || doc?.title || "Právny dokument"}</h1>
            {doc ? (
              <>
                {doc.subtitle && <p className="n-lead">{marks(doc.subtitle)}</p>}
                <Blocks blocks={doc.blocks} />
              </>
            ) : (
              <div className="n-formcard" style={{ marginTop: 24 }}>
                <p style={{ margin: 0, color: "var(--b-body)" }}>Dokument sa pripravuje a bude zverejnený pred spustením služby.</p>
              </div>
            )}
            <p className="n-legal-q">Otázky k dokumentu: <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></p>
            <h2 style={{ marginTop: 36 }}>Ďalšie dokumenty</h2>
            <ul>
              {LEGAL_DOCS.filter((x) => x.href !== href).map((x) => <li key={x.href}><a href={x.href}>{x.title}</a></li>)}
            </ul>
          </article>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
