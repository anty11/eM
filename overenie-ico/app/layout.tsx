import type { Metadata } from "next";
import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/500.css";
import "@fontsource/inter-tight/600.css";
import "@fontsource/inter-tight/700.css";
import "@fontsource/inter-tight/800.css";
import "@fontsource/playfair-display/500.css";
import "@fontsource/playfair-display/500-italic.css";
import "@fontsource/playfair-display/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./globals.css";
import "./brand.css";
import SiteAnalytics from "./components/SiteAnalytics";

export const metadata: Metadata = {
  title: { default: "Obozretne – overenie dodávateľa a odberateľa podľa IČO", template: "%s · Obozretne" },
  description:
    "Overte si dodávateľa a odberateľa vo verejných registroch SR tak, ako to vyžaduje judikatúra Súdneho dvora EÚ: obchodný register, dane a DPH, poisťovne, konkurzy, závierky, médiá. Protokol s časovou pečiatkou.",
  // Google Search Console – overenie vlastníctva domény meta značkou (kód z GSC → premenná prostredia)
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sk">
      <body>
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
