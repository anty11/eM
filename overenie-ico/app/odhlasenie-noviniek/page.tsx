import type { Metadata } from "next";
import { unsubscribe } from "@/lib/newsletter";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import { PageHero } from "../components/site/ui";

export const metadata: Metadata = { title: "Odhlásenie z odberu noviniek", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ e?: string; t?: string }> }) {
  const { e = "", t = "" } = await searchParams;
  const ok = e && t ? await unsubscribe(e, t).catch(() => false) : false;
  return (
    <div className="n-site">
      <SiteHeader />
      <PageHero eyebrow="Odber noviniek" title={ok ? "Odhlásenie" : "Odkaz na odhlásenie"} accent={ok ? "prebehlo." : "nie je platný."}
        lead={ok ? `E-mail ${e} sme vymazali zo zoznamu odberateľov. Ďalšie novinky vám už nepošleme.` : "Odkaz je neúplný alebo poškodený. Napíšte nám na info@obozretne.sk a odhlásime vás ručne."} />
      <SiteFooter />
    </div>
  );
}
