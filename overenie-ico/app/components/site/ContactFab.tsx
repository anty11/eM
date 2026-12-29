/**
 * Plávajúce tlačidlá vpravo dole na verejných stránkach: WhatsApp spoločnosti a e-mail (otvorí nový e-mail v poštovom programe).
 * WhatsApp sa zobrazí, len keď je nastavené číslo `NEXT_PUBLIC_WHATSAPP_NUMBER` (medzinárodný tvar, napr. 421900123456).
 */
const WA = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "").replace(/\D/g, "");
const MAIL = "info@obozretne.sk";

export default function ContactFab() {
  const wa = WA ? `https://wa.me/${WA}?text=${encodeURIComponent("Dobrý deň, mám otázku k Obozretne: ")}` : "";
  const mail = `mailto:${MAIL}?subject=${encodeURIComponent("Otázka k Obozretne")}`;
  return (
    <div className="n-fab" aria-label="Kontakt">
      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className="wa" aria-label="Napísať na WhatsApp" title="Napísať na WhatsApp">
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2c0 1.3.9 2.5 1 2.7.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>
        </a>
      )}
      <a href={mail} className="mail" aria-label={`Napísať e-mail na ${MAIL}`} title={`Napísať e-mail – ${MAIL}`}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M3 6.5h18v11H3z M3.5 7l8.5 6.5L20.5 7"/></svg>
      </a>
    </div>
  );
}
