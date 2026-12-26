/** Testy 2FA (TOTP), rolí vo firme, zabudnutého hesla a e-mailov (pamäťové úložisko). Spustenie: npm test */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { can } from "../lib/auth/guard";
import { useMemoryKV } from "../lib/auth/kv";
import { signSession, signTicket, verifyTicket } from "../lib/auth/session";
import { base32Decode, base32Encode, hotp, openSecret, sealSecret, totpStep, verifyTotp } from "../lib/auth/totp";
import {
  addUsers, confirmTwoFactor, disableTwoFactor, forgotPassword, getUser, listUsers, login, loginSecondFactor, setOrgRole, setPasswordWithCode, startTwoFactor, toPublic, updateUser,
} from "../lib/auth/users";
import { forgotMail, inviteMail, mailEnabled, sendMail } from "../lib/mail";
import { createOrg } from "../lib/orgs";

const rejects = async (p: Promise<unknown>, re: RegExp) => {
  await assert.rejects(p, (e: Error) => re.test(e.message) || (console.error("Neočakávaná chyba:", e.message), false));
};

async function main() {
  // RFC 6238, príloha B (SHA-1, tajomstvo „12345678901234567890“, 8 číslic) a RFC 4226 (6 číslic)
  const rfc = Buffer.from("12345678901234567890");
  assert.equal(hotp(rfc, Math.floor(59 / 30), 8), "94287082");
  assert.equal(hotp(rfc, Math.floor(1111111109 / 30), 8), "07081804");
  assert.equal(hotp(rfc, 0), "755224");
  assert.equal(hotp(rfc, 9), "520489");
  assert.deepEqual(base32Decode(base32Encode(rfc)), rfc);
  assert.equal(base32Encode(Buffer.from("foobar")), "MZXW6YTBOI");

  // overenie kódu: aktuálny, ±1 krok, nie starší a nie ten istý dvakrát
  const sec = base32Encode(rfc);
  const now = 1_800_000_000_000;
  const step = totpStep(now);
  assert.equal(verifyTotp(sec, hotp(rfc, step), now), step);
  assert.equal(verifyTotp(sec, hotp(rfc, step - 1), now), step - 1);
  assert.equal(verifyTotp(sec, hotp(rfc, step - 2), now), null);
  assert.equal(verifyTotp(sec, hotp(rfc, step), now, step), null, "ten istý kód nejde použiť znova");
  assert.equal(verifyTotp(sec, "12345", now), null);

  // šifrovanie tajomstva
  const sealed = sealSecret(sec);
  assert.ok(!sealed.includes(sec));
  assert.equal(openSecret(sealed), sec);
  const parts = sealed.split(".");
  parts[3] = (parts[3][0] === "A" ? "B" : "A") + parts[3].slice(1);
  assert.equal(openSecret(parts.join(".")), null, "poškodené tajomstvo sa neotvorí");

  // lístok na druhý krok: platný, nedá sa zameniť za reláciu ani naopak
  const t = await signTicket("jana@k.sk", 3);
  assert.deepEqual(await verifyTicket(t), { email: "jana@k.sk", ver: 3 });
  assert.equal(await verifyTicket(await signSession({ email: "jana@k.sk", role: "user", ver: 3 })), null);
  assert.equal(await verifyTicket(t.replace(/.$/, "x")), null);

  useMemoryKV();
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
  process.env.ADMIN_EMAILS = "admin@obozretne.sk";
  process.env.ADMIN_SETUP_CODE = "PRVY-ADMIN-2026";
  const ip = "1.2.3.4";
  const admin = await setPasswordWithCode("admin@obozretne.sk", "PRVY-ADMIN-2026", "SilneHeslo2026!", ip);
  const org = await createOrg({ name: "Účtovníctvo s.r.o.", ico: "12345678", mode: "firma", seats: 4 }, admin.email);

  // Roly: prvý pridaný je správca firmy, ďalší podľa voľby
  const res = await addUsers("sefka@u.sk, jan@u.sk", org.id, admin.email);
  const code = (e: string) => res.find((r) => r.email === e)!.code!;
  assert.equal((await getUser("sefka@u.sk"))!.orgRole, "spravca");
  assert.equal((await getUser("jan@u.sk"))!.orgRole, "preverovatel");
  const r2 = await addUsers("citatel@u.sk", org.id, "sefka@u.sk", "citatel");
  assert.equal((await getUser("citatel@u.sk"))!.orgRole, "citatel", "ďalší pridaní nedostanú správcu automaticky");
  assert.equal(toPublic({ email: "x@u.sk", role: "user", pwVer: 1, createdAt: "", createdBy: "" }).orgRole, "preverovatel", "starý účet bez roly = preverovateľ");
  const sefka = await setPasswordWithCode("sefka@u.sk", code("sefka@u.sk"), "Riaditelka2026!", ip);
  const cit = await getUser("citatel@u.sk");
  assert.ok(can(sefka, "team") && can(sefka, "check"));
  assert.ok(!can((await getUser("jan@u.sk"))!, "team") && can((await getUser("jan@u.sk"))!, "check"));
  assert.ok(!can(cit!, "check") && !can(cit!, "team"), "len na čítanie nespúšťa preverenia");
  assert.ok(can(admin, "check") && can(admin, "team"));
  await rejects(setOrgRole("sefka@u.sk", "preverovatel", "sefka@u.sk"), /aspoň jedného správcu/);
  await setOrgRole("jan@u.sk", "spravca", "sefka@u.sk");
  await setOrgRole("sefka@u.sk", "preverovatel", "jan@u.sk");
  assert.equal((await getUser("sefka@u.sk"))!.orgRole, "preverovatel");
  await rejects(setOrgRole("jan@u.sk", "nikto" as any, "x"), /Neznáma rola/);
  assert.ok(r2.length === 1);

  // Zabudnuté heslo: súčasné heslo platí, kým sa kód nepoužije; kód platí 60 min a len raz
  assert.equal(await forgotPassword("neexistuje@u.sk", ip), null);
  assert.equal(await forgotPassword("citatel@u.sk", ip), null, "účet bez hesla (pozvaný) obnovu nedostane");
  const fp = (await forgotPassword("Sefka@u.sk", ip))!;
  assert.ok(fp.code);
  assert.equal((await login("sefka@u.sk", "Riaditelka2026!", ip)).email, "sefka@u.sk", "staré heslo stále platí");
  await rejects(setPasswordWithCode("sefka@u.sk", "ZLY0-ZLY0-ZLY0", "NoveHeslo2026!!", ip), /Neplatný/);
  await setPasswordWithCode("sefka@u.sk", fp.code, "NoveHeslo2026!!", ip);
  await rejects(login("sefka@u.sk", "Riaditelka2026!", ip), /Nesprávny/);
  await rejects(setPasswordWithCode("sefka@u.sk", fp.code, "InéHeslo2026!!!", ip), /Neplatný/);
  const u0 = (await getUser("sefka@u.sk"))!;
  u0.reset = { hash: "x", exp: Date.now() - 1 };
  await forgotPassword("sefka@u.sk", ip);
  await forgotPassword("sefka@u.sk", ip);
  await rejects(forgotPassword("sefka@u.sk", ip), /Príliš veľa/);

  // 2FA: zapnutie, prihlásenie v dvoch krokoch, záložný kód, vypnutie
  const { secret, url } = await startTwoFactor("jan@u.sk");
  assert.ok(url.startsWith("otpauth://totp/Obozretne%3Ajan%40u.sk?secret=") && url.includes("issuer=Obozretne"));
  assert.equal(toPublic((await getUser("jan@u.sk"))!).twoFactor, false, "kým sa nepotvrdí, nie je zapnuté");
  await rejects(confirmTwoFactor("jan@u.sk", "000000"), /nesedí/);
  const key = base32Decode(secret);
  const rec = await confirmTwoFactor("jan@u.sk", hotp(key, totpStep()));
  assert.equal(rec.length, 8);
  const jan = (await getUser("jan@u.sk"))!;
  assert.ok(jan.totp!.on && jan.totp!.rec.every((h) => /^[0-9a-f]{64}$/.test(h)), "záložné kódy len ako odtlačok");
  assert.ok(!JSON.stringify(jan).includes(secret), "tajomstvo sa neukladá čitateľne");
  const pub = toPublic(jan);
  assert.ok(pub.twoFactor && pub.recoveryLeft === 8 && !("totp" in pub) && !("reset" in pub));
  await rejects(startTwoFactor("jan@u.sk"), /už zapnuté/);

  // jan si nastaví heslo; prihlásenie heslom vráti účet s 2FA → bez relácie, nasleduje druhý krok
  await setPasswordWithCode("jan@u.sk", code("jan@u.sk"), "Kolega-Heslo-2026", ip);
  const j1 = await getUser("jan@u.sk");
  if (!j1!.passwordHash) throw new Error("heslo sa nenastavilo");
  const afterPw = await login("jan@u.sk", "Kolega-Heslo-2026", ip);
  assert.ok(afterPw.totp?.on);
  const ver = afterPw.pwVer;
  await rejects(loginSecondFactor("jan@u.sk", ver, "000000", ip), /nesedí/);
  await rejects(loginSecondFactor("jan@u.sk", ver + 1, rec[0], ip), /vypršalo/);
  // aktuálny krok mohol byť spotrebovaný pri potvrdení – použijeme nasledujúci
  const next = hotp(key, totpStep() + 1);
  assert.equal((await loginSecondFactor("jan@u.sk", ver, next, ip)).email, "jan@u.sk");
  await rejects(loginSecondFactor("jan@u.sk", ver, next, ip), /nesedí/);
  assert.equal((await loginSecondFactor("jan@u.sk", ver, rec[0].toLowerCase(), ip)).email, "jan@u.sk", "záložný kód");
  await rejects(loginSecondFactor("jan@u.sk", ver, rec[0], ip), /nesedí/);
  assert.equal(toPublic((await getUser("jan@u.sk"))!).recoveryLeft, 7);
  await rejects(disableTwoFactor("jan@u.sk", "jan@u.sk", { password: "zle", code: rec[1] }), /Heslo/);
  await disableTwoFactor("jan@u.sk", "jan@u.sk", { password: "Kolega-Heslo-2026", code: rec[1] });
  assert.equal((await getUser("jan@u.sk"))!.totp, undefined);
  // správca vypne 2FA kolegovi bez kódu (stratený telefón)
  await startTwoFactor("jan@u.sk");
  await disableTwoFactor("jan@u.sk", "sefka@u.sk");
  assert.equal((await listUsers(org.id)).find((u) => u.email === "jan@u.sk")!.twoFactor, false);
  await updateUser("citatel@u.sk", { disabled: true }, "jan@u.sk");

  // E-maily: bez nastavenia sa nič neposiela; s nastavením sa volá Resend
  assert.equal(mailEnabled(), false);
  assert.equal((await sendMail({ to: "a@b.sk", subject: "x", text: "y" })).sent, false);
  const inv = inviteMail("https://e-m.vercel.app", "jana@u.sk", "AAAA-BBBB-CCCC", "Účtovníctvo s.r.o.");
  assert.ok(inv.text.includes("AAAA-BBBB-CCCC") && inv.text.includes("https://e-m.vercel.app/login?mode=code&email=jana%40u.sk") && inv.text.includes("Účtovníctvo"));
  assert.ok(forgotMail("https://x.sk", "j@u.sk", "K").text.includes("mode=reset") && /1 hodinu/.test(forgotMail("https://x.sk", "j@u.sk", "K").text));
  let got: any = null;
  const srv = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => {
      got = { auth: req.headers.authorization, url: req.url, body: JSON.parse(b) };
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: "em_1" }));
    });
  });
  await new Promise<void>((r) => srv.listen(0, r));
  process.env.RESEND_API_KEY = "re_test";
  process.env.MAIL_FROM = "Obozretne <noreply@obozretne.sk>";
  process.env.RESEND_BASE_URL = `http://127.0.0.1:${(srv.address() as any).port}`;
  const sent = await sendMail({ to: "jana@u.sk", ...inv });
  assert.deepEqual(sent, { sent: true, id: "em_1" });
  assert.equal(got.auth, "Bearer re_test");
  assert.equal(got.url, "/emails");
  assert.deepEqual(got.body.to, ["jana@u.sk"]);
  assert.ok(got.body.html.includes("AAAA-BBBB-CCCC") && got.body.html.includes("<a href="));
  srv.close();
  delete process.env.RESEND_API_KEY;

  console.log("OK – 2FA (RFC 6238), roly vo firme, zabudnuté heslo, e-maily");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
