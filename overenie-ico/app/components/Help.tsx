"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Malé „i“ pri políčku – po kliknutí krátka vysvetlivka: čo vyplniť, kedy a či je to povinné. Pre ľudí bez právnického vzdelania.
 * V tlači sa nezobrazuje.
 */
export default function Help({ children, title }: { children: React.ReactNode; title?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <span className="help no-print" ref={ref}>
      <button
        type="button"
        className="help-i"
        aria-label={title ? `Vysvetlivka: ${title}` : "Vysvetlivka"}
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        i
      </button>
      {open && (
        <span className="help-pop" id={id} role="note">
          {children}
        </span>
      )}
    </span>
  );
}
