import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/auth/guard";
import { deliverCodes } from "@/lib/auth/invites";
import { addUsers, AuthError, disableTwoFactor, getUser, listUsers, ORG_ROLES, resetUser, seatsUsed, setOrgRole, updateUser, type OrgRole } from "@/lib/auth/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tím vlastnej firmy – vidí ho každý používateľ firmy (kvôli prehľadu), meniť ho smie len správca firmy. */
export const GET = handler(async () => {
  const me = await requireUser();
  if (!me.orgId || !me.org) throw new AuthError("Účet nie je priradený k firme.", 403);
  return NextResponse.json({ users: await listUsers(me.orgId), seats: me.org.seats, used: await seatsUsed(me.orgId) });
});

/** Pridanie kolegov: { emails, role } – v rámci počtu miest balíka. */
export const POST = handler(async (req) => {
  const me = await requireUser({ can: "team" });
  if (!me.orgId) throw new AuthError("Účet nie je priradený k firme.", 403);
  const { emails, role } = await req.json();
  const r: OrgRole = ORG_ROLES.includes(role) ? role : "preverovatel";
  const results = await addUsers(String(emails || ""), me.orgId, me.email, r);
  if (!results.length) throw new AuthError("Zoznam neobsahuje žiadnu e-mailovú adresu.");
  const mailed = await deliverCodes(req, results, me.org?.name);
  return NextResponse.json({ results: results.map((x) => (mailed[x.email] ? { ...x, code: undefined, mailed: true } : x)) });
});

/** { email, action: "reset" | "disable" | "enable" | "role" | "name" | "2fa_off", role?, name? } */
export const PATCH = handler(async (req) => {
  const me = await requireUser({ can: "team" });
  const { email, action, role, name } = await req.json();
  const t = await getUser(String(email || ""));
  if (!t || t.role === "admin" || t.orgId !== me.orgId) throw new AuthError("Používateľ nie je vo vašej firme.", 404);
  const self = t.email === me.email;
  switch (action) {
    case "reset": {
      if (self) throw new AuthError("Vlastné heslo si zmeníte v časti Zmena hesla.");
      const code = await resetUser(t.email, me.email);
      const mailed = await deliverCodes(req, [{ email: t.email, code }], me.org?.name, true);
      return NextResponse.json(mailed[t.email] ? { mailed: true } : { code });
    }
    case "disable":
    case "enable":
      if (self) throw new AuthError("Nemôžete zablokovať sami seba.");
      return NextResponse.json(await updateUser(t.email, { disabled: action === "disable" }, me.email));
    case "role":
      return NextResponse.json(await setOrgRole(t.email, role, me.email));
    case "name":
      return NextResponse.json(await updateUser(t.email, { name: String(name ?? "") }, me.email));
    case "2fa_off":
      if (self) throw new AuthError("Vlastné 2FA vypnete v časti Dvojstupňové overenie.");
      await disableTwoFactor(t.email, me.email);
      return NextResponse.json({ ok: true });
    default:
      throw new AuthError("Neznáma akcia.");
  }
});
