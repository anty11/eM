import { existsSync } from "node:fs";
import { join } from "node:path";

/** Krátke video „Ako to funguje“ na stránke /ako-to-funguje (pod krokmi).
 *  Súbor sa vkladá do public/video/; kým tam nie je, sekcia sa nezobrazí. */
const FILE = "/video/obozretne-ako-to-funguje.mp4";

export function hasHowVideo(): boolean {
  try {
    return existsSync(join(process.cwd(), "public", FILE));
  } catch {
    return false;
  }
}

/** Prehrávač videa – vkladá sa do sekcie „Ako to funguje“ na úvodnej stránke pod tri kroky. */
export function HowVideo() {
  if (!hasHowVideo()) return null;
  return (
    <figure className="n-video-fig">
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
          aria-label="Ukážka: preverenie partnera podľa IČO, výsledok, protokol s digitálnou pečaťou a AML overenie klienta"
        />
      </div>
      <figcaption>Pätnásť sekúnd od zadania IČO po protokol s digitálnou pečaťou a AML záznam klienta. Údaje vo videu sú ukážkové.</figcaption>
    </figure>
  );
}
