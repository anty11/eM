import { kv } from "./auth/kv";

/**
 * Potvrdenie pred vytlačením vzorového dokumentu (program vlastnej činnosti, smernica o preverovaní partnerov): používateľ berie na vedomie,
 * že ide o vzor a používa ho na vlastné riziko. Raz na používateľa a znenie šablóny; ukladá sa kto, kedy, znenie a verzia dokumentu firmy.
 */
export interface PrintConfirmation { email: string; name: string; at: string; template: string; text: string; programVersion?: string; programUpdatedAt?: string }

export const listAcks = async (key: string): Promise<PrintConfirmation[]> => (await kv().lrange<PrintConfirmation>(key, 0, 499).catch(() => [])) || [];
export const hasAck = async (key: string, mail: string, template: string) => (await listAcks(key)).some((c) => c.email === mail.toLowerCase() && c.template === template);
export async function addAck(key: string, me: { email: string; name?: string }, x: { template: string; text: string; version?: string; updatedAt?: string }): Promise<PrintConfirmation> {
  const c: PrintConfirmation = { email: me.email.toLowerCase(), name: (me.name || me.email).slice(0, 120), at: new Date().toISOString(), template: x.template, text: x.text, programVersion: x.version, programUpdatedAt: x.updatedAt };
  await kv().lpush(key, c, 500);
  return c;
}
