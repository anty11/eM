import type { MetadataRoute } from "next";

/** Vyhľadávače: verejný web áno, klientska sekcia, API a overovacie stránky protokolov nie. */
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL || "https://obozretne.sk").replace(/\/$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/admin", "/account", "/api/", "/protokol", "/dotaznik/", "/vyhlasenie/", "/overit/", "/login"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
