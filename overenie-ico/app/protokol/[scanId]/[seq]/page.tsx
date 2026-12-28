"use client";

import { use, useEffect, useState } from "react";
import Header, { useMe } from "../../../components/Header";
import SealedProtocolBody from "../../../components/SealedProtocolBody";
import { withOrg } from "../../../components/org";
import type { Seal } from "@/lib/seal";

/**
 * Zapečatený protokol z archívu – vykreslený z uloženého obsahu (presne ten JSON, z ktorého sa počítal odtlačok).
 * Server odtlačok prepočíta; „Obsah zhodný s pečaťou“ = od zapečatenia sa nič nezmenilo. Tlač = nové PDF s tou istou pečaťou.
 */
export default function SealedProtocol({ params }: { params: Promise<{ scanId: string; seq: string }> }) {
  const { scanId, seq } = use(params);
  const me = useMe();
  const [data, setData] = useState<{ seal: Seal; doc: any; intact: boolean } | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch(withOrg(`/api/protocol/archive/doc?scanId=${encodeURIComponent(scanId)}&seq=${encodeURIComponent(seq)}`))
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
        setData(j);
      })
      .catch((e) => setErr((e as Error).message));
  }, [scanId, seq]);

  const doc = data?.doc;
  const seal = data?.seal;

  return (
    <>
      <Header me={me} active="account" />
      <main className="wrap">
        {err && <div className="card"><div className="err">{err}</div><p><a href="/app/prehlad#partneri">← Archív protokolov</a></p></div>}
        {!data && !err && <div className="card">Načítavam zapečatený protokol…</div>}
        {data && seal && (
          <>
            <div className="card no-print">
              <h2>Zapečatený protokol z archívu</h2>
              <p style={{ margin: 0 }}>
                {data.intact ? <b className="f-ok">✓ Obsah zhodný s pečaťou</b> : <b className="f-critical">✗ Obsah sa nezhoduje s odtlačkom</b>} – odtlačok SHA-256 sa
                prepočítal z uloženého obsahu. Tlač vytvorí PDF s tou istou pečaťou a overovacím kódom.
              </p>
              <div className="toolbar">
                <a className="btn" href={withOrg(`/api/protocol/pdf?scanId=${encodeURIComponent(seal.scanId)}&seq=${seq}`)}>Stiahnuť PDF znova</a>
                <button className="btn ghost" onClick={() => window.print()}>Tlačiť</button>
                <a className="btn ghost" href={`/overit/${seal.scanId}/${seal.code}`} target="_blank" rel="noreferrer">Verejné overenie ↗</a>
                <a className="btn ghost" href="/app/prehlad#partneri">← Archív</a>
              </div>
            </div>

            <SealedProtocolBody seal={seal} doc={doc} />
          </>
        )}
      </main>
    </>
  );
}
