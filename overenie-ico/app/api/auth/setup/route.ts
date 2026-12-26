import { clientIp, finishLogin, handler } from "@/lib/auth/guard";
import { setPasswordWithCode } from "@/lib/auth/users";

export const runtime = "nodejs";

/** Nastavenie hesla jednorazovým kódom (pozvánka, nový kód od správcu alebo zabudnuté heslo). 2FA sa pritom neobchádza. */
export const POST = handler(async (req) => {
  const { email, code, password } = await req.json();
  const u = await setPasswordWithCode(String(email || ""), String(code || ""), String(password || ""), clientIp(req));
  return finishLogin(u);
});
