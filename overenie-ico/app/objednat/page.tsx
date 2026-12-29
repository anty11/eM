import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "../components/site/SiteShell";
import OrderForm from "../components/site/OrderForm";

export const metadata: Metadata = {
  title: "Objednávka",
  description: "Nezáväzná objednávka Balíka Štart, Balíka Pro alebo Balíka Premium, AML, školenia, balíka na mieru alebo jednorazového overenia.",
  alternates: { canonical: "/objednat" },
};

export default function OrderPage() {
  return (
    <div className="n-site">
      <SiteHeader active="objednat" />
      <section style={{ paddingTop: 28 }}>
        <div className="n-wrap">
          <p className="n-note" style={{ margin: 0 }}>
            Ceny a porovnanie balíkov nájdete v <a href="/objednavka">cenníku</a>. Neviete si vybrať? Zvoľte „Na mieru“ a ozveme sa.
          </p>
        </div>
      </section>
      <OrderForm />
      <SiteFooter />
    </div>
  );
}
