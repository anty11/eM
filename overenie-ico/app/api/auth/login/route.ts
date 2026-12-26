import { clientIp, finishLogin, handler } from "@/lib/auth/guard";
import { login } from "@/lib/auth/users";

export const runtime = "nodejs";

/** Heslo; pri zapnutom 2FA vráti `{ twoFactor, ticket }` a reláciu otvorí až /api/auth/2fa. */
export const POST = handler(async (req) => {
  const { email, password } = await req.json();
  const u = await login(String(email || ""), String(password || ""), clientIp(req));
  return finishLogin(u);
});
