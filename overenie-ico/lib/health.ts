import { kv } from "./auth/kv";
import { scan } from "./scan";
import { listsStatus } from "./aml/status";
import { fsExportsMeta } from "./sources/fsexports";
import { ovMeta } from "./sources/ov";
import { getOvAccess } from "./access";
import { rpvsCopyMeta } from "./sources/rpvscopy";
import { convictedAgeDays, convictedMeta, MAX_AGE_DAYS, REFRESH_DAYS } from "./sources/convicted";
import { sendMail, mailEnabled } from "./mail";
import { parseEmailList } from "./auth/users";

/**
 * Ranná kontrola zdrojov (cron 06:00 Bratislava): celé preverenie testovacieho IČO (`HEALTH_ICO`) a vek denných kópií
 * (sankcie, PEP, exporty FS, Obchodný vestník). Výsledok je v Administrácii (`health:last`, história `health:log` 30 dní) a pri
 * akomkoľvek probléme ide e-mail na `HEALTH_EMAIL` (inak `ADMIN_EMAILS`).
 */
export type HealthState = "ok" | "backup" | "manual" | "error";
export interface HealthItem { id: string; name: string; state: HealthState; note: string }
export interface HealthReport { at: string; ico: string; ms: number; items: HealthItem[]; indexes: HealthItem[]; problems: number }

const KEY_LAST = "health:last";
const KEY_LOG = "health:log";
export const healthIco = () => (process.env.HEALTH_ICO || "35757442").replace(/\D/g, "");

const ageH = (iso?: string | null) => (iso ? (Date.now() - +new Date(iso)) / 3600_000 : Infinity);
const idx = (id: string, name: string, at: string | null | undefined, maxH: number, extra = ""): HealthItem => {
  const h = ageH(at);
  if (!Number.isFinite(h)) return { id, name, state: "error", note: `kópia neexistuje${extra ? ` – ${extra}` : ""}` };
  return { id, name, state: h > maxH ? "error" : "ok", note: `obnovené pred ${Math.round(h)} h${extra ? ` – ${extra}` : ""}` };
};

export async function runHealth(): Promise<HealthReport> {
  const t0 = Date.now();
  const ico = healthIco();
  const items: HealthItem[] = [];
  try {
    const r = await scan(ico, undefined, { fresh: true });
    for (const c of r.checks) {
      if (!c.automated) continue; // zdroje, ktoré sa vždy overujú ručne (CRE a pod.), nie sú výpadok
      const state: HealthState = c.backup ? "backup" : c.status === "error" ? "error" : c.status === "manual" ? "manual" : "ok";
      const note = state === "ok" ? `${Math.round((c.durationMs || 0) / 100) / 10} s` : state === "backup" ? `register neodpovedal, použitá záloha${c.backup?.reason ? ` (${c.backup.reason.slice(0, 400)})` : ""}` : c.summary.slice(0, 200);
      items.push({ id: c.id, name: c.name, state, note });
    }
  } catch (e) {
    items.push({ id: "scan", name: "Preverenie testovacej firmy", state: "error", note: (e as Error).message.slice(0, 200) });
  }
  const [ls, fx, ov, rp, ovAcc] = await Promise.all([listsStatus().catch(() => null), fsExportsMeta().catch(() => null), ovMeta().catch(() => null), rpvsCopyMeta().catch(() => null), getOvAccess().catch(() => null)]);
  const indexes: HealthItem[] = [
    idx("sanctions", "Sankčné zoznamy (denná kópia)", ls?.sanctionsAt, 36),
    idx("pep", "PEP (denná kópia)", ls?.pepAt, 72),
    idx("fsx-vat", "Platitelia DPH – export FS", fx?.at, 36, fx?.error || ""),
    idx("fsx-risk", "Dôvody na zrušenie DPH – export FS", fx?.riskAt, 36, fx?.riskError || ""),
    idx("fsx-debt", "Daňoví dlžníci – export FS", fx?.debtAt, 36, fx?.debtError || ""),
    idx("fsx-ids", "Index spoľahlivosti – export FS", fx?.idsAt, 36, fx?.idsError || ""),
    // kópia OV vzniká len s prístupom k exportu ministerstva; bez neho nejde o výpadok, Obchodný vestník sa overuje priamo
    ovAcc || ov?.updatedAt ? idx("ov", "Obchodný vestník (kópia)", ov?.updatedAt, 72) : { id: "ov", name: "Obchodný vestník (kópia)", state: "manual", note: "nenastavené – export ministerstva nie je zapnutý (Administrácia → Prístupy k registrom); vestník sa overuje priamo" },
    idx("rpvs", "RPVS (nočná kópia)", rp?.at, 36, rp?.error || ""),
    // zoznam odsúdených firiem sa zatiaľ nahráva ručne zo súboru – po REFRESH_DAYS dňoch pripomienka na nový
    {
      id: "convicted-copy",
      name: "Odsúdené právnické osoby (kópia zo súboru)",
      state: convictedAgeDays() > REFRESH_DAYS ? "error" : "ok",
      note: `${convictedMeta().count} firiem, posledné odsúdenie ${convictedMeta().lastFinal}, súbor z ${convictedMeta().received}${convictedAgeDays() > REFRESH_DAYS ? ` – treba nahrať nový zoznam (po ${MAX_AGE_DAYS} dňoch sa kópia prestane používať)` : ""}`,
    },
  ];
  const all = [...items, ...indexes];
  const report: HealthReport = { at: new Date().toISOString(), ico, ms: Date.now() - t0, items, indexes, problems: all.filter((i) => i.state !== "ok" && !(i.id === "ov" && i.state === "manual")).length };
  await kv().set(KEY_LAST, report).catch(() => undefined);
  await kv().lpush(KEY_LOG, { at: report.at, problems: report.problems, bad: all.filter((i) => i.state !== "ok").map((i) => `${i.id}:${i.state}`) }, 30).catch(() => undefined);
  return report;
}

export async function lastHealth(): Promise<HealthReport | null> {
  return kv().get<HealthReport>(KEY_LAST).catch(() => null);
}

export async function healthLog(): Promise<{ at: string; problems: number; bad: string[] }[]> {
  return kv().lrange<{ at: string; problems: number; bad: string[] }>(KEY_LOG, 0, 29).catch(() => []);
}

const LABEL: Record<HealthState, string> = { ok: "OK", backup: "ZÁLOHA", manual: "RUČNE", error: "CHYBA" };

export function healthText(r: HealthReport): string {
  const line = (i: HealthItem) => `${LABEL[i.state].padEnd(7)} ${i.name} – ${i.note}`;
  const bad = [...r.items, ...r.indexes].filter((i) => i.state !== "ok");
  return [
    `Ranná kontrola zdrojov Obozretne – ${new Date(r.at).toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" })}`,
    `Testovacie IČO ${r.ico}, trvanie ${Math.round(r.ms / 1000)} s.`,
    "",
    bad.length ? `Problémy (${bad.length}):` : "Všetko funguje.",
    ...bad.map(line),
    "",
    "Všetky zdroje:",
    ...r.items.map(line),
    ...r.indexes.map(line),
    "",
    "ZÁLOHA = klient dostal výsledok zo zálohy; RUČNE = zdroj ostal na ručné overenie; CHYBA = zdroj alebo kópia nefunguje.",
    "Detail jedného zdroja: Administrácia → Diagnostika zdrojov.",
  ].join("\n");
}

/** E-mail len pri probléme (alebo vždy, ak HEALTH_MAIL_ALWAYS=1). */
export async function mailHealth(r: HealthReport): Promise<number> {
  if (!mailEnabled() || (!r.problems && process.env.HEALTH_MAIL_ALWAYS !== "1")) return 0;
  const to = parseEmailList(process.env.HEALTH_EMAIL || process.env.ADMIN_EMAILS || "");
  let n = 0;
  for (const addr of to) {
    const res = await sendMail({ to: addr, subject: r.problems ? `Obozretne: ${r.problems} ${r.problems === 1 ? "zdroj nefunguje" : r.problems < 5 ? "zdroje nefungujú" : "zdrojov nefunguje"} (ranná kontrola)` : "Obozretne: ranná kontrola – všetko funguje", text: healthText(r) }).catch(() => null);
    if (res?.sent) n++;
  }
  return n;
}
