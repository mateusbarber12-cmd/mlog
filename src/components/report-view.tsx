import { money, period } from "@/lib/format";
import { groupNames, loadReport, summary } from "@/lib/report";
import { Card } from "./fields";
import { ExportLinks } from "./statement";

export async function ReportView({ companyId, query }: { companyId: string | null; query: { de?: string; ate?: string } }) {
  const { from, to } = period(query), r = await loadReport(from, to, companyId);
  const keys = (Object.keys(groupNames) as (keyof typeof groupNames)[]).filter((k) => !companyId || k !== "company");
  return (
    <>
      <h1 className="text-3xl">Relatórios</h1>
      <p className="mt-2 text-lg">Serviços contam na data em que a entrega foi confirmada. Depósitos{companyId ? " e devoluções" : ", devoluções e repasses"} contam na data do banco.</p>
      <form className="mt-4 flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="de">De</label><input id="de" name="de" type="date" defaultValue={from} className="field" /></div>
        <div><label className="label" htmlFor="ate">Até</label><input id="ate" name="ate" type="date" defaultValue={to} className="field" /></div>
        <button className="btn-line">Gerar</button>
      </form>
      <ExportLinks href={`/exportar/relatorio?de=${from}&ate=${to}`} />
      <Card title="Resumo" intro={`${r.services} ${r.services === 1 ? "serviço confirmado" : "serviços confirmados"} e ${r.cancelled} ${r.cancelled === 1 ? "cancelado" : "cancelados"}.`}>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{summary(r, !!companyId).map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-xl font-semibold tabular-nums">{money(v)}</dd></div>)}</dl>
      </Card>
      {r.services > 0 && keys.map((k) => (
        <Card key={k} title={`Por ${groupNames[k].toLowerCase()}`}>
          <ul className="divide-y divide-line sm:hidden">{r.groups[k]!.map((g, i) => <li key={i} className="py-3"><p className="break-words font-semibold">{g.name}</p><p>{g.services} {g.services === 1 ? "serviço" : "serviços"}, total {money(g.gross_cents)}</p><p className="text-sm text-muted">Taxa {money(g.fee_cents)}, prestador {money(g.net_cents)}</p></li>)}</ul>
          <table className="hidden w-full sm:table [&_td]:py-3 [&_th]:py-2"><thead><tr className="border-b-2 border-ink text-left"><th>{groupNames[k]}</th>{["Serviços", "Total", "Taxa MLOG", "Prestador"].map((h) => <th key={h} className="pl-4 text-right">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{r.groups[k]!.map((g, i) => <tr key={i}><td className="break-words">{g.name}</td>{[g.services, money(g.gross_cents), money(g.fee_cents), money(g.net_cents)].map((v, j) => <td key={j} className="whitespace-nowrap pl-4 text-right tabular-nums">{v}</td>)}</tr>)}</tbody></table>
        </Card>
      ))}
    </>
  );
}
