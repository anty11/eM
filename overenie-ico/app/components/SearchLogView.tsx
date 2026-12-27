"use client";

import { queryLine, searchLine } from "@/lib/searchlog";
import type { SearchLog } from "@/lib/types";

/**
 * Ako sa v zdroji hľadalo – zbalené pod jedným odkazom „Ako sme hľadali“ (nie každého to zaujíma); po rozbalení prehľadané zoznamy,
 * dopyty s odkazmi, počty a ukážka vrátených nezhodných záznamov. V tlačenom protokole sa neuvádza (CSS `.search-log` pri tlači).
 */
export default function SearchLogView({ search }: { search?: SearchLog[] }) {
  if (!search?.length) return null;
  return (
    <details className="search-log">
      <summary>Ako sme hľadali{search.length > 1 ? ` (${search.length} zdroje)` : ""}</summary>
      {search.map((s, i) => (
        <div key={i} className="sl-item">
          <div>{searchLine(s)}</div>
          {s.queries.length > 0 && (
            <ol>
              {s.queries.map((q, j) => (
                <li key={j}>
                  {queryLine(q)}
                  {q.url ? (
                    <>
                      {" · "}
                      <a href={q.url} target="_blank" rel="noreferrer" className="no-print">
                        dopyt ↗
                      </a>
                      <span className="print-only mono"> {q.url}</span>
                    </>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
          {s.sample?.length ? <div className="src">Vrátené, ale nezhodné záznamy (ukážka): {s.sample.join(" | ")}</div> : null}
        </div>
      ))}
    </details>
  );
}
