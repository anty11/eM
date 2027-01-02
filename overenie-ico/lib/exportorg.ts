import { strToU8, zipSync } from "fflate";
import { listCompanies } from "./companies";
import { getSealedDoc, listArchive } from "./seal";
import { getRecord, listRecords } from "./aml/record";
import { getProgram, listConfirmations, listTrainings } from "./aml/program";
import { getPolicy, policyConfirmations } from "./policy";
import { listIntakes } from "./aml/intake";
import { listEvents, listWatched } from "./watch";
import { listAudit } from "./audit";
import { getOrg } from "./orgs";

/**
 * Export všetkých údajov firmy (VOP čl. 7 bod 3): ZIP s JSON súbormi – preverené firmy, zapečatené protokoly s pečaťou, záznamy AML,
 * program vlastnej činnosti a školenia, dotazníky klientov, Strážca, protokol činností. Prílohy (súbory) sa neprikladajú – ich zoznam
 * s odtlačkami je v zázname AML, stiahnuť sa dajú zo záznamu.
 */
export async function exportOrg(orgId: string, by: string): Promise<{ zip: Uint8Array; name: string; counts: Record<string, number> }> {
  const files: Record<string, Uint8Array> = {};
  const put = (path: string, v: unknown) => { files[path] = strToU8(typeof v === "string" ? v : JSON.stringify(v, null, 2)); };
  const org = await getOrg(orgId).catch(() => null);
  const [companies, archive, records, program, trainings, intakes, watched, events, audit] = await Promise.all([
    listCompanies(orgId).catch(() => []),
    listArchive(orgId, 5000).catch(() => []),
    listRecords(orgId, 5000).catch(() => []),
    getProgram(orgId).catch(() => null),
    listTrainings(orgId).catch(() => []),
    listIntakes(orgId, 1000).catch(() => []),
    listWatched(orgId).catch(() => []),
    listEvents(orgId, 1000).catch(() => []),
    listAudit({ orgId, limit: 10000 }).catch(() => []),
  ]);
  put("preverene-firmy.json", companies);
  put("protokoly/zoznam.json", archive);
  let docs = 0;
  for (const a of archive as any[]) {
    if (a.stored === false) continue;
    const d = await getSealedDoc(orgId, a.scanId, a.seq).catch(() => null);
    if (d) { put(`protokoly/${a.scanId}-${a.seq}.json`, d); docs++; }
  }
  put("aml-zaznamy/zoznam.json", records);
  let recs = 0;
  for (const r of records as any[]) {
    const full = await getRecord(orgId, r.id).catch(() => null);
    if (full) { put(`aml-zaznamy/${r.id}.json`, full); recs++; }
  }
  put("aml-program.json", { program, trainings, potvrdeniaPredTlacou: await listConfirmations(orgId) });
  put("smernica.json", { smernica: await getPolicy(orgId), potvrdeniaPredStiahnutim: await policyConfirmations(orgId) });
  put("dotazniky-klientov.json", intakes);
  put("strazca.json", { watched, events });
  put("protokol-cinnosti.json", audit);
  const at = new Date().toISOString();
  const counts = { firmy: companies.length, protokoly: docs, amlZaznamy: recs, dotazniky: intakes.length, strazca: watched.length, udalosti: audit.length };
  put("CITAJ-MA.txt", [
    `Export údajov z Obozretne – ${org?.name || orgId}`,
    `Vytvorené ${new Date(at).toLocaleString("sk-SK", { timeZone: "Europe/Bratislava" })}, vytvoril ${by}.`,
    "",
    "preverene-firmy.json      – firmy, ktoré ste preverili (posledné preverenie, skóre)",
    "protokoly/                – zapečatené protokoly (obsah + pečať SHA-256; overenie na obozretne.sk/overit)",
    "aml-zaznamy/              – záznamy AML (identifikácia, sankcie, PEP, odpovede, posúdenie rizika, zoznam príloh s odtlačkami)",
    "aml-program.json          – program vlastnej činnosti a evidencia školení",
    "smernica.json             – smernica o preverovaní obchodných partnerov (údaje firmy)",
    "dotazniky-klientov.json   – dotazníky, ktoré vyplnili klienti",
    "strazca.json              – sledované firmy a zaznamenané zmeny",
    "protokol-cinnosti.json    – kto a kedy čo v aplikácii urobil",
    "",
    `Počty: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}.`,
    "Prílohy (súbory) nie sú súčasťou exportu – stiahnete ich zo záznamu AML v aplikácii. Záznamy AML uchovávajte 5 rokov (§ 19 zákona č. 297/2008 Z. z.).",
  ].join("\n"));
  const zip = zipSync(files, { level: 6 });
  return { zip, name: `obozretne-export-${(org?.name || orgId).normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40)}-${at.slice(0, 10)}.zip`, counts };
}
