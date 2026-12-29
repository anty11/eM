"use client";

import { useEffect, useState } from "react";

/** Stále tlačidlo „Objednať overenie“ na mobile – zobrazí sa až po odscrollovaní z úvodu, aby neprekrývalo vyhľadávanie a čísla. */
export default function MobileCta() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > Math.min(700, window.innerHeight * 0.9));
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <a className={`n-mcta${show ? " show" : ""}`} href="/objednat" aria-hidden={!show} tabIndex={show ? 0 : -1}>Objednať overenie</a>;
}
