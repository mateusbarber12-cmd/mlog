"use client";
import { useState } from "react";
import { money } from "@/lib/format";

export type Month = { month: string; gross_cents: number; fee_cents: number };
const name = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" }).replace(" de ", " ");
const compact = (c: number) => (c / 100).toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/** Colunas empilhadas: valor dos profissionais e taxa MLOG somam o bruto. */
export function MonthlyChart({ months }: { months: Month[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = Math.max(1, ...months.map((m) => m.gross_cents));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * 10 ** Math.floor(Math.log10(top / 2))).find((s) => s * 2 >= top)!;
  const max = step * 2;
  const m = active === null ? null : months[active];
  return (
    <>
      <ul className="mt-3 flex flex-wrap gap-x-5 text-sm">
        <li className="flex items-center gap-2"><i className="size-3 rounded-sm bg-[#3b6ea5]" />Valor dos profissionais</li>
        <li className="flex items-center gap-2"><i className="size-3 rounded-sm bg-[#d9600a]" />Taxa MLOG</li>
      </ul>
      <p className="mt-2 min-h-11 text-sm" aria-live="polite">
        {m ? <><strong>{name(m.month)}</strong>: bruto {money(m.gross_cents)}, taxa {money(m.fee_cents)}</> : <span className="text-muted">Toque ou passe sobre um mês para ver os valores.</span>}
      </p>
      <div className="relative ml-12 h-44">
        {[0, 1, 2].map((i) => (
          <div key={i} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${i * 50}%` }}>
            <span className="absolute -left-12 -top-2.5 w-10 text-right text-xs text-muted">{compact(i * step)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex" onMouseLeave={() => setActive(null)}>
          {months.map((x, i) => (
            <button key={x.month} type="button" aria-label={`${name(x.month)}: bruto ${money(x.gross_cents)}, taxa ${money(x.fee_cents)}`}
              className={`flex flex-1 flex-col items-center justify-end ${active === i ? "bg-black/5" : ""}`}
              onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)} onBlur={() => setActive(null)}>
              {x.fee_cents > 0 && <span className="mb-0.5 w-6 rounded-t bg-[#d9600a]" style={{ height: `${(x.fee_cents / max) * 100}%` }} />}
              <span className={`w-6 bg-[#3b6ea5] ${x.fee_cents > 0 ? "" : "rounded-t"}`} style={{ height: `${(Math.max(0, x.gross_cents - x.fee_cents) / max) * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="ml-12 mt-2 flex text-xs text-muted">{months.map((x) => <span key={x.month} className="flex-1 text-center">{name(x.month)}</span>)}</div>
      <details className="mt-3">
        <summary className="flex min-h-11 cursor-pointer items-center underline">Ver em tabela</summary>
        <table className="w-full text-sm tabular-nums">
          <thead><tr className="border-b border-ink text-right"><th className="py-2 text-left">Mês</th><th>Bruto</th><th>Taxa</th></tr></thead>
          <tbody>{months.map((x) => <tr key={x.month} className="border-b border-line text-right"><td className="py-2 text-left">{name(x.month)}</td><td>{money(x.gross_cents)}</td><td>{money(x.fee_cents)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}
