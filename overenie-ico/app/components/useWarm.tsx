"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { withOrg } from "./org";

export type WarmState = "idle" | "warming" | "ready" | "failed";
/** Po tejto dobe nečinnosti môže Vercel funkciu uspať – pri ďalšom kliknutí ju zobudíme znova. */
const STALE_MS = 4 * 60_000;

/**
 * Zobudenie servera pred preverením: po otvorení stránky zavolá `url` (napr. `/api/check?warm=1`), ktoré načíta indexy do pamäte.
 * `ready()` pred spustením preverenia počká na zobudenie (najviac `maxMs`) – preverenie tak nezačne na „studenom“ serveri.
 */
export function useWarm(url: string, enabled: boolean) {
  const [state, setState] = useState<WarmState>("idle");
  const pending = useRef<Promise<void> | null>(null);
  const at = useRef(0);
  const warm = useCallback(() => {
    if (pending.current && Date.now() - at.current < STALE_MS) return pending.current;
    at.current = Date.now();
    setState("warming");
    pending.current = fetch(withOrg(url), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(() => setState("ready"))
      .catch(() => {
        setState("failed");
        pending.current = null; // ďalší pokus pri ďalšom kliknutí
      });
    return pending.current;
  }, [url]);
  useEffect(() => {
    if (enabled) void warm();
  }, [enabled, warm]);
  const ready = useCallback(
    async (maxMs = 12_000) => {
      await Promise.race([warm(), new Promise((r) => setTimeout(r, maxMs))]);
    },
    [warm],
  );
  return { state, warm, ready };
}

/** Štítok stavu pri vyhľadávaní: „Pripravujem zdroje…“ → „Zdroje pripravené“. */
export function WarmBadge({ state }: { state: WarmState }) {
  if (state === "idle") return null;
  const label = state === "warming" ? "Pripravujem zdroje…" : state === "ready" ? "Zdroje pripravené" : "Zdroje sa pripravia pri preverení";
  return (
    <span className={`warm-badge w-${state}`} role="status" aria-live="polite">
      <i aria-hidden="true" />
      {label}
    </span>
  );
}
