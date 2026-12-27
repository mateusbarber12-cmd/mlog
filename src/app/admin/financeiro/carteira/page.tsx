import Link from "next/link";
import { BalanceCards, kindNames, statusNames } from "@/components/statement";
import { Blocked } from "@/components/wallet";
import { dateTime, money, period } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { operationStatus } from "@/lib/wallet";

type Query = { teste?: string; empresa?: string; motorista?: string; de?: string; ate?: string; tipo?: string; situacao?: string; servico?: string; transacao?: string; pagina?: string };
type Totals = Record<"deposited" | "available" | "reserved" | "refunding" | "owed" | "paid" | "refunded" | "fees" | "partner" | "issues", number> & { mode: string };
type Move = { id: string; seq: number; kind: string; description: string; created_at: string; service_code: string | null; company: string | null; professional: string | null; cents: number; status: string; reference: string | null };
const statuses: Record<string, string> = { ...statusNames, succeeded: operationStatus.succeeded[0] };

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams, test = q.teste === "1", { from, to } = period(q, 90), page = Math.min(10000, Math.max(1, Math.trunc(Number(q.pagina)) || 1));
  const f = { empresa: q.empresa?.trim().slice(0, 80) ?? "", motorista: q.motorista?.trim().slice(0, 80) ?? "", tipo: q.tipo && q.tipo in kindNames ? q.tipo : "", situacao: q.situacao && q.situacao in statuses ? q.situacao : "", servico: q.servico?.replace(/\D/g, "").slice(0, 12) ?? "", transacao: q.transacao?.trim().slice(0, 200) ?? "" };
  const db = await createClient();
  const [totals, moves] = await Promise.all([db.rpc("wallet_totals", { p_simulated: test }),
    db.rpc("wallet_movements", { q: { simulated: test, from, to, company: f.empresa, professional: f.motorista, kind: f.tipo, status: f.situacao, service: f.servico, transaction: f.transacao, page } })]);
  for (const x of [totals, moves]) if (x.error) throw x.error;
  const t = totals.data as Totals, m = moves.data as { count: number; rows: Move[] };
  const link = (n: number) => `?${new URLSearchParams({ ...f, teste: test ? "1" : "", de: from, ate: to, pagina: String(n) })}`;
  const field = (name: keyof typeof f, label: string, extra = {}) => <div><label className="label" htmlFor={name}>{label}</label><input id={name} name={name} defaultValue={f[name]} className="field" {...extra} /></div>;
  return (
    <>
      <h1 className="text-3xl">Carteira das empresas</h1>
      <nav aria-label="Ambiente" className="mt-4 flex gap-1">{[["", "Contas reais"], ["1", "Contas de teste"]].map(([v, l]) => <Link key={v} href={v ? "?teste=1" : "/admin/financeiro/carteira"} aria-current={(v === "1") === test ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{l}</Link>)}</nav>
      {test ? <p className="mt-4 bg-[#0c2a46] p-4 text-white">Simulação: nada aqui é dinheiro real, e estes valores não entram nos relatórios.</p> : t.mode === "blocked" && <Blocked staff />}
      <BalanceCards items={[["Total depositado", t.deposited], ["Saldo disponível", t.available], ["Reservado", t.reserved, "Em serviços contratados"], ["Em processamento", t.owed, "Devido aos profissionais"], ["Pago aos profissionais", t.paid], ["Reembolsos solicitados", t.refunding, "Pedidos ainda não pagos"], ["Reembolsos concluídos", t.refunded], ["Taxas da Mlog", t.fees]]} />
      <p className="mt-4 bg-white p-5">{t.issues ? <><strong>{t.issues === 1 ? "1 divergência" : `${t.issues} divergências`}</strong> para resolver. </> : "Nenhuma divergência em aberto. "}<Link className="underline" href={`/admin/financeiro/parceiro${test ? "?teste=1" : ""}`}>Abrir Parceiro</Link></p>
      <section className="mt-4 bg-white p-5 sm:p-6"><h2 className="text-2xl">Movimentações</h2>
        <form className="mt-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">{test && <input type="hidden" name="teste" value="1" />}
          {field("empresa", "Empresa")}{field("motorista", "Motorista ou ajudante")}
          <div><label className="label" htmlFor="de">De</label><input id="de" name="de" type="date" defaultValue={from} className="field" /></div><div><label className="label" htmlFor="ate">Até</label><input id="ate" name="ate" type="date" defaultValue={to} className="field" /></div>
          {([["tipo", "Movimentação", kindNames], ["situacao", "Situação", statuses]] as const).map(([n, l, o]) => <div key={n}><label className="label" htmlFor={n}>{l}</label><select id={n} name={n} defaultValue={f[n]} className="field"><option value="">Todas</option>{Object.entries(o).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>)}
          {field("servico", "Nº do serviço", { inputMode: "numeric" })}{field("transacao", "Nº do lançamento ou transação")}
          <div className="flex flex-wrap items-center gap-4"><button className="btn-line">Filtrar</button><Link className="underline" href={test ? "?teste=1" : "/admin/financeiro/carteira"}>Limpar</Link></div>
        </form>
        {m.rows.length === 0 ? <p className="mt-6 text-muted">Nenhuma movimentação com estes filtros.</p> : <>
          <p className="mt-5 text-muted">{m.count === 1 ? "1 movimentação" : `${m.count} movimentações`}</p>
          <ul className="mt-2 divide-y divide-line">{m.rows.map((r) => (
            <li key={r.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:gap-6"><div><Link href={`/admin/financeiro/lancamento/${r.id}`} className="font-semibold underline">{r.description}</Link><p className="break-words text-sm text-muted">{[`Lançamento nº ${r.seq}`, dateTime(r.created_at), kindNames[r.kind], r.company, r.professional, r.reference && `transação ${r.reference}`].filter(Boolean).join(" · ")}</p></div>
              <p className="sm:text-right"><strong className="tabular-nums">{money(r.cents)}</strong><span className="block text-sm text-muted">{statuses[r.status]}</span></p></li>))}</ul></>}
        <div className="mt-5 flex justify-between">{page > 1 ? <Link className="btn-line" href={link(page - 1)}>Mais recentes</Link> : <span />}{m.count > page * 50 && <Link className="btn-line" href={link(page + 1)}>Mais antigas</Link>}</div>
      </section>
    </>
  );
}
