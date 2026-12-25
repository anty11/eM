"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { DOMAIN } from "./site/SiteShell";

/** Adresa overenia pravosti protokolu – číslo protokolu aj overovací kód (bez kódu overovacia stránka nič nezobrazí). */
export const verifyUrl = (scanId: string, code: string) => `https://${DOMAIN}/overit/${encodeURIComponent(scanId)}/${encodeURIComponent(code)}`;

/** QR kód s adresou overenia protokolu – v tlačenom PDF pri pečati; kontrolór ho naskenuje telefónom. */
export default function SealQr({ scanId, code, size = 72 }: { scanId: string; code: string; size?: number }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    QRCode.toString(verifyUrl(scanId, code), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#1d1a2bff", light: "#ffffffff" } })
      .then((s) => live && setSvg(s))
      .catch(() => live && setSvg(""));
    return () => { live = false; };
  }, [scanId, code]);
  if (!svg) return null;
  return <span className="seal-qr" role="img" aria-label={`QR kód: ${verifyUrl(scanId, code)}`} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}
