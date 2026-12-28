import Link from "next/link";
import { dateTime, money, period, today } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type View = "mlog" | "company" | "professional";
export type StatementQuery = { de?: string; ate?: string; tipo?: string; pagina?: string };
export const kindNames: Record<string, string> = {
  deposit: "Depósito", company_refund: "Reembolso pago", reserve: "Reserva", reserve_release: "Reserva liberada", refund_hold: "Reembolso pedido", refund_return: "Reembolso não concluído", cancellation: "Cancelamento", service_confirmed: "Serviço confirmado",
  release: "Liberação", block: "Bloqueio", unblock: "Desbloqueio", payout: "Pagamento ao profissional", reversal: "Estorno",
};
export const statusNames: Record<string, string> = { recorded: "Registrado", reversed: "Estornado", reversal: "Estorno", reserved: "Reservado", unreserved: "Liberada", held: "Retido", released: "Liberado", paid: "Pago", cancelled: "Cancelado" };
export const kindsByView: Record<View, string[]> = {
  mlog: Object.keys(kindNames), company: ["deposit", "reserve", "reserve_release", "service_confirmed", "cancellation", "refund_hold", "refund_return", "company_refund", "reversal"],
  professional: ["service_confirmed", "release", "block", "unblock", "payout", "cancellation", "reversal"],
};
/** Históricos da carteira: cada um reúne os lançamentos do mesmo assunto. */
export const walletGroups: Record<string, [string, string]> = { depositos: ["Depósitos", "deposit"], reservas: ["Reservas", "reserve,reserve_release,cancellation"], pagamentos: ["Pagamentos", "service_confirmed"], reembolsos: ["Reembolsos", "refund_hold,refund_return,company_refund"] };
export type Row = { id: string; seq: number; kind: string; description: string; created_at: string; service_code: string | null; company: string | null; professional: string | null; gross_cents: number | null; fee_cents: number | null; net_cents: number | null; credit_cents: number; debit_cents: number; balance_cents: number; status: string };
export type Data = { opening_cents: number; closing_cents: number; credit_cents: number; debit_cents: number; count: number; page_size: number; rows: Row[] };


/** Extrato com período, saldo corrido e detalhe por lançamento. O banco decide o que cada perfil pode ver. */
export async function Statement({ view, id = null, query, links }: { view: View; id?: string | null; query: StatementQuery; links?: boolean }) {
  const { from, to } = period(query, 30);
  const group = view === "company" ? walletGroups[query.tipo ?? ""] : undefined, kind = group || kindsByView[view].includes(query.tipo ?? "") ? query.tipo! : "";
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(query.pagina)) || 1));
  const { data, error } = await (await createClient()).rpc("statement", { p_view: view, p_id: id, p_from: from, p_to: to, p_kind: group ? group[1] : kind || null, p_page: page });
  if (error) throw error;
  const d = data as Data, link = (n: number) => `?${new URLSearchParams({ de: from, ate: to, tipo: kind, pagina: String(n) })}`;
  const cash = view === "mlog", inName = cash ? "Entradas" : "Créditos", outName = cash ? "Saídas" : "Débitos";
  const title = (r: Row) => links ? <Link href={`/admin/financeiro/lancamento/${r.id}`} className="font-semibold underline">{r.description}</Link> : <span className="font-semibold">{r.description}</span>;
  const amount = (v: number | null, sign = "") => (v ? `${sign}${money(v)}` : "–");
  const filter = <>
      <form className="mt-4 flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="de">De</label><input id="de" name="de" type="date" defaultValue={from} className="field" /></div>
        <div><label className="label" htmlFor="ate">Até</label><input id="ate" name="ate" type="date" defaultValue={to} className="field" /></div>
        <div><label className="label" htmlFor="tipo">Movimentação</label><select id="tipo" name="tipo" defaultValue={kind} className="field"><option value="">Todas</option>{group && <option value={kind}>{group[0]}</option>}{kindsByView[view].map((k) => <option key={k} value={k}>{kindNames[k]}</option>)}</select></div>
        <button className="btn-line">Filtrar</button>
      </form>
      <ExportLinks href={`/exportar/extrato?${new URLSearchParams({ visao: view, id: id ?? "", de: from, ate: to, tipo: kind })}`} />
  </>;
  return (
    <section id="extrato" className="mt-4 bg-white p-5 sm:p-6">
      <h2 className="text-2xl">Extrato</h2>
      <nav aria-label="Período rápido" className="mt-4 flex flex-wrap gap-2">{[7, 30, 90].map((n) => { const start = new Date(Date.parse(today()) - n * 864e5).toISOString().slice(0, 10); return <Link key={n} scroll={false} href={`?${new URLSearchParams({ de: start, ate: today(), tipo: kind })}`} aria-current={from === start && to === today() ? "true" : undefined} className="flex min-h-11 items-center rounded-full border border-[#cfd3d6] px-4 text-[0.95rem] aria-[current=true]:border-brand-dark aria-[current=true]:bg-peach aria-[current=true]:font-semibold">Últimos {n} dias</Link>; })}</nav>
      {view === "company" && <nav aria-label="Histórico" className="mt-3 flex flex-wrap gap-2">{[["", "Todas"], ...Object.entries(walletGroups).map(([k, [l]]) => [k, l])].map(([k, l]) => <Link key={k} scroll={false} href={`?${new URLSearchParams({ de: from, ate: to, tipo: k })}`} aria-current={kind === k ? "true" : undefined} className="flex min-h-11 items-center rounded-full border border-[#cfd3d6] px-4 text-[0.95rem] aria-[current=true]:border-brand-dark aria-[current=true]:bg-peach aria-[current=true]:font-semibold">{l}</Link>)}</nav>}
      {view === "professional" ? <details open={!!(query.de || query.ate || query.tipo) || undefined} className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center font-medium text-brand-dark">Filtrar e baixar extrato</summary>{filter}</details> : filter}
      <dl className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[["Saldo anterior", d.opening_cents], [inName, d.credit_cents], [outName, d.debit_cents], ["Saldo final", d.closing_cents]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-xl font-semibold tabular-nums">{money(Number(v))}</dd></div>)}
      </dl>
      {kind && <p className="mt-2 text-sm text-muted">{inName} e {outName.toLowerCase()} somam só o tipo escolhido. Os saldos consideram todas as movimentações.</p>}
      {d.rows.length === 0 ? <p className="mt-6 text-muted">Nenhuma movimentação neste período.</p> : (
        <>
          <ul className="mt-5 divide-y divide-line border-t border-line lg:hidden">
            {d.rows.map((r) => (
              <li key={r.id} className="py-4">
                <div className="flex justify-between gap-4"><div className="min-w-0 break-words">{title(r)}</div>
                  <p className="shrink-0 font-semibold tabular-nums">{r.credit_cents ? `+ ${money(r.credit_cents)}` : r.debit_cents ? `- ${money(r.debit_cents)}` : "Saldo não muda"}</p></div>
                <p className="mt-1 text-sm text-muted">{[kindNames[r.kind], dateTime(r.created_at), view !== "company" && r.company, view !== "professional" && r.professional, statusNames[r.status]].filter(Boolean).join(" · ")}</p>
                {r.net_cents !== null && <p className="mt-1 text-sm">{r.gross_cents !== null && `Bruto ${money(r.gross_cents)}, taxa MLOG ${money(r.fee_cents!)}, `}{r.gross_cents !== null ? "prestador" : "Valor do serviço"} {money(r.net_cents)}</p>}
                <p className="mt-1 text-sm">Saldo {money(r.balance_cents)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-5 hidden overflow-x-auto lg:block">
            <table className="w-full text-sm [&_td]:px-2 [&_td]:py-3 [&_td]:align-top [&_th]:px-2 [&_th]:py-2 [&_th]:font-semibold">
              <thead><tr className="border-b-2 border-ink text-left"><th>Data</th><th>Movimentação</th>{view !== "company" && <th>Empresa</th>}{view !== "professional" && <><th>Profissional</th><th className="text-right">Bruto</th><th className="text-right">Taxa MLOG</th></>}<th className="text-right">Prestador</th><th className="text-right">{inName}</th><th className="text-right">{outName}</th><th className="text-right">Saldo</th><th>Situação</th></tr></thead>
              <tbody className="divide-y divide-line">
                {d.rows.map((r) => (
                  <tr key={r.id}><td className="tabular-nums">{dateTime(r.created_at)}</td><td className="min-w-40 break-words">{title(r)}<br /><span className="text-muted">{kindNames[r.kind]}, nº {r.seq}</span></td>
                    {view !== "company" && <td>{r.company ?? "–"}</td>}
                    {view !== "professional" && <><td>{r.professional ?? "–"}</td><Money>{amount(r.gross_cents)}</Money><Money>{amount(r.fee_cents)}</Money></>}
                    <Money>{amount(r.net_cents)}</Money><Money>{amount(r.credit_cents)}</Money><Money>{amount(r.debit_cents)}</Money><Money strong>{money(r.balance_cents)}</Money><td>{statusNames[r.status]}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <div className="mt-5 flex justify-between">{page > 1 ? <Link className="btn-line" href={link(page - 1)}>Mais recentes</Link> : <span />}{d.count > page * d.page_size && <Link className="btn-line" href={link(page + 1)}>Mais antigas</Link>}</div>
    </section>
  );
}
export const ExportLinks = ({ href }: { href: string }) => <p className="mt-3 flex flex-wrap gap-x-6">{[["xlsx", "Baixar Excel"], ["pdf", "Baixar PDF"]].map(([f, label]) => <a key={f} href={`${href}&formato=${f}`} className="inline-flex min-h-11 items-center underline">{label}</a>)}</p>;
const Money = ({ children, strong }: { children: React.ReactNode; strong?: boolean }) => <td className={`whitespace-nowrap text-right tabular-nums ${strong ? "font-semibold" : ""}`}>{children}</td>;

export type Balances = Partial<Record<"mlog_bank" | "company_credit" | "company_reserved" | "company_refunding" | "professional_held" | "professional_payable" | "professional_blocked" | "mlog_fee_revenue", number>>;
export async function loadBalances(view: View, id: string | null = null) {
  const { data, error } = await (await createClient()).rpc("finance_balances", { p_view: view, p_id: id });
  if (error) throw error;
  return data as Balances;
}
export function BalanceCards({ items }: { items: [string, number, string?][] }) {
  return <dl className="mt-5 grid grid-cols-1 gap-px bg-line min-[420px]:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">{items.map(([k, v, note]) => <div key={k} className="bg-white p-5"><dt className="text-muted">{k}</dt><dd className="text-2xl font-semibold tabular-nums">{money(v)}</dd>{note && <dd className="text-sm text-muted">{note}</dd>}</div>)}</dl>;
}
export const companyBalances = (b: Balances): [string, number, string?][] => [
  ["Saldo disponível", b.company_credit ?? 0], ["Reservado", b.company_reserved ?? 0, "Em serviços contratados"], ["Em reembolso", b.company_refunding ?? 0, "Pedido e ainda não pago"]];
export const professionalBalances = (b: Balances): [string, number, string?][] => [
  ["Liberado", b.professional_payable ?? 0, "Aguardando pagamento"], ["Retido", b.professional_held ?? 0, "Aguardando prazo ou nota fiscal"], ["Bloqueado", b.professional_blocked ?? 0, "Em análise pela MLOG"]];
