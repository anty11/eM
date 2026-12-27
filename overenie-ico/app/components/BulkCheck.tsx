"use client";

import { useRef, useState } from "react";
import { withOrg } from "./org";

/**
 * Hromadné preverenie partnerov zo zoznamu (Excel/CSV so stĺpcom IČO) a export výsledkov do Excelu – balíky Pro, Premium a na mieru.
 * Preverenia bežia v prehliadači po dvoch naraz cez /api/check (každé sa započíta do balíka a uloží do databázy preverení ako jednotlivé).
 */
type Row = { ico: string; state: "wait" | "run" | "done" | "err"; name?: string; verdict?: string; score?: number; findings?: string; scanId?: string; error?: string };
const MAX = 200;
const VERDICT: Record<string, string> = { recommended: "Bez rizikových zistení", caution: "S výhradou", not_recommended: "Rizikové zistenia" };
const CLS: Record<string, string> = { recommended: "s-ok", caution: "s-warning", not_recommended: "s-critical" };

export function icosFrom(rows: unknown[][]): string[] {
  const out: string[] = [];
  for (const r of rows) for (const c of r) {
    const d = String(c ?? "").replace(/\s/g, "");
    if (/^\d{6,8}$/.test(d)) { const ico = d.padStart(8, "0"); if (!out.includes(ico)) out.push(ico); break; }
  }
  return out;
}

async function sheetRows(file: File): Promise<unknown[][]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }) as unknown[][];
}

export async function downloadXlsx(name: string, header: string[], rows: (string | number)[][]) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  ws["!cols"] = header.map((h, i) => ({ wch: Math.min(60, Math.max(h.length, ...rows.map((r) => String(r[i] ?? "").length)) + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Preverenia");
  XLSX.writeFile(wb, name);
}

export default function BulkCheck({ onDone }: { onDone?: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const stop = useRef(false);
  const file = useRef<HTMLInputElement>(null);

  async function pick(f: File | undefined) {
    if (!f) return;
    setMsg("");
    try {
      const icos = icosFrom(await sheetRows(f));
      if (!icos.length) return setMsg("V súbore sme nenašli žiadne IČO (6 – 8 číslic v niektorom stĺpci).");
      if (icos.length > MAX) setMsg(`Súbor má ${icos.length} IČO – naraz preveríme prvých ${MAX}.`);
      setRows(icos.slice(0, MAX).map((ico) => ({ ico, state: "wait" })));
    } catch {
      setMsg("Súbor sa nepodarilo načítať. Použite .xlsx, .xls alebo .csv.");
    }
  }

  async function run() {
    setBusy(true);
    stop.current = false;
    const list = [...rows];
    let i = 0;
    const set = (k: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === k ? { ...x, ...p } : x)));
    async function worker() {
      while (!stop.current) {
        const k = i++;
        if (k >= list.length) return;
        if (list[k].state === "done") continue;
        set(k, { state: "run" });
        try {
          const r = await fetch(withOrg(`/api/check?ico=${list[k].ico}`));
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || `Chyba ${r.status}`);
          if (j.notFound) set(k, { state: "err", error: "IČO sa v registri nenašlo" });
          else set(k, {
            state: "done",
            name: j.profile?.name,
            verdict: j.verdict?.level,
            score: j.verdict?.score,
            scanId: j.scanId,
            findings: (j.checks || []).filter((c: { status: string }) => c.status === "critical" || c.status === "warning").map((c: { name: string; summary: string }) => `${c.name}: ${c.summary}`).join("; "),
          });
        } catch (e) {
          set(k, { state: "err", error: (e as Error).message });
        }
      }
    }
    await Promise.all([worker(), worker()]);
    setBusy(false);
    onDone?.();
  }

  const done = rows.filter((r) => r.state === "done" || r.state === "err").length;
  return (
    <section className="card">
      <h2>Hromadné preverenie z Excelu</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Nahrajte zoznam partnerov (.xlsx, .xls alebo .csv) – stačí, aby niektorý stĺpec obsahoval IČO. Každé preverenie sa započíta do balíka a uloží do
        zoznamu preverených spoločností; protokol k firme vytvoríte jej otvorením. Naraz najviac {MAX} firiem, jedna trvá približne 20 – 60 sekúnd.
      </p>
      <div className="filters">
        <input ref={file} type="file" accept=".xlsx,.xls,.csv" onChange={(e) => pick(e.target.files?.[0])} disabled={busy} aria-label="Súbor so zoznamom IČO" />
        {rows.length > 0 && !busy && done < rows.length && <button className="btn" onClick={run}>Preveriť {rows.length - done} {rows.length - done === 1 ? "firmu" : rows.length - done < 5 ? "firmy" : "firiem"}</button>}
        {busy && <button className="mbtn" onClick={() => (stop.current = true)}>Zastaviť po rozpracovaných</button>}
        {done > 0 && (
          <button className="mbtn" onClick={() => downloadXlsx(`hromadne-preverenie-${new Date().toISOString().slice(0, 10)}.xlsx`, ["IČO", "Názov", "Výsledok", "Skóre", "Zistenia", "Číslo preverenia", "Chyba"], rows.map((r) => [r.ico, r.name || "", r.verdict ? VERDICT[r.verdict] || r.verdict : "", r.score ?? "", r.findings || "", r.scanId || "", r.error || ""]))}>
            Stiahnuť výsledky (Excel)
          </button>
        )}
      </div>
      {msg && <p className="hint">{msg}</p>}
      {rows.length > 0 && (
        <>
          <p className="src">{busy ? `Preverujem… ${done} z ${rows.length}` : `${done} z ${rows.length} hotových`}</p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>IČO</th><th>Spoločnosť</th><th>Výsledok</th><th>Zistenia</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.ico}>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>{r.ico}</td>
                    <td>{r.name ? <a href={`/app?ico=${r.ico}`}>{r.name}</a> : r.state === "run" ? "preverujem…" : r.state === "wait" ? "čaká" : "–"}</td>
                    <td>{r.verdict ? <><span className={`pill ${CLS[r.verdict] || "s-info"}`}>{VERDICT[r.verdict] || r.verdict}</span> <span className="src">{r.score}/100</span></> : r.error ? <span className="f-critical">{r.error}</span> : ""}</td>
                    <td className="src">{r.findings || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
