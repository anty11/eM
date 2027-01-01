"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Malé „i“ pri políčku – po kliknutí krátka vysvetlivka: čo vyplniť, kedy a či je to povinné. Pre ľudí bez právnického vzdelania.
 * V tlači sa nezobrazuje.
 */
export default function Help({ children, title }: { children: React.ReactNode; title?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  // okno vysvetlivky sa posunie doľava, ak by na úzkej obrazovke presahovalo okraj (šípka ostáva pri „i“)
  const pop = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!open || !pop.current) return setShift(0);
    const r = pop.current.getBoundingClientRect();
    const over = r.right - (document.documentElement.clientWidth - 12);
    setShift(over > 0 ? Math.min(over, Math.max(0, r.left - 12)) : 0);
  }, [open]);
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
        <span className="help-pop" id={id} role="note" ref={pop} style={{ "--help-shift": `${shift}px` } as CSSProperties}>
          {children}
        </span>
      )}
    </span>
  );
}
