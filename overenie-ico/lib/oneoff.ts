import { audit } from "./audit";
import { addUsers, getUser, listUsers } from "./auth/users";
import { addCredit, CREDIT_DAYS, CREDIT_LABEL, type Credit, type CreditKind } from "./credits";
import { appUrl, mailEnabled, sendMail } from "./mail";
import { getOrder, OrderError, setOrderStatus } from "./orders";
import { createOrg, getOrg, listOrgs, updateOrg, type Org } from "./orgs";

/**
 * Sprístupnenie jednorazového overenia po zaplatení. Volá ho správca platformy tlačidlom pri objednávke (kým nie je platobná
 * brána) a neskôr webhook platobnej brány. Pravidlá:
 * - jeden účet = jedna firma (IČO objednávateľa) a jeden e-mail; ďalší nákup s tým istým e-mailom sa pripíše do toho istého účtu,
 * - e-mail, ktorý už patrí inej firme (iné IČO) alebo správcovi platformy, sa nespojí automaticky – správca to vyrieši ručne,
 * - nový e-mail tej istej firmy (rovnaké IČO, jednorazový účet) pribudne ako ďalší používateľ,
 * - nový používateľ dostane jednorazový kód (platí 7 dní), overenie platí 30 dní.
 */
export interface FulfillResult {
  org: Org;
  credit: Credit;
  created: "org" | "user" | "none";
  code?: string;
  mailed: boolean;
}

const ONE_OFF_KIND = (k?: string): CreditKind => (k === "aml" || k === "complete" ? k : "partner");

export async function fulfillOneOff(orderId: string, by: string, req?: Request, now = new Date()): Promise<FulfillResult> {
  const o = await getOrder(orderId);
  if (!o) throw new OrderError("Objednávka sa nenašla.");
  if (o.plan !== "jednorazove") throw new OrderError("Prístup sa aktivuje len pri jednorazovom overení.");
  if (o.fulfilledAt) throw new OrderError(`Prístup už bol aktivovaný ${new Date(o.fulfilledAt).toLocaleString("sk-SK")}.`);
  if (!o.ico) throw new OrderError("Objednávka nemá IČO objednávateľa – doplňte ho a aktivujte ručne.");
  const kind = ONE_OFF_KIND(o.oneOff);

  let org: Org | null = null;
  let created: FulfillResult["created"] = "none";
  let code: string | undefined;
  const u = await getUser(o.email);
  if (u) {
    if (u.role === "admin") throw new OrderError("E-mail patrí správcovi platformy – jednorazový prístup naň nemožno pripísať.");
    org = u.orgId ? await getOrg(u.orgId) : null;
    if (!org) throw new OrderError("Používateľ s týmto e-mailom nemá firmu – vyriešte ručne.");
    if (org.ico && org.ico !== o.ico) throw new OrderError(`E-mail ${o.email} už patrí firme ${org.name} (IČO ${org.ico}). Požiadajte zákazníka o iný e-mail alebo ich prepojte ručne.`);
    if (org.disabled) throw new OrderError(`Firma ${org.name} je pozastavená – najprv ju obnovte.`);
  } else {
    // iný e-mail tej istej firmy s jednorazovým účtom → ďalší používateľ v nej
    org = (await listOrgs()).find((x) => x.oneOff && !x.disabled && x.ico === o.ico) || null;
    if (org) {
      const users = (await listUsers(org.id)).filter((x) => x.status !== "disabled").length;
      if (users >= org.seats) org = await updateOrg(org.id, { seats: users + 1 });
      created = "user";
    } else {
      org = await createOrg({ name: o.company, ico: o.ico, mode: "firma", seats: 1, orderId: o.id, oneOff: true, note: `Jednorazové overenie z objednávky ${o.id}` }, by);
      created = "org";
    }
    const r = await addUsers(o.email, org.id, by, "spravca");
    code = r.find((x) => x.result === "created")?.code;
    if (!code) throw new OrderError("Používateľa sa nepodarilo vytvoriť.");
  }

  const credit = await addCredit(org.id, kind, o.id, now);
  await setOrderStatus(o.id, "done", by, { fulfilledAt: now.toISOString(), orgId: org.id, creditId: credit.id });
  await audit({ type: "order_status", by, target: o.id, orgId: org.id, detail: `jednorazové overenie sprístupnené: ${CREDIT_LABEL[kind]}${created === "org" ? ", nový účet" : created === "user" ? ", nový používateľ" : ", pripísané do účtu"}` });

  let mailed = false;
  if (mailEnabled()) {
    const base = appUrl(req);
    const until = new Date(credit.expiresAt).toLocaleDateString("sk-SK");
    const login = code ? `${base}/login?mode=code&email=${encodeURIComponent(o.email)}` : `${base}/login?email=${encodeURIComponent(o.email)}`;
    const text =
      `Dobrý deň${o.contactName ? `, ${o.contactName}` : ""},\n\nďakujeme za úhradu objednávky ${o.id}. Vaše ${CREDIT_LABEL[kind].toLowerCase()} je pripravené v klientskej sekcii Obozretne a platí do ${until} (${CREDIT_DAYS} dní).\n\n` +
      (code
        ? `Váš jednorazový kód: ${code}\nPlatí 7 dní. Heslo si nastavíte tu:\n${login}\n\n`
        : `Prihláste sa svojím e-mailom a heslom:\n${login}\n\n`) +
      `Overenie môžete vyplniť aj postupne – rozpracované si uložíte ako koncept a dokončíte neskôr. Výsledok uvidíte hneď po spustení kontrol.\n\nKód nikomu neposielajte.\n\nS pozdravom\ntím Obozretne\nhttps://obozretne.sk`;
    const r = await sendMail({ to: o.email, subject: `${code ? "Prístup do klientskej sekcie" : "Pripísané overenie"} – ${CREDIT_LABEL[kind]} – Obozretne`, text });
    mailed = r.sent;
    if (!r.sent) await audit({ type: "mail_failed", by: "system", target: o.email, orgId: org.id, detail: `jednorazový prístup: ${r.error}` });
  }
  return { org, credit, created, code, mailed };
}
