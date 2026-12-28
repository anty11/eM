"use client";

import { useState, type InputHTMLAttributes } from "react";

/** Pole na heslo s tlačidlom „Zobraziť / Skryť“ (heslo sa dá skontrolovať pred odoslaním). */
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input {...props} type={show ? "text" : "password"} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      <button type="button" className="pw-toggle" aria-pressed={show} aria-label={show ? "Skryť heslo" : "Zobraziť heslo"} onClick={() => setShow(!show)}>
        {show ? "Skryť" : "Zobraziť"}
      </button>
    </div>
  );
}
