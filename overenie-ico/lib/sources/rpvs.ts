import { runCheck } from "../check";
import { getJson } from "../http";
import { sq } from "../searchlog";
import type { SearchLog } from "../types";
import type { CheckResult, Ctx } from "../types";

/**
 * Register partnerov verejného sektora (MS SR) – OData API v2 (https://rpvs.gov.sk/opendatav2/swagger).
 * 1. PartneriVerejnehoSektora?$filter=Ico eq '{IČO}'&$expand=Partner  → Partner.Id
 * 2. Partneri({id})?$expand=KonecniUzivateliaVyhod,PartneriVerejnehoSektora → koneční užívatelia výhod
 * Prázdny výsledok = subjekt nie je zapísaný (zápis je povinný len pri plneniach od štátu).
 */
const BASE = "https://rpvs.gov.sk/opendatav2";

const active = (x: any) => !x?.PlatnostDo || new Date(x.PlatnostDo) > new Date();

export async function checkRpvs(ctx: Ctx): Promise<CheckResult> {
  return runCheck(
    {
      id: "rpvs",
      category: "public",
      name: "Register partnerov verejného sektora",
      source: "Ministerstvo spravodlivosti SR – RPVS",
      sourceUrl: "https://rpvs.gov.sk/rpvs",
    },
    async () => {
      const verifyUrl = "https://rpvs.gov.sk/rpvs";
      const q = `${BASE}/PartneriVerejnehoSektora?$filter=${encodeURIComponent(`Ico eq '${ctx.ico}'`)}&$expand=Partner`;
      let raw: any;
      try {
        raw = await getJson<any>(q, { timeoutMs: 15000 });
      } catch (e) {
        // API RPVS neodpovedá → nočná kópia registra (zápis a vložka, s dátumom); KUV pozná naša záloha posledného výsledku
        const { rpvsFromCopy } = await import("./rpvscopy");
        const c = await rpvsFromCopy(ctx.ico).catch(() => null);
        if (!c) throw e;
        const d = c.asOf.split("-").reverse().map(Number).join(". ");
        const log: SearchLog[] = [{ dataset: `Register partnerov verejného sektora – nočná kópia z ${d}`, asOf: d, queries: [sq("IČO", ctx.ico, c.hit ? 1 : 0, c.hit ? 1 : 0)], rule: `API RPVS neodpovedalo (${(e as Error).message.slice(0, 160)}); hľadané v nočnej kópii celého registra` }];
        if (!c.hit) return { search: log, status: "info", summary: `Subjekt nie je zapísaný v registri partnerov verejného sektora. Posledný záznam z ${d}.`, note: "RPVS: zápis je povinný len pri plneniach od štátu nad zákonné limity – nezapísaná firma nemusí byť riziková. Zmluvy so štátom eviduje Centrálny register zmlúv (crz.gov.sk).", findings: [], verifyUrl, data: { via: "rpvs-copy", definitive: true } };
        const ended = c.hit.until && new Date(c.hit.until) <= new Date();
        return { search: log, status: "ok", summary: `Zapísaný v RPVS${c.hit.cislo ? ` (vložka č. ${c.hit.cislo})` : ""}${ended ? " – zápis ukončený" : ""}. Posledný záznam z ${d}.`, findings: [], verifyUrl: c.hit.partnerId ? `https://rpvs.gov.sk/rpvs/Partner/Partner/Detail/${c.hit.partnerId}` : verifyUrl, data: { via: "rpvs-copy", partnerId: c.hit.partnerId, cisloVlozky: c.hit.cislo, deleted: ended } };
      }
      const pvs: any[] = Array.isArray(raw) ? raw : raw?.value || [];
      const search: SearchLog[] = [{ dataset: "Register partnerov verejného sektora (OpenData RPVS)", queries: [sq("IČO", ctx.ico, pvs.length, pvs.length, q, "filter Ico eq … – vracia len zápisy s týmto IČO")], rule: "zápis s IČO subjektu" }];
      if (!pvs.length)
        return {
          search,
          status: "info",
          summary: "Subjekt nie je zapísaný v registri partnerov verejného sektora.",
          note: "RPVS: zápis je povinný len pri plneniach od štátu nad zákonné limity – nezapísaná firma nemusí byť riziková. Zmluvy so štátom eviduje Centrálny register zmlúv (crz.gov.sk).",
          findings: [],
          verifyUrl,
        };

      const latest = [...pvs].sort((a, b) => (b.Id || 0) - (a.Id || 0))[0];
      const partnerId = latest?.Partner?.Id ?? latest?.PartnerId;
      const cislo = latest?.Partner?.CisloVlozky;
      let kuv: string[] = [];
      let deleted = !active(latest) && !pvs.some(active);
      if (partnerId) {
        try {
          const p = await getJson<any>(`${BASE}/Partneri(${partnerId})?$expand=KonecniUzivateliaVyhod,PartneriVerejnehoSektora`, { timeoutMs: 15000 });
          kuv = (p?.KonecniUzivateliaVyhod || [])
            .filter(active)
            .map((k: any) => [k.TitulPred, k.Meno, k.Priezvisko, k.TitulZa].filter(Boolean).join(" ") || k.ObchodneMeno)
            .filter(Boolean);
          if (p?.PlatnostDo && !active(p)) deleted = true;
        } catch {
          /* detail je doplnkový – zápis samotný je overený */
        }
      }
      return {
        search,
        status: "ok",
        summary: `Zapísaný v RPVS${cislo ? ` (vložka č. ${cislo})` : ""}${deleted ? " – zápis ukončený" : ""}.${kuv.length ? ` Koneční užívatelia výhod: ${kuv.join(", ")}.` : ""}`,
        findings: kuv.length ? [{ severity: "info", text: `KUV podľa RPVS: ${kuv.join(", ")}`, penalty: 0 }] : [],
        verifyUrl: partnerId ? `https://rpvs.gov.sk/rpvs/Partner/Partner/Detail/${partnerId}` : verifyUrl,
        data: { kuv, partnerId, cisloVlozky: cislo, deleted },
      };
    },
  );
}
