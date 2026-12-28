import type { MetadataRoute } from "next";
import { ARTICLES } from "./components/site/articles";
import { INDUSTRIES } from "./components/site/industries";

/** Mapa verejných stránok pre vyhľadávače (adresa podľa APP_URL, inak obozretne.sk). */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.APP_URL || "https://obozretne.sk").replace(/\/$/, "");
  const pages: [string, number][] = [
    ["/", 1], ["/co-overujeme", 0.9], ["/aml", 0.9], ["/objednavka", 0.9], ["/objednat", 0.8], ["/ako-to-funguje", 0.7], ["/pre-koho", 0.7],
    ["/pravny-zaklad", 0.8], ["/som-povinna-osoba", 0.8], ["/aml-baliky", 0.6], ["/caste-otazky", 0.6], ["/o-nas", 0.6], ["/podpora", 0.4], ["/oprava-udajov", 0.3], ["/overit", 0.4],
    ["/poradna", 0.7], ...ARTICLES.map((a) => [`/poradna/${a.slug}`, 0.6] as [string, number]), ...INDUSTRIES.map((i) => [`/pre/${i.slug}`, 0.7] as [string, number]),
    ["/obchodne-podmienky", 0.2], ["/ochrana-osobnych-udajov", 0.2], ["/spracovanie-udajov", 0.2], ["/cookies", 0.2], ["/pravne-upozornenie", 0.2],
  ];
  return pages.map(([path, priority]) => ({ url: `${base}${path}`, changeFrequency: "monthly", priority }));
}
