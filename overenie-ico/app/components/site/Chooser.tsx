/** Rozcestník „Čo potrebujete?“ – štyri najčastejšie dôvody návštevy a priamy krok ku každému (úvodná stránka). */
const PATHS: { k: string; title: string; text: string; cta: string; href: string; price?: string }[] = [
  { k: "01", title: "Preveriť jedného partnera", text: "Test obozretnosti pred podpisom zmluvy alebo prvou faktúrou. Dlhy, DPH, exekúcie, konkurzy, sankcie a protokol s pečaťou.", cta: "Preveriť partnera", href: "/objednat?druh=partner", price: "14,90 €" },
  { k: "02", title: "Overiť klienta podľa AML", text: "Som povinná osoba (účtovník, advokát, realitná kancelária…). Sankcie, politicky exponované osoby (PEP), koneční užívatelia výhod a záznam na 5 rokov.", cta: "Overiť klienta", href: "/objednat?druh=aml", price: "9,90 €" },
  { k: "03", title: "Preverovať pravidelne", text: "Viac partnerov mesačne, kolegovia, Strážca stálych partnerov. V cenníku odpoviete na tri otázky a poradca odporučí balík s cenou.", cta: "Vybrať balík", href: "/objednavka#poradca", price: "od 39 € / mes." },
  { k: "04", title: "Neviem, či som povinná osoba", text: "goAML kontrola: zadajte IČO vašej firmy – podľa zapísaných činností vám povieme, či sa musíte registrovať v goAML a čo musíte mať.", cta: "goAML kontrola podľa IČO", href: "/som-povinna-osoba", price: "zadarmo" },
];

export default function Chooser() {
  return (
    <div className="n-chooser">
      <h2 className="n-h2 sm">Čo <span className="n-acc">potrebujete?</span></h2>
      <div className="grid">
        {PATHS.map((p) => (
          <a key={p.k} href={p.href} className="card">
            <span className="n-eyebrow">{p.k}{p.price ? ` · ${p.price}` : ""}</span>
            <h3>{p.title}</h3>
            <p>{p.text}</p>
            <span className="go">{p.cta} →</span>
          </a>
        ))}
      </div>
    </div>
  );
}
