import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/auth/guard";
import { deliverCodes } from "@/lib/auth/invites";
import { addUsers, AuthError, deleteUser, disableTwoFactor, getUser, listUsers, ORG_ROLES, resetUser, setOrgRole, updateUser, type OrgRole } from "@/lib/auth/users";
import { getOrg } from "@/lib/orgs";
import { ORG_ID_RE } from "@/lib/orgs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Používatelia firmy (?org=) alebo všetci (bez parametra) – len správca platformy. */
export const GET = handler(async (req) => {
  await requireUser({ admin: true });
  const org = new URL(req.url).searchParams.get("org") || undefined;
  if (org && !ORG_ID_RE.test(org)) throw new AuthError("Neplatná firma.");
  return NextResponse.json(await listUsers(org));
});

/** Hromadné pridanie používateľov do firmy: { org, emails: "a@x.sk, b@y.sk\nc@z.sk" } */
export const POST = handler(async (req) => {
  const me = await requireUser({ admin: true });
  const { org, emails, role } = await req.json();
  if (typeof org !== "string" || !ORG_ID_RE.test(org)) throw new AuthError("Zvoľte firmu.");
  const results = await addUsers(String(emails || ""), org, me.email, ORG_ROLES.includes(role) ? (role as OrgRole) : "preverovatel");
  if (!results.length) throw new AuthError("Zoznam neobsahuje žiadnu e-mailovú adresu.");
  const mailed = await deliverCodes(req, results, (await getOrg(org))?.name);
  return NextResponse.json({ results: results.map((x) => (mailed[x.email] ? { ...x, code: undefined, mailed: true } : x)) });
});

/** { email, action: "reset" | "disable" | "enable" | "name" | "delete" | "role" | "2fa_off", name?, role? } */
export const PATCH = handler(async (req) => {
  const me = await requireUser({ admin: true });
  const { email, action, name, role } = await req.json();
  const target = await getUser(String(email || ""));
  if (!target) throw new AuthError("Používateľ neexistuje.", 404);
  // Správcov platformy cez rozhranie nemožno mazať ani blokovať (okrem nového kódu a mena) – vznikajú a rušia sa cez ADMIN_EMAILS.
  if (target.role === "admin" && ["disable", "delete"].includes(action)) throw new AuthError("Správcu platformy nemožno zablokovať ani zmazať cez aplikáciu.", 403);
  switch (action) {
    case "reset": {
      const code = await resetUser(email, me.email);
      const mailed = await deliverCodes(req, [{ email: target.email, code }], target.orgId ? (await getOrg(target.orgId))?.name : undefined, true);
      return NextResponse.json(mailed[target.email] ? { mailed: true } : { code });
    }
    case "role":
      return NextResponse.json(await setOrgRole(email, role, me.email));
    case "2fa_off":
      await disableTwoFactor(email, me.email);
      return NextResponse.json({ ok: true });
    case "disable":
      return NextResponse.json(await updateUser(email, { disabled: true }, me.email));
    case "enable":
      return NextResponse.json(await updateUser(email, { disabled: false }, me.email));
    case "name":
      return NextResponse.json(await updateUser(email, { name: String(name ?? "") }, me.email));
    case "delete":
      await deleteUser(email, me.email);
      return NextResponse.json({ ok: true });
    default:
      throw new AuthError("Neznáma akcia.");
  }
});
