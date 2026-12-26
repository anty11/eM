import { existsSync } from "node:fs";
import { join } from "node:path";
import { SecHead } from "./ui";

/** Krátke video „Ako to funguje“ na spodku úvodnej stránky.
 *  Súbor sa vkladá do public/video/; kým tam nie je, sekcia sa nezobrazí. */
const FILE = "/video/obozretne-ako-to-funguje.mp4";

export function hasHowVideo(): boolean {
  try {
    return existsSync(join(process.cwd(), "public", FILE));
  } catch {
    return false;
  }
}

export function HowVideo() {
  if (!hasHowVideo()) return null;
  return (
    <section className="n-sec last">
      <div className="n-wrap">
        <SecHead
          title="Pozrite sa, ako"
          accent="to funguje."
          side="Pätnásť sekúnd od zadania IČO po protokol s digitálnou pečaťou a AML záznam klienta. Údaje vo videu sú ukážkové."
        />
        <div className="n-video">
          <video
            src={FILE}
            poster={FILE.replace(".mp4", ".jpg")}
            autoPlay
            muted
            loop
            playsInline
            controls
            preload="metadata"
            aria-label="Ukážka: preverenie partnera podľa IČO, výsledok, protokol s digitálnou pečaťou a AML preverenie klienta"
          />
        </div>
      </div>
    </section>
  );
}
