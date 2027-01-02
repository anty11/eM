import { kv } from "./auth/kv";
import { POLICY_CONFIRM_TEXT, POLICY_TEMPLATE, REPEAT_MONTHS, type PolicySettings } from "./policy-text";
import { addAck, hasAck, listAcks } from "./template-confirm";

/** Smernica o preverovaní obchodných partnerov – údaje firmy (`policy:{org}`) a potvrdenia pred tlačou (`policy:ack:{org}`). */
const key = (org: string) => `policy:${org}`;
const ackKey = (org: string) => `policy:ack:${org}`;
const err = (m: string) => Object.assign(new Error(m), { status: 400 });
const s = (v: unknown, n: number) => (v === undefined || v === null ? undefined : String(v).replace(/\s+/g, " ").trim().slice(0, n) || undefined);
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export const getPolicy = async (orgId: string): Promise<PolicySettings> => (await kv().get<PolicySettings>(key(orgId)).catch(() => null)) || {};

export async function savePolicy(orgId: string, b: any, by: string): Promise<PolicySettings> {
  const amount = String(b?.minAmount ?? "").replace(/[\s\u00a0]/g, "").replace(",", ".");
  const n = amount === "" ? undefined : Number(amount);
  if (n !== undefined && (!Number.isFinite(n) || n < 0 || n > 1e9)) throw err("Hodnotu obchodu zadajte ako číslo v eurách (0 = každý obchod).");
  const p: PolicySettings = {
    orgName: s(b?.orgName, 160),
    ico: s(b?.ico, 12),
    address: s(b?.address, 200),
    statutory: s(b?.statutory, 400),
    form: b?.form === "sole" ? "sole" : "company",
    employees: b?.form === "sole" ? Boolean(b?.employees) : undefined,
    acting: s(b?.acting, 600),
    effectiveFrom: date(b?.effectiveFrom),
    city: s(b?.city, 80),
    signedAt: date(b?.signedAt),
    checkers: s(b?.checkers, 400),
    deciders: s(b?.deciders, 400),
    responsible: s(b?.responsible, 200),
    minAmount: n === undefined ? undefined : Math.round(n),
    repeatMonths: (REPEAT_MONTHS as readonly number[]).includes(Number(b?.repeatMonths)) ? Number(b.repeatMonths) : undefined,
    version: s(b?.version, 20),
    updatedAt: new Date().toISOString(),
    updatedBy: by.slice(0, 120),
  };
  // smernica sa odvoláva na interné nariadenia – malá firma ich často nemá, preto musí byť vždy určené, kto rozhoduje
  if (!p.deciders) throw err("Vyplňte, kto vo firme rozhoduje o obchodoch – smernica sa na túto osobu odvoláva.");
  await kv().set(key(orgId), p);
  return p;
}

export const policyConfirmed = (orgId: string, mail: string) => hasAck(ackKey(orgId), mail, POLICY_TEMPLATE);
export const policyConfirmations = (orgId: string) => listAcks(ackKey(orgId));
export async function confirmPolicy(orgId: string, b: any, me: { email: string; name?: string }) {
  if (b?.agree !== true) throw err("Pred stiahnutím potvrďte, že smernicu používate na vlastné riziko.");
  const p = await getPolicy(orgId);
  return addAck(ackKey(orgId), me, { template: POLICY_TEMPLATE, text: POLICY_CONFIRM_TEXT, version: p.version, updatedAt: p.updatedAt });
}
