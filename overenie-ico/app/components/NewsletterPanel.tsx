"use client";

import { useEffect, useState } from "react";

/** Administrácia: počet odberateľov noviniek, posledné prihlásenia, export CSV pre marketingový nástroj. */
export default function NewsletterPanel() {
  const [d, setD] = useState<{ count: number; latest: { email: string; at: string; source: string }[] } | null>(null);
  useEffect(() => { fetch("/api/admin/newsletter").then((r) => r.json()).then(setD).catch(() => undefined); }, []);
  if (!d) return null;
  return (
    <section className="card">
      <h2>Odber noviniek ({d.count})</h2>
      <p className="muted">Prihlásenia z päty webu, testu povinnej osoby a poradne. Rozosielanie robte v marketingovom nástroji (Ecomail, Brevo) – nahrajte doň export.</p>
      <div className="actions"><a className="btn" href="/api/admin/newsletter?format=csv">Stiahnuť CSV</a></div>
      {d.latest.length > 0 && (
        <table className="tbl"><tbody>{d.latest.map((s) => <tr key={s.email}><td>{s.email}</td><td className="muted">{new Date(s.at).toLocaleString("sk-SK")}</td><td className="muted">{s.source}</td></tr>)}</tbody></table>
      )}
    </section>
  );
}
