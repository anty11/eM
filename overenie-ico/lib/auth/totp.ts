import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

/**
 * Dvojstupňové overenie aplikáciou (TOTP podľa RFC 6238: SHA-1, 6 číslic, 30 s) – Google/Microsoft Authenticator a pod.
 * Tajomstvo sa v Redise ukladá šifrované (AES-256-GCM, kľúč odvodený z SESSION_SECRET); záložné kódy len ako SHA-256.
 */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_ISSUER = "Obozretne";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = (s || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function newTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** HOTP (RFC 4226) pre daný krok. */
export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** digits).padStart(digits, "0");
}

export const totpStep = (now = Date.now()) => Math.floor(now / 30000);

/**
 * Overí kód; pripustí odchýlku ±1 krok (hodiny telefónu). Vráti použitý krok (kvôli zákazu opakovania toho istého kódu) alebo null.
 */
export function verifyTotp(secretB32: string, code: string, now = Date.now(), lastStep = -1): number | null {
  const c = (code || "").replace(/\D/g, "");
  if (c.length !== 6) return null;
  const key = base32Decode(secretB32);
  const step = totpStep(now);
  for (const d of [0, -1, 1]) {
    const s = step + d;
    if (s <= lastStep) continue;
    if (hotp(key, s) === c) return s;
  }
  return null;
}

export function otpauthUrl(secretB32: string, email: string): string {
  const label = encodeURIComponent(`${TOTP_ISSUER}:${email}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(TOTP_ISSUER)}&algorithm=SHA1&digits=6&period=30`;
}

function key(): Buffer {
  const s = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32 ? process.env.SESSION_SECRET : "dev-only-secret-dev-only-secret-dev-only";
  return createHash("sha256").update(`totp:${s}`).digest();
}

export function sealSecret(secretB32: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(secretB32, "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${enc.toString("base64url")}`;
}

export function openSecret(sealed: string): string | null {
  try {
    const [v, iv, tag, enc] = sealed.split(".");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Záložné kódy (jednorazové), napr. „7KQ2-M9XD“. */
export function newRecoveryCodes(n = 8): string[] {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: n }, () => {
    const s = Array.from(randomBytes(8), (x) => alphabet[x % alphabet.length]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
}

export const hashRecovery = (c: string) => createHash("sha256").update((c || "").toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
