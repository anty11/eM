/**
 * Logo Obozretne.
 * - Wordmark (hlavné logo): „obozretne.“ – zlaté „o“, fialová bodka (Inter Tight 800, triedy .n-word v brand.css).
 * - Seal (symbol): dvojitý kruh so zlatou fajkou – pečať v protokoloch.
 * - Ikona webu (app/icon.svg, favicon.ico, apple-icon.png): zlatý krúžok a tmavá bodka bez podkladu – skrátený wordmark „o.“.
 * Farby sa dedia z CSS premenných, kde sú k dispozícii; na tmavom pozadí použite `onDark`.
 */
export function Wordmark({ size = 26, onDark = false, sub }: { size?: number; onDark?: boolean; sub?: string }) {
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", lineHeight: 1, width: "max-content" }}>
      <span className={`n-word${onDark ? " on-dark" : ""}`} style={{ fontSize: size }}>
        <span className="o">o</span>bozretne<span className="d">.</span>
      </span>
      {sub && (
        <span style={{ fontFamily: "var(--b-mono)", fontSize: Math.max(10, size * 0.4), letterSpacing: "0.08em", textTransform: "uppercase", color: onDark ? "var(--b-gold-light)" : "var(--b-gold-t)", marginTop: size * 0.3, whiteSpace: "nowrap" }}>
          {sub}
        </span>
      )}
    </span>
  );
}

export function Seal({ size = 28, onDark = false }: { size?: number; onDark?: boolean }) {
  const ring = onDark ? "#ffffff" : "var(--s-primary, var(--brand, #5b35c9))";
  const tick = onDark ? "#e2c07a" : "var(--s-gold, var(--gold, #b8893a))";
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-hidden focusable="false">
      <circle cx="28" cy="28" r="22" fill="none" stroke={ring} strokeWidth="3" />
      <circle cx="28" cy="28" r="15" fill="none" stroke={ring} strokeWidth="1.5" opacity="0.45" />
      <path d="M19 29 L25.5 35.5 L38 21" fill="none" stroke={tick} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
